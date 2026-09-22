import "server-only";

import { and, asc, desc, eq, gt, gte, ilike, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  reservations,
  blockedDates,
  pricingRules,
  pricingRuleTierPrices,
  reservationEvents,
} from "@/db/schema";
import { listEmailsForReservation } from "@/features/notifications/outbox";
import { assertAdmin } from "@/lib/supabase/server";
import { addMonthsIso, monthBounds, todayIso } from "@/lib/dates";
import { BOOKING_HORIZON_MONTHS } from "./rules";

export const ADMIN_PAGE_SIZE = 50;

export type AdminReservationFilters = {
  status?: "pending" | "confirmed" | "rejected" | "cancelled" | "all";
  search?: string;
  /** Stays overlapping [from, to]: check-out after `from`, check-in on/before `to`. */
  from?: string;
  to?: string;
  page?: number;
};

export async function listReservations(f: AdminReservationFilters = {}) {
  await assertAdmin();
  const where: SQL[] = [];
  if (f.status && f.status !== "all") where.push(eq(reservations.status, f.status));
  if (f.from) where.push(gt(reservations.checkOut, f.from));
  if (f.to) where.push(lte(reservations.checkIn, f.to));
  const search = f.search?.trim().slice(0, 100);
  if (search) {
    const q = `%${search.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    where.push(
      or(
        ilike(reservations.email, q),
        ilike(reservations.firstName, q),
        ilike(reservations.lastName, q),
        ilike(reservations.docNumber, q),
        ilike(reservations.reference, q),
      )!,
    );
  }
  const page = Math.max(1, Math.floor(f.page ?? 1));
  const rows = await db
    .select()
    .from(reservations)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(reservations.createdAt), desc(reservations.id))
    .limit(ADMIN_PAGE_SIZE + 1)
    .offset((page - 1) * ADMIN_PAGE_SIZE);
  return {
    rows: rows.slice(0, ADMIN_PAGE_SIZE),
    page,
    hasMore: rows.length > ADMIN_PAGE_SIZE,
  };
}

export async function getReservation(id: string) {
  await assertAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await db.select().from(reservations).where(eq(reservations.id, id)).limit(1);
  return rows[0] ?? null;
}

/**
 * Monthly KPIs for the property-local current month.
 * - Arrivals/booked value: confirmed stays whose check-in falls in the month
 *   (booked value, not received payment).
 * - Occupancy: confirmed reservation nights in the month / days in month.
 * - Manual blocks are reported separately as unavailable nights.
 */
export async function getDashboardKpis() {
  await assertAdmin();
  const { start, end, days } = monthBounds(0);

  const statsPromise = db
    .select({
      pending: sql<number>`count(*) filter (where ${reservations.status} = 'pending')::int`,
      confirmedArrivals: sql<number>`count(*) filter (where ${reservations.status} = 'confirmed' and ${reservations.checkIn} between ${start} and ${end})::int`,
      bookedValue: sql<number>`coalesce(sum(${reservations.totalCents}) filter (where ${reservations.status} = 'confirmed' and ${reservations.checkIn} between ${start} and ${end}), 0)::bigint`,
    })
    .from(reservations);

  const nightsPromise = db
    .select({
      occupied: sql<number>`count(*) filter (where ${blockedDates.reason} = 'reservation' and ${reservations.status} = 'confirmed')::int`,
      manual: sql<number>`count(*) filter (where ${blockedDates.reason} <> 'reservation')::int`,
    })
    .from(blockedDates)
    .leftJoin(reservations, eq(blockedDates.reservationId, reservations.id))
    .where(and(gte(blockedDates.date, start), lte(blockedDates.date, end)));

  const latestPromise = db
    .select()
    .from(reservations)
    .orderBy(desc(reservations.createdAt))
    .limit(5);

  const [[stats], [nights], latest] = await Promise.all([
    statsPromise,
    nightsPromise,
    latestPromise,
  ]);

  return {
    pending: stats?.pending ?? 0,
    confirmedArrivalsThisMonth: stats?.confirmedArrivals ?? 0,
    bookedValueCentsThisMonth: Number(stats?.bookedValue ?? 0),
    occupiedNights: nights?.occupied ?? 0,
    manualBlockedNights: nights?.manual ?? 0,
    occupancyPct: Math.round(((nights?.occupied ?? 0) / days) * 100),
    latest,
  };
}

async function unavailableDates(start: string, end: string) {
  return db
    .select({ date: blockedDates.date, reason: blockedDates.reason })
    .from(blockedDates)
    .leftJoin(reservations, eq(blockedDates.reservationId, reservations.id))
    .where(
      and(
        gte(blockedDates.date, start),
        lte(blockedDates.date, end),
        or(ne(blockedDates.reason, "reservation"), eq(reservations.status, "confirmed")),
      ),
    );
}

export async function getMonthHeatmap(monthOffset = 0) {
  await assertAdmin();
  const { start, end } = monthBounds(monthOffset);
  const rows = await unavailableDates(start, end);
  const map: Record<string, string> = {};
  for (const r of rows) map[r.date] = r.reason;
  return { start, end, map };
}

/** Unavailable dates from the start of this month through the booking horizon. */
export async function getAdminCalendarReasons() {
  await assertAdmin();
  const { start } = monthBounds(0);
  const rows = await unavailableDates(start, addMonthsIso(todayIso(), BOOKING_HORIZON_MONTHS));
  return Object.fromEntries(rows.map((r) => [r.date, r.reason])) as Record<string, string>;
}

export async function listPricingRulesForAdmin() {
  await assertAdmin();
  const [rules, tierRows] = await Promise.all([
    db.select().from(pricingRules).orderBy(asc(pricingRules.startDate)),
    db.select().from(pricingRuleTierPrices),
  ]);
  return rules.map((r) => ({
    ...r,
    tierPrices: Object.fromEntries(
      tierRows.filter((t) => t.ruleId === r.id).map((t) => [t.tierId, t.nightlyCents]),
    ) as Record<string, number>,
  }));
}

export async function getReservationActivity(reservationId: string) {
  await assertAdmin();
  const [emails, events] = await Promise.all([
    listEmailsForReservation(reservationId),
    db
      .select()
      .from(reservationEvents)
      .where(eq(reservationEvents.reservationId, reservationId))
      .orderBy(asc(reservationEvents.createdAt)),
  ]);
  return { emails, events };
}
