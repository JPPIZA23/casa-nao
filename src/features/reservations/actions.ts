"use server";

import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne, or } from "drizzle-orm";

import { db } from "@/db";
import { reservations, blockedDates, reservationEvents } from "@/db/schema";
import { checkReservationRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { stayNightDates, toIso, fromIso } from "@/lib/dates";
import { assertAdmin, NotAuthorizedError } from "@/lib/supabase/server";
import { enqueueEmails, processOutbox, requeueEmail, suppressObsoleteEmails } from "@/features/notifications/outbox";
import {
  adminNotesSchema,
  fieldErrorsOf,
  reservationContactEditSchema,
  reservationInputSchema,
} from "./schemas";
import { calculateStay } from "./pricing";
import { getActivePricingRules, getBasePricing } from "./queries";
import { generateReference } from "./reference";
import { GENERIC_ADMIN_ERROR, type AdminActionResult } from "./action-result";
import type { RevisedQuote } from "./quote";

export type ReservationFormState =
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
      /** Set when the authoritative total differs from the quote the guest saw. */
      revisedQuote?: RevisedQuote;
    }
  | null;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Status = (typeof reservations.$inferSelect)["status"];

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as { code?: string; constraint_name?: string; cause?: unknown } | null;
  if (!e) return false;
  if (e.code === "23505") return !constraint || e.constraint_name === constraint;
  return e.cause ? isUniqueViolation(e.cause, constraint) : false;
}

async function recordEvent(
  tx: Tx,
  reservationId: string,
  fromStatus: Status | null,
  toStatus: Status | "deleted",
  actor: string,
) {
  await tx.insert(reservationEvents).values({ reservationId, fromStatus, toStatus, actor });
}

function deliverSoon(reservationId: string) {
  after(async () => {
    try {
      await processOutbox({ reservationId });
    } catch (err) {
      console.error("[outbox] immediate delivery failed; cron will retry", err);
    }
  });
}

async function findBySubmissionKey(key: string) {
  const [row] = await db
    .select({ reference: reservations.reference })
    .from(reservations)
    .where(eq(reservations.submissionKey, key))
    .limit(1);
  return row ?? null;
}

function successUrl(reference: string | null) {
  return reference ? `/reserva/exito?ref=${encodeURIComponent(reference)}` : "/reserva/exito";
}

export async function submitReservation(
  _prev: ReservationFormState,
  formData: FormData,
): Promise<ReservationFormState> {
  const raw = Object.fromEntries(formData.entries());
  const parsed = reservationInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Revisa los campos marcados.",
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }
  const input = parsed.data;

  // A retried submit (double click, lost response) resolves to the saved request.
  if (input.submissionKey) {
    const existing = await findBySubmissionKey(input.submissionKey);
    if (existing) redirect(successUrl(existing.reference));
  }

  const rate = await checkReservationRateLimit(`ip:${await getClientIp()}`);
  if (!rate.success) {
    return { ok: false, error: "Demasiados intentos. Intenta nuevamente en una hora." };
  }

  const [rules, base] = await Promise.all([getActivePricingRules(), getBasePricing()]);

  if (input.guests > base.maxGuests) {
    const error = `Capacidad máxima: ${base.maxGuests} huéspedes.`;
    return { ok: false, error, fieldErrors: { guests: error } };
  }

  const stay = calculateStay(input.checkIn, input.checkOut, rules, base, input.guests);
  if (stay.nights < stay.minNightsRequired) {
    const error = `Las fechas seleccionadas requieren mínimo ${stay.minNightsRequired} noches.`;
    return { ok: false, error, fieldErrors: { checkOut: error } };
  }

  if (input.quotedTotalCents !== undefined && input.quotedTotalCents !== stay.totalCents) {
    return {
      ok: false,
      error:
        "La tarifa de estas fechas se actualizó. Revisa el nuevo total y vuelve a enviar para aceptarlo.",
      revisedQuote: { checkIn: input.checkIn, checkOut: input.checkOut, guests: input.guests, stay },
    };
  }

  const nightDates = stayNightDates(fromIso(input.checkIn), fromIso(input.checkOut)).map(toIso);
  const conflicts = await db
    .select({ date: blockedDates.date })
    .from(blockedDates)
    .leftJoin(reservations, eq(blockedDates.reservationId, reservations.id))
    .where(
      and(
        inArray(blockedDates.date, nightDates),
        or(ne(blockedDates.reason, "reservation"), eq(reservations.status, "confirmed")),
      ),
    )
    .limit(1);
  if (conflicts[0]) {
    const error = "Las fechas seleccionadas ya no están disponibles.";
    return { ok: false, error, fieldErrors: { checkIn: error } };
  }

  const values = {
    submissionKey: input.submissionKey ?? null,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: stay.nights,
    guests: input.guests,
    docType: input.docType,
    docNumber: input.docNumber.trim().toUpperCase(),
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    phone: input.phone,
    message: input.message,
    consent: input.consent,
    nightlyBreakdown: JSON.stringify(stay.breakdown),
    totalCents: stay.totalCents,
    currency: "USD",
    status: "pending" as const,
  };

  let saved: { id: string; reference: string | null } | null = null;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    try {
      saved = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(reservations)
          .values({ ...values, reference: generateReference() })
          .returning({ id: reservations.id, reference: reservations.reference });
        await recordEvent(tx, row.id, null, "pending", "guest");
        await enqueueEmails(tx, row.id, ["staff_new_request", "guest_request_received"]);
        return row;
      });
    } catch (err) {
      if (isUniqueViolation(err, "reservations_submission_key_unique") && input.submissionKey) {
        const existing = await findBySubmissionKey(input.submissionKey);
        if (existing) redirect(successUrl(existing.reference));
      }
      if (!isUniqueViolation(err, "reservations_reference_unique")) {
        console.error("[reservation] insert failed", err);
        return {
          ok: false,
          error: "No pudimos guardar tu solicitud. Inténtalo nuevamente en unos minutos.",
        };
      }
    }
  }
  if (!saved) {
    return { ok: false, error: "No pudimos guardar tu solicitud. Inténtalo nuevamente." };
  }

  deliverSoon(saved.id);
  revalidatePath("/admin");
  redirect(successUrl(saved.reference));
}

