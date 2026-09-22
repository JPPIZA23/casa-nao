import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { emailOutbox, reservations } from "@/db/schema";
import {
  assertEmailConfigured,
  EmailNotConfiguredError,
  guestRequestReceivedEmail,
  guestReservationConfirmedEmail,
  prepareEmail,
  sendEmail,
  staffNewRequestEmail,
  staffRecipient,
  type EmailMessage,
  type ReservationEmailData,
  type EmailContext,
  DEFAULT_EMAIL_CONTEXT,
} from "@/lib/email";
import { canDeliver, retryWindowExpired } from "./policy";
import { getPublicSettings } from "@/features/settings/public-settings";

export const EMAIL_KINDS = [
  "staff_new_request",
  "guest_request_received",
  "guest_reservation_confirmed",
] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const EMAIL_KIND_LABELS: Record<EmailKind, string> = {
  staff_new_request: "Aviso al equipo",
  guest_request_received: "Acuse al huésped",
  guest_reservation_confirmed: "Confirmación al huésped",
};

const MAX_ATTEMPTS = 8;
const STALE_LOCK_MINUTES = 10;
const REVIEW_MESSAGE = "Entrega incierta: revisar en Resend antes de enviar otro correo.";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Event = typeof emailOutbox.$inferSelect;
type Claim = { id: string; reservation_id: string | null; lock_token: string };
type Outcome = "sent" | "retrying" | "failed" | "suppressed" | "skipped";

/** Capture only notification fields, never document numbers or private notes. */
function snapshot(r: typeof reservations.$inferSelect): ReservationEmailData {
  return {
    id: r.id, reference: r.reference, checkIn: r.checkIn, checkOut: r.checkOut,
    nights: r.nights, guests: r.guests, firstName: r.firstName, lastName: r.lastName,
    email: r.email, phone: r.phone, message: r.message, totalCents: r.totalCents,
  };
}

/** Queue an immutable event snapshot in the state-change transaction. */
export async function enqueueEmails(tx: Tx, reservationId: string, kinds: EmailKind[]) {
  if (!kinds.length) return;
  const [r] = await tx.select().from(reservations).where(eq(reservations.id, reservationId));
  if (!r) throw new Error("Cannot queue an email without a reservation");
  await tx.insert(emailOutbox).values(kinds.map((kind) => ({
    reservationId, kind, reservationSnapshot: snapshot(r),
  }))).onConflictDoNothing();
}

async function emailContext(): Promise<EmailContext> {
  let s;
  try {
    s = await getPublicSettings();
  } catch {
    return DEFAULT_EMAIL_CONTEXT;
  }
  return {
    whatsapp: s.whatsapp,
    contactEmail: s.contact_email,
    attentionHours: s.attention_hours,
    checkinTime: s.checkin_time,
    checkoutTime: s.checkout_time,
    addressLine: s.address_line,
  };
}

function buildMessage(kind: string, r: ReservationEmailData, ctx: EmailContext): EmailMessage {
  switch (kind as EmailKind) {
    case "staff_new_request": {
      const to = staffRecipient();
      if (!to) throw new EmailNotConfiguredError();
      return staffNewRequestEmail(r, to, ctx);
    }
    case "guest_request_received": return guestRequestReceivedEmail(r, ctx);
    case "guest_reservation_confirmed": return guestReservationConfirmedEmail(r, ctx);
    default: throw new Error(`Unknown email kind: ${kind}`);
  }
}

function redact(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>").slice(0, 500);
}

/** Called after locking/updating the reservation, using the same lock order as delivery. */
export async function suppressObsoleteEmails(tx: Tx, reservationId: string, status: string) {
  const obsolete = EMAIL_KINDS.filter((kind) => !canDeliver(kind, status));
  if (!obsolete.length) return;
  await tx.update(emailOutbox).set({
    status: "failed", suppressedAt: new Date(), lockedAt: null, lockToken: null,
    lastError: "Correo omitido: el estado de la reserva cambió.",
  }).where(and(
    eq(emailOutbox.reservationId, reservationId),
    sql`${emailOutbox.kind} in (${sql.join(obsolete.map((kind) => sql`${kind}`), sql`, `)})`,
    sql`${emailOutbox.status} <> 'sent'`,
    isNull(emailOutbox.suppressedAt),
  ));
}

/** Lock reservation first, then event, matching admin transitions/deletion. */
async function lockEvent(tx: Tx, claim: Claim) {
  const [r] = claim.reservation_id
    ? await tx.select().from(reservations).where(eq(reservations.id, claim.reservation_id)).for("update")
    : [];
  const [event] = await tx.select().from(emailOutbox).where(eq(emailOutbox.id, claim.id)).for("update");
  if (!event || event.status !== "sending" || event.lockToken !== claim.lock_token) return null;
  return { r, event };
}

async function stopIfObsolete(tx: Tx, event: Event, status: string | undefined): Promise<Outcome | null> {
  if (event.suppressedAt || !status || !canDeliver(event.kind, status)) {
    await tx.update(emailOutbox).set({
      status: "failed", suppressedAt: new Date(), lockedAt: null, lockToken: null,
      lastError: "Correo omitido: la reserva ya no está en el estado correspondiente.",
    }).where(eq(emailOutbox.id, event.id));
    return "suppressed";
  }
  if (event.reviewRequiredAt || retryWindowExpired(event.firstAttemptAt)) {
    await tx.update(emailOutbox).set({
      status: "failed", reviewRequiredAt: event.reviewRequiredAt ?? new Date(),
      lockedAt: null, lockToken: null, lastError: REVIEW_MESSAGE,
    }).where(eq(emailOutbox.id, event.id));
    return "failed";
  }
  return null;
}

