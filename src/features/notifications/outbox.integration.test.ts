import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { testClient, testDb } from "@/test/integration-db";
import { emailOutbox, reservations } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/dates";

const checkIn = addDaysIso(todayIso(), 14);
const checkOut = addDaysIso(todayIso(), 16);

const auth = vi.hoisted(() => ({ allowed: true }));
vi.mock("@/db", async () => ({ db: (await import("@/test/integration-db")).testDb }));
vi.mock("@/lib/email", async (original) => ({
  ...await original<typeof import("@/lib/email")>(), sendEmail: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => {
  class NotAuthorizedError extends Error {}
  return { NotAuthorizedError, assertAdmin: async () => {
    if (!auth.allowed) throw new NotAuthorizedError();
    return { email: "admin@example.com" };
  } };
});
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "127.0.0.1" }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));

import { sendEmail } from "@/lib/email";
import { enqueueEmails, processOutbox, requeueEmail } from "./outbox";
import { cancelConfirmedReservation, confirmReservation, submitReservation } from "@/features/reservations/actions";

async function reservation(status: "pending" | "confirmed" = "pending") {
  const [r] = await testDb.insert(reservations).values({
    checkIn, checkOut, nights: 2, guests: 2,
    docType: "DNI", docNumber: "12345678", firstName: "Test", lastName: "Guest",
    email: "guest@example.com", phone: "+51999999999", consent: true,
    nightlyBreakdown: "[]", totalCents: 140000, status, reference: `NAO-${randomUUID()}`,
  }).returning();
  return r;
}
async function queue(r: Awaited<ReturnType<typeof reservation>>) {
  await testDb.transaction((tx) => enqueueEmails(tx, r.id, [
    r.status === "confirmed" ? "guest_reservation_confirmed" : "guest_request_received",
  ]));
  const [event] = await testDb.select().from(emailOutbox);
  return event;
}
function form(key = randomUUID()) {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    checkIn, checkOut, guests: "2", docType: "DNI",
    docNumber: "12345678", firstName: "Test", lastName: "Guest", email: "guest@example.com",
    phone: "+51999999999", consent: "on", submissionKey: key, quotedTotalCents: "140000",
  })) data.set(name, value);
  return data;
}