function revalidateReservation(reservationId: string, affectsAvailability: boolean) {
  if (affectsAvailability) {
    revalidateTag("blocked_dates");
    revalidatePath("/");
    revalidatePath("/admin/calendario");
  }
  revalidatePath("/admin");
  revalidatePath("/admin/reservas");
  revalidatePath(`/admin/reservas/${reservationId}`);
}

class ActionError extends Error {}

/** Runs an admin mutation, converting failures into a displayable result. */
async function adminAction(fn: (actor: string) => Promise<void>): Promise<AdminActionResult> {
  try {
    const { email } = await assertAdmin();
    await fn(email);
    return { ok: true };
  } catch (err) {
    if (err instanceof NotAuthorizedError) return { ok: false, error: "No autorizado." };
    if (err instanceof ActionError) return { ok: false, error: err.message };
    if (isUniqueViolation(err)) {
      return { ok: false, error: "No se pudo confirmar: las fechas ya están ocupadas o bloqueadas." };
    }
    console.error("[admin action] failed", err);
    return { ok: false, error: GENERIC_ADMIN_ERROR };
  }
}

/**
 * Confirm = staff verified the agreed deposit. Blocks every night in one
 * transaction; the unique date constraint guarantees a single winner when two
 * overlapping confirmations race.
 */
export async function confirmReservation(reservationId: string) {
  const result = await adminAction(async (actor) => {
    const [reservation] = await db
      .select({
        status: reservations.status,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
      })
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .limit(1);
    if (!reservation) throw new ActionError("La solicitud no existe.");
    if (reservation.status !== "pending") {
      throw new ActionError("Solo se pueden confirmar solicitudes pendientes.");
    }

    const nightDates = stayNightDates(
      fromIso(reservation.checkIn),
      fromIso(reservation.checkOut),
    ).map(toIso);

    await db.transaction(async (tx) => {
      const staleReservationIds = tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(ne(reservations.status, "confirmed"));
      await tx
        .delete(blockedDates)
        .where(
          and(
            eq(blockedDates.reason, "reservation"),
            inArray(blockedDates.date, nightDates),
            inArray(blockedDates.reservationId, staleReservationIds),
          ),
        );

      const updated = await tx
        .update(reservations)
        .set({ status: "confirmed", updatedAt: new Date() })
        .where(and(eq(reservations.id, reservationId), eq(reservations.status, "pending")))
        .returning({ id: reservations.id });
      if (!updated[0]) throw new ActionError("La solicitud ya no está pendiente.");

      const inserted = await tx
        .insert(blockedDates)
        .values(nightDates.map((date) => ({ date, reason: "reservation", reservationId })))
        .onConflictDoNothing()
        .returning({ date: blockedDates.date });
      if (inserted.length !== nightDates.length) {
        throw new ActionError("No se pudo confirmar: las fechas ya están ocupadas o bloqueadas.");
      }

      await recordEvent(tx, reservationId, "pending", "confirmed", actor);
      await suppressObsoleteEmails(tx, reservationId, "confirmed");
      await enqueueEmails(tx, reservationId, ["guest_reservation_confirmed"]);
    });
  });
  if (result.ok) {
    deliverSoon(reservationId);
    revalidateReservation(reservationId, true);
  }
  return result;
}

