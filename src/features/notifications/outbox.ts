import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { emailOutbox, reservations } from "@/db/schema";
import {
  EmailNotConfiguredError,
  guestRequestReceivedEmail,
  guestReservationConfirmedEmail,
  sendEmail,
  staffNewRequestEmail,
  staffRecipient,
  type EmailMessage,
  type ReservationEmailData,
} from "@/lib/email";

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
const NOT_CONFIGURED_RETRY_MINUTES = 15;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Queue an email in the caller's transaction. One event per reservation/kind. */
export async function enqueueEmails(tx: Tx, reservationId: string, kinds: EmailKind[]) {
  if (!kinds.length) return;
  await tx
    .insert(emailOutbox)
    .values(kinds.map((kind) => ({ reservationId, kind })))
    .onConflictDoNothing();
}

function buildMessage(kind: string, r: ReservationEmailData): EmailMessage {
  switch (kind as EmailKind) {
    case "staff_new_request": {
      const to = staffRecipient();
      if (!to) throw new EmailNotConfiguredError();
      return staffNewRequestEmail(r, to);
    }
    case "guest_request_received":
      return guestRequestReceivedEmail(r);
    case "guest_reservation_confirmed":
      return guestReservationConfirmedEmail(r);
    default:
      throw new Error(`Unknown email kind: ${kind}`);
  }
}

function redact(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>").slice(0, 500);
}

type Claimed = { id: string; reservation_id: string | null; kind: string; attempts: number };

/**
 * Claims due events with `FOR UPDATE SKIP LOCKED` so concurrent workers never
 * send the same event, then delivers them. Rows stuck in `sending` (worker
 * crashed) are reclaimed after a timeout and resent with the same Resend
 * idempotency key.
 */
export async function processOutbox(opts: { reservationId?: string; limit?: number } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
  const scope = opts.reservationId
    ? sql`and reservation_id = ${opts.reservationId}`
    : sql``;
  const claimed = await db.execute<Claimed>(sql`
    update email_outbox
       set status = 'sending', locked_at = now(), attempts = attempts + 1
     where id in (
       select id from email_outbox
        where (
                (status = 'pending' and next_attempt_at <= now())
             or (status = 'sending' and locked_at < now() - ${`${STALE_LOCK_MINUTES} minutes`}::interval)
              )
          ${scope}
        order by next_attempt_at
        limit ${limit}
        for update skip locked
     )
    returning id, reservation_id, kind, attempts
  `);

  const results = { sent: 0, retrying: 0, failed: 0 };
  for (const event of claimed) {
    const outcome = await deliver(event);
    results[outcome]++;
  }
  return { claimed: claimed.length, ...results };
}

async function deliver(event: Claimed): Promise<"sent" | "retrying" | "failed"> {
  try {
    const [r] = event.reservation_id
      ? await db
          .select()
          .from(reservations)
          .where(eq(reservations.id, event.reservation_id))
          .limit(1)
      : [];
    if (!r) {
      await markFailed(event.id, "Reservation no longer exists");
      return "failed";
    }
    const message = buildMessage(event.kind, r);
    const { providerId } = await sendEmail(message, `outbox/${event.id}`);
    await db
      .update(emailOutbox)
      .set({ status: "sent", sentAt: new Date(), providerId, lastError: null, lockedAt: null })
      .where(eq(emailOutbox.id, event.id));
    return "sent";
  } catch (err) {
    if (err instanceof EmailNotConfiguredError) {
      // Configuration problems do not consume the retry budget.
      await db
        .update(emailOutbox)
        .set({
          status: "pending",
          attempts: sql`greatest(${emailOutbox.attempts} - 1, 0)`,
          nextAttemptAt: sql`now() + ${`${NOT_CONFIGURED_RETRY_MINUTES} minutes`}::interval`,
          lastError: err.message,
          lockedAt: null,
        })
        .where(eq(emailOutbox.id, event.id));
      return "retrying";
    }
    console.error("[outbox] delivery failed", event.id, event.kind, redact(err));
    if (event.attempts >= MAX_ATTEMPTS) {
      await markFailed(event.id, redact(err));
      return "failed";
    }
    const backoffMinutes = Math.min(2 ** event.attempts, 360);
    await db
      .update(emailOutbox)
      .set({
        status: "pending",
        nextAttemptAt: sql`now() + ${`${backoffMinutes} minutes`}::interval`,
        lastError: redact(err),
        lockedAt: null,
      })
      .where(eq(emailOutbox.id, event.id));
    return "retrying";
  }
}

async function markFailed(id: string, error: string) {
  await db
    .update(emailOutbox)
    .set({ status: "failed", lastError: error, lockedAt: null })
    .where(eq(emailOutbox.id, id));
}

/** Admin: put a failed/pending event back at the front of the queue. */
export async function requeueEmail(id: string) {
  const [row] = await db
    .update(emailOutbox)
    .set({ status: "pending", attempts: 0, nextAttemptAt: new Date(), lockedAt: null })
    .where(and(eq(emailOutbox.id, id), sql`${emailOutbox.status} in ('failed', 'pending')`))
    .returning({ reservationId: emailOutbox.reservationId });
  return row ?? null;
}

export async function listEmailsForReservation(reservationId: string) {
  return db
    .select()
    .from(emailOutbox)
    .where(eq(emailOutbox.reservationId, reservationId))
    .orderBy(desc(emailOutbox.createdAt));
}

export async function getOutboxHealth() {
  const [row] = await db
    .select({
      failed: sql<number>`count(*) filter (where ${emailOutbox.status} = 'failed')::int`,
      overdue: sql<number>`count(*) filter (where ${emailOutbox.status} in ('pending', 'sending') and ${emailOutbox.createdAt} < now() - interval '30 minutes')::int`,
    })
    .from(emailOutbox);
  return { failed: row?.failed ?? 0, overdue: row?.overdue ?? 0 };
}
