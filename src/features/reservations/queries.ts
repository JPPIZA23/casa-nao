import "server-only";

import { and, asc, desc, eq, gte, lte, ne, or } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { siteConfig } from "@/config/site";
import { db } from "@/db";
import {
  basePricing,
  blockedDates,
  priceTiers,
  pricingRules,
  pricingRuleTierPrices,
  reservations,
} from "@/db/schema";
import { monthBounds, todayIso } from "@/lib/dates";
import {
  monthlyDiscountBadges,
  type BasePricingInput,
  type PriceTier,
  type PricingRuleInput,
} from "./pricing";
import { bookingHorizonIso, PROPERTY_MAX_GUESTS } from "./rules";

/** Unavailable nights (confirmed stays + manual blocks) from today to the horizon. */
export const getBlockedDatesList = unstable_cache(
  async (): Promise<string[]> => {
    const today = todayIso();
    const rows = await db
      .select({ date: blockedDates.date })
      .from(blockedDates)
      .leftJoin(reservations, eq(blockedDates.reservationId, reservations.id))
      .where(
        and(
          gte(blockedDates.date, today),
          lte(blockedDates.date, bookingHorizonIso(today)),
          or(ne(blockedDates.reason, "reservation"), eq(reservations.status, "confirmed")),
        ),
      );
    return rows.map((r) => r.date);
  },
  ["reservations.blocked_dates"],
  { revalidate: 60, tags: ["blocked_dates"] },
);

export const getActivePricingRules = unstable_cache(
  async (): Promise<(PricingRuleInput & { id: string; name: string })[]> => {
    const [rows, tierRows] = await Promise.all([
      db
        .select()
        .from(pricingRules)
        .where(eq(pricingRules.active, true))
        .orderBy(asc(pricingRules.startDate)),
      db.select().from(pricingRuleTierPrices),
    ]);
    const byRule = new Map<string, Record<string, number>>();
    for (const t of tierRows) {
      const m = byRule.get(t.ruleId) ?? {};
      m[t.tierId] = t.nightlyCents;
      byRule.set(t.ruleId, m);
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      startDate: r.startDate,
      endDate: r.endDate,
      nightlyCents: r.nightlyCents,
      minNights: r.minNights,
      priority: r.priority,
      kind: r.kind,
      discountPct: r.discountPct,
      tierPrices: byRule.get(r.id) ?? null,
    }));
  },
  ["reservations.pricing_rules.active"],
  { revalidate: 60, tags: ["pricing_rules", "price_tiers"] },
);

/** Used only if the price_tiers table is empty; mirrors the seeded values. */
export const DEFAULT_PRICE_TIERS: PriceTier[] = [
  { id: "default-1", minGuests: 1, maxGuests: 4, nightlyCents: 32000 },
  { id: "default-2", minGuests: 5, maxGuests: 9, nightlyCents: 45000 },
  { id: "default-3", minGuests: 10, maxGuests: 15, nightlyCents: 65000 },
];

export const getPriceTiers = unstable_cache(
  async (): Promise<PriceTier[]> => {
    const rows = await db
      .select({
        id: priceTiers.id,
        minGuests: priceTiers.minGuests,
        maxGuests: priceTiers.maxGuests,
        nightlyCents: priceTiers.nightlyCents,
      })
      .from(priceTiers)
      .orderBy(asc(priceTiers.minGuests));
    return rows.length ? rows : DEFAULT_PRICE_TIERS;
  },
  ["reservations.price_tiers"],
  { revalidate: 60, tags: ["price_tiers"] },
);

const getBaseRow = unstable_cache(
  async () => {
    const [row] = await db
      .select({ minNights: basePricing.minNights, maxGuests: basePricing.maxGuests })
      .from(basePricing)
      .orderBy(desc(basePricing.updatedAt))
      .limit(1);
    return row ?? null;
  },
  ["reservations.base_pricing"],
  { revalidate: 60, tags: ["base_pricing"] },
);

export async function getBasePricing(): Promise<BasePricingInput> {
  const [row, tiers] = await Promise.all([getBaseRow(), getPriceTiers()]);
  return {
    minNights: row?.minNights ?? siteConfig.lowSeasonMinNights,
    maxGuests: Math.min(row?.maxGuests ?? PROPERTY_MAX_GUESTS, PROPERTY_MAX_GUESTS),
    tiers,
  };
}

export async function getMonthlyDiscounts(monthsAhead = 12) {
  const rules = await getActivePricingRules();
  const today = todayIso();
  const months = Array.from({ length: monthsAhead }, (_, i) => {
    const b = monthBounds(i, today);
    return { ym: b.start.slice(0, 7), start: b.start, end: b.end };
  });
  return monthlyDiscountBadges(months, rules);
}

/** Active rules that still apply to a future night, for the public price page. */
export async function getUpcomingPricingRules() {
  const today = todayIso();
  const rules = await getActivePricingRules();
  return rules.filter((r) => r.endDate >= today);
}

export async function getPricingSnapshot() {
  const [rules, base, blocked, monthlyDiscounts] = await Promise.all([
    getActivePricingRules(),
    getBasePricing(),
    getBlockedDatesList(),
    getMonthlyDiscounts(),
  ]);
  return { rules, base, blocked, monthlyDiscounts, today: todayIso() };
}