// Opt-in and restricted to localhost/casa_nao_test by integration-db.ts.
describe.skipIf(!process.env.TEST_DATABASE_URL)("Postgres booking and notification integration", () => {
  beforeAll(async () => {
    // Reproduce Supabase-style API grants on a fresh test database, so the
    // permission migration is exercised rather than passing with absent roles.
    await testClient`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    end $$`;
    await testClient`alter default privileges in schema public grant all on tables to anon, authenticated`;
    await migrate(testDb, { migrationsFolder: "src/db/migrations" });
  });
  beforeEach(async () => {
    await testClient`truncate email_outbox, reservation_events, blocked_dates, reservations, rate_limits, base_pricing, settings, pricing_rules cascade`;
    auth.allowed = true;
    vi.mocked(sendEmail).mockReset().mockResolvedValue({ providerId: "provider-test-id" });
    vi.stubEnv("RESEND_API_KEY", "test-only-no-network");
    vi.stubEnv("RESEND_FROM", "original@example.com");
    vi.stubEnv("RESERVATION_NOTIFICATION_EMAIL", "staff@example.com");
  });
  afterAll(async () => { vi.unstubAllEnvs(); await testClient.end(); });

  it("installs and validates all 13 checks and the legacy compatibility column", async () => {
    const checks = await testClient`select convalidated from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace`;
    expect(checks).toHaveLength(13);
    expect(checks.every((c) => c.convalidated)).toBe(true);
    const column = await testClient`select column_name from information_schema.columns where table_name = 'reservations' and column_name = 'notified_at'`;
    expect(column).toHaveLength(1);
  });

  it.each(["anon", "authenticated"])("denies direct reservation reads to %s", async (role) => {
    await expect(testClient.begin(async (tx) => {
      // Role is from the fixed test list, never external input.
      await tx.unsafe(`set local role ${role}`);
      await tx`select id from reservations`;
    })).rejects.toMatchObject({ code: "42501" });
  });

  it("commits one request and two notification events for concurrent duplicate submits", async () => {
    const key = randomUUID();
    const results = await Promise.allSettled([submitReservation(null, form(key)), submitReservation(null, form(key))]);
    expect(results.every((r) => r.status === "rejected" && r.reason.message.startsWith("REDIRECT:"))).toBe(true);
    expect(await testDb.select().from(reservations)).toHaveLength(1);
    expect(await testDb.select().from(emailOutbox)).toHaveLength(2);
    const events = await testClient`select * from reservation_events`;
    expect(events).toHaveLength(1);
  });

  it("returns a complete revised quote without inserting a request", async () => {
    const data = form(); data.set("quotedTotalCents", "120000");
    const result = await submitReservation(null, data);
    expect(result?.revisedQuote?.stay.totalCents).toBe(140000);
    expect(result?.revisedQuote?.stay.breakdown).toHaveLength(2);
    expect(result?.revisedQuote?.checkIn).toBe(checkIn);
    expect(await testDb.select().from(reservations)).toHaveLength(0);
  });

  it("allows only one concurrent overlapping confirmation and queues only its email", async () => {
    const a = await reservation(), b = await reservation();
    const results = await Promise.all([confirmReservation(a.id), confirmReservation(b.id)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const nights = await testClient`select * from blocked_dates`;
    expect(nights).toHaveLength(2);
    expect(new Set(nights.map((n) => n.reservation_id)).size).toBe(1);
    expect(await testDb.select().from(emailOutbox)).toHaveLength(1);
  });

  it("rejects unauthorized confirmation without changing reservation or outbox", async () => {
    const r = await reservation(); auth.allowed = false;
    expect((await confirmReservation(r.id)).ok).toBe(false);
    expect(await testDb.select().from(emailOutbox)).toHaveLength(0);
    expect((await testDb.select().from(reservations))[0].status).toBe("pending");
  });

  it("suppresses queued confirmations in the cancellation transaction", async () => {
    const r = await reservation("confirmed"); const event = await queue(r);
    expect((await cancelConfirmedReservation(r.id)).ok).toBe(true);
    expect((await processOutbox()).claimed).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
    const [saved] = await testDb.select().from(emailOutbox);
    expect(saved.suppressedAt).not.toBeNull();
    expect(await requeueEmail(event.id, r.id)).toBeNull();
  });

  it("checks current status even if an external update bypassed suppression", async () => {
    const r = await reservation("confirmed"); await queue(r);
    await testDb.update(reservations).set({ status: "cancelled" }).where(eq(reservations.id, r.id));
    expect((await processOutbox()).suppressed).toBe(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("retries the identical persisted payload and sender after contact/configuration edits", async () => {
    const r = await reservation(); const event = await queue(r);
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("simulated uncertain timeout"));
    expect((await processOutbox()).retrying).toBe(1);
    const original = vi.mocked(sendEmail).mock.calls[0];
    await testDb.update(reservations).set({ firstName: "Changed", email: "changed@example.com" }).where(eq(reservations.id, r.id));
    vi.stubEnv("RESEND_FROM", "changed@example.com");
    await testDb.update(emailOutbox).set({ nextAttemptAt: new Date(0) }).where(eq(emailOutbox.id, event.id));
    expect((await processOutbox()).sent).toBe(1);
    expect(vi.mocked(sendEmail).mock.calls[1]).toEqual(original);
  });

  it("preserves the event's original contact snapshot before its first attempt", async () => {
    const r = await reservation(); await queue(r);
    await testDb.update(reservations).set({ email: "changed@example.com" }).where(eq(reservations.id, r.id));
    await processOutbox();
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe("guest@example.com");
  });

  it("does not send an event twice when two workers run concurrently", async () => {
    await queue(await reservation());
    const results = await Promise.all([processOutbox(), processOutbox()]);
    expect(results.reduce((total, r) => total + r.sent, 0)).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("keeps an unconfigured event retryable without starting its expiry clock", async () => {
    await queue(await reservation());
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await processOutbox()).retrying).toBe(1);
    expect(sendEmail).not.toHaveBeenCalled();
    const [saved] = await testDb.select().from(emailOutbox);
    expect(saved.firstAttemptAt).toBeNull();
    expect(saved.attempts).toBe(0);
    expect(saved.status).toBe("pending");
  });

  it("blocks expired uncertain deliveries including manual retries", async () => {
    const r = await reservation(); const event = await queue(r);
    await testDb.update(emailOutbox).set({ firstAttemptAt: new Date(Date.now() - 24 * 3600_000) }).where(eq(emailOutbox.id, event.id));
    expect((await processOutbox()).failed).toBe(1);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await requeueEmail(event.id, r.id)).toBeNull();
    expect((await testDb.select().from(emailOutbox))[0].reviewRequiredAt).not.toBeNull();
  });

  it("reclaims crashed leases with the original persisted request and key", async () => {
    const r = await reservation(); const event = await queue(r);
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("simulated worker/provider failure"));
    await processOutbox();
    const original = vi.mocked(sendEmail).mock.calls[0];
    await testDb.update(emailOutbox).set({ status: "sending", lockedAt: new Date(0), lockToken: randomUUID() }).where(eq(emailOutbox.id, event.id));
    expect((await processOutbox()).sent).toBe(1);
    expect(vi.mocked(sendEmail).mock.calls[1]).toEqual(original);
  });

  it("serializes cancellation behind an already-running provider call", async () => {
    const r = await reservation("confirmed"); await queue(r);
    let finish!: () => void;
    let started!: () => void;
    const sending = new Promise<void>((resolve) => { started = resolve; });
    vi.mocked(sendEmail).mockImplementationOnce(async () => {
      started(); await new Promise<void>((resolve) => { finish = resolve; });
      return { providerId: "provider-test-id" };
    });
    const work = processOutbox(); await sending;
    const cancelling = cancelConfirmedReservation(r.id);
    finish();
    expect((await work).sent).toBe(1);
    expect((await cancelling).ok).toBe(true);
    expect((await processOutbox()).claimed).toBe(0);
    expect((await testDb.select().from(reservations))[0].status).toBe("cancelled");
  });
});