async function transition(
  reservationId: string,
  from: Status,
  to: Status,
  wrongStateMessage: string,
) {
  const result = await adminAction(async (actor) => {
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(reservations)
        .set({ status: to, updatedAt: new Date() })
        .where(and(eq(reservations.id, reservationId), eq(reservations.status, from)))
        .returning({ id: reservations.id });
      if (!updated[0]) throw new ActionError(wrongStateMessage);
      await tx.delete(blockedDates).where(eq(blockedDates.reservationId, reservationId));
      await recordEvent(tx, reservationId, from, to, actor);
      await suppressObsoleteEmails(tx, reservationId, to);
    });
  });
  if (result.ok) revalidateReservation(reservationId, true);
  return result;
}

export async function rejectReservation(reservationId: string) {
  return transition(
    reservationId,
    "pending",
    "rejected",
    "Solo se pueden rechazar solicitudes pendientes.",
  );
}

export async function cancelConfirmedReservation(reservationId: string) {
  return transition(
    reservationId,
    "confirmed",
    "cancelled",
    "Solo se pueden cancelar reservas confirmadas.",
  );
}

export async function updateAdminNotes(reservationId: string, notes: string) {
  const result = await adminAction(async () => {
    const parsed = adminNotesSchema.safeParse(notes);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0].message);
    await db
      .update(reservations)
      .set({ adminNotes: parsed.data.trim() || null, updatedAt: new Date() })
      .where(eq(reservations.id, reservationId));
  });
  if (result.ok) revalidatePath(`/admin/reservas/${reservationId}`);
  return result;
}

export async function updateRejectedReservation(reservationId: string, formData: FormData) {
  const result = await adminAction(async () => {
    const parsed = reservationContactEditSchema.safeParse(Object.fromEntries(formData.entries()));
    if (!parsed.success) throw new ActionError(parsed.error.issues[0].message);
    const base = await getBasePricing();
    if (parsed.data.guests > base.maxGuests) {
      throw new ActionError(`Capacidad máxima: ${base.maxGuests} huéspedes.`);
    }
    const updated = await db
      .update(reservations)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(reservations.id, reservationId), eq(reservations.status, "rejected")))
      .returning({ id: reservations.id });
    if (!updated[0]) throw new ActionError("Solo se pueden editar solicitudes rechazadas.");
  });
  if (result.ok) {
    revalidatePath(`/admin/reservas/${reservationId}`);
    revalidatePath("/admin/reservas");
  }
  return result;
}

async function deleteInStatus(reservationId: string, status: Status, message: string) {
  const result = await adminAction(async (actor) => {
    await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(reservations)
        .where(and(eq(reservations.id, reservationId), eq(reservations.status, status)))
        .returning({ id: reservations.id });
      if (!deleted[0]) throw new ActionError(message);
      await recordEvent(tx, reservationId, status, "deleted", actor);
    });
  });
  if (result.ok) revalidateReservation(reservationId, true);
  return result;
}

export async function deleteRejectedReservation(reservationId: string) {
  return deleteInStatus(reservationId, "rejected", "Solo se pueden borrar solicitudes rechazadas.");
}

export async function deleteCancelledReservation(reservationId: string) {
  return deleteInStatus(reservationId, "cancelled", "Solo se pueden borrar reservas canceladas.");
}

export async function retryEmail(outboxId: string, reservationId: string) {
  const result = await adminAction(async () => {
    const row = await requeueEmail(outboxId, reservationId);
    if (!row) throw new ActionError("No se puede reintentar: correo enviado, omitido, en proceso o pendiente de revisión en Resend.");
  });
  if (result.ok) {
    deliverSoon(reservationId);
    revalidatePath(`/admin/reservas/${reservationId}`);
  }
  return result;
}