/**
 * Claim one event at a time so a slow batch cannot age unprocessed leases.
 * Tokens fence late workers; reservation locks serialize sends and state changes.
 */
export async function processOutbox(opts: { reservationId?: string; limit?: number } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
  const scope = opts.reservationId ? sql`and reservation_id = ${opts.reservationId}` : sql``;
  const results = { claimed: 0, sent: 0, retrying: 0, failed: 0, suppressed: 0, skipped: 0 };
  for (let i = 0; i < limit; i++) {
    const [claim] = await db.execute<Claim>(sql`
      update email_outbox set status = 'sending', locked_at = now(),
        lock_token = gen_random_uuid(), attempts = attempts + 1
      where id in (
        select id from email_outbox
        where suppressed_at is null and review_required_at is null and (
          (status = 'pending' and next_attempt_at <= now()) or
          (status = 'sending' and locked_at < now() - ${`${STALE_LOCK_MINUTES} minutes`}::interval)
        ) ${scope}
        order by next_attempt_at, id limit 1 for update skip locked
      ) returning id, reservation_id, lock_token
    `);
    if (!claim) break;
    results.claimed++;
    results[await deliver(claim)]++;
  }
  return results;
}

async function deliver(claim: Claim): Promise<Outcome> {
  try {
    // Public contact details are read before locking, outside the transaction.
    const ctx = await emailContext();
    // Commit the exact provider payload and retry deadline BEFORE any HTTP call.
    // This survives a crash after the provider accepts but before we mark sent.
    const stopped = await db.transaction(async (tx): Promise<Outcome | null> => {
      const locked = await lockEvent(tx, claim);
      if (!locked) return "skipped";
      const { r, event } = locked;
      const stop = await stopIfObsolete(tx, event, r?.status);
      if (stop) return stop;
      assertEmailConfigured();
      const payload = event.payload ?? prepareEmail(buildMessage(event.kind, event.reservationSnapshot ?? snapshot(r!), ctx));
      await tx.update(emailOutbox).set({
        payload, firstAttemptAt: event.firstAttemptAt ?? new Date(),
      }).where(eq(emailOutbox.id, event.id));
      return null;
    });
    if (stopped) return stopped;

    return await db.transaction(async (tx): Promise<Outcome> => {
      const locked = await lockEvent(tx, claim);
      if (!locked) return "skipped";
      const { r, event } = locked;
      const stop = await stopIfObsolete(tx, event, r?.status);
      if (stop) return stop;
      if (!event.payload) throw new Error("Missing persisted email payload");
      // Cancellation waits until this bounded provider call finishes. A message
      // already accepted by the provider cannot be recalled by the application.
      const { providerId } = await sendEmail(event.payload, `outbox/${event.id}`);
      await tx.update(emailOutbox).set({
        status: "sent", sentAt: new Date(), providerId, lastError: null,
        lockedAt: null, lockToken: null,
      }).where(eq(emailOutbox.id, event.id));
      return "sent";
    });
  } catch (err) {
    const configuration = err instanceof EmailNotConfiguredError;
    if (!configuration) console.error("[outbox] delivery failed", claim.id, redact(err));
    // Only the current lease owner may change retry state.
    return db.transaction(async (tx): Promise<Outcome> => {
      const locked = await lockEvent(tx, claim);
      if (!locked) return "skipped";
      const { r, event } = locked;
      const stop = await stopIfObsolete(tx, event, r?.status);
      if (stop) return stop;
      const failed = !configuration && event.attempts >= MAX_ATTEMPTS;
      const delay = configuration ? 15 : Math.min(2 ** event.attempts, 360);
      await tx.update(emailOutbox).set({
        status: failed ? "failed" : "pending",
        attempts: configuration ? Math.max(0, event.attempts - 1) : event.attempts,
        nextAttemptAt: sql`now() + ${`${delay} minutes`}::interval`, lastError: redact(err),
        lockedAt: null, lockToken: null,
      }).where(eq(emailOutbox.id, event.id));
      return failed ? "failed" : "retrying";
    });
  }
}

/** Manual retries never reset the original deduplication deadline or payload. */
export async function requeueEmail(id: string, reservationId: string) {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(reservations).where(eq(reservations.id, reservationId)).for("update");
    const [event] = await tx.select().from(emailOutbox).where(and(
      eq(emailOutbox.id, id), eq(emailOutbox.reservationId, reservationId),
    )).for("update");
    if (!event || !["failed", "pending"].includes(event.status)) return null;
    if (await stopIfObsolete(tx, event, r?.status)) return null;
    await tx.update(emailOutbox).set({
      status: "pending", attempts: 0, nextAttemptAt: sql`now()`, lockedAt: null, lockToken: null,
    }).where(eq(emailOutbox.id, id));
    return { reservationId };
  });
}

export async function listEmailsForReservation(reservationId: string) {
  return db.select().from(emailOutbox).where(eq(emailOutbox.reservationId, reservationId))
    .orderBy(desc(emailOutbox.createdAt));
}

export async function getOutboxHealth() {
  const [row] = await db.select({
    failed: sql<number>`count(*) filter (where ${emailOutbox.status} = 'failed' and ${emailOutbox.suppressedAt} is null)::int`,
    overdue: sql<number>`count(*) filter (where ${emailOutbox.status} in ('pending', 'sending') and ${emailOutbox.createdAt} < now() - interval '30 minutes')::int`,
  }).from(emailOutbox);
  return { failed: row?.failed ?? 0, overdue: row?.overdue ?? 0 };
}
