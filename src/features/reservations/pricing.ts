import { eachDayOfInterval, parseISO } from "date-fns";
import { toIso } from "@/lib/dates";

export type PricingRuleKind = "manual" | "discount";

export type PricingRuleInput = {
  id?: string;
  name?: string;
  startDate: string;
  endDate: string;
  nightlyCents: number;
  minNights: number | null;
  priority: number;
  kind: PricingRuleKind;
  discountPct: number | null;
  /** Fixed-price seasons: nightly price per tier id. */
  tierPrices?: Record<string, number> | null;
};

export type PriceTier = {
  id: string;
  minGuests: number;
  maxGuests: number;
  nightlyCents: number;
};

export type BasePricingInput = {
  minNights: number;
  maxGuests: number;
  /** Group-size prices, sorted by `minGuests`, covering 1..maxGuests. */
  tiers: PriceTier[];
};

/** Tier that prices a group of `guests` (clamped to the configured range). */
export function tierForGuests(tiers: readonly PriceTier[], guests: number): PriceTier {
  if (!tiers.length) throw new Error("No price tiers configured");
  const sorted = [...tiers].sort((a, b) => a.minGuests - b.minGuests);
  return (
    sorted.find((t) => guests >= t.minGuests && guests <= t.maxGuests) ??
    (guests < sorted[0].minGuests ? sorted[0] : sorted[sorted.length - 1])
  );
}

/** Nightly price for one night given the resolved season (if any) and tier. */
export function nightlyPrice(rule: PricingRuleInput | undefined, tier: PriceTier): number {
  if (!rule) return tier.nightlyCents;
  if (rule.kind === "discount" && rule.discountPct) {
    return Math.round(tier.nightlyCents * (1 - rule.discountPct / 100));
  }
  return rule.tierPrices?.[tier.id] ?? rule.nightlyCents;
}

export type StayNight = {
  date: string;
  cents: number;
  baseCents: number;
  ruleName?: string;
  ruleKind?: PricingRuleKind;
  discountPct?: number | null;
};

export type StayCalc = {
  nights: number;
  /** Group-size tier used for every night of this quote. */
  tier: PriceTier;
  breakdown: StayNight[];
  totalCents: number;
  baseTotalCents: number;
  savingsCents: number;
  minNightsRequired: number;
  appliedRuleNames: string[];
  /** Set only when every night has the same percentage discount. */
  appliedDiscountPct: number | null;
  /** Actual saving vs. base, as a whole percentage of the base total. */
  effectiveDiscountPct: number | null;
};

function span(r: PricingRuleInput): number {
  return parseISO(r.endDate).getTime() - parseISO(r.startDate).getTime();
}

/**
 * Deterministic precedence for rules covering the same night:
 * higher priority, then the narrower date range, then the lexically
 * smaller id/name. Admin saving rejects equal-priority overlaps, so the
 * tiebreakers only matter for legacy data.
 */
export function compareRules(a: PricingRuleInput, b: PricingRuleInput): number {
  if (a.priority !== b.priority) return b.priority - a.priority;
  const bySpan = span(a) - span(b);
  if (bySpan !== 0) return bySpan;
  const ak = a.id ?? a.name ?? "";
  const bk = b.id ?? b.name ?? "";
  return ak < bk ? -1 : ak > bk ? 1 : 0;
}

/** The single rule that prices `iso`, or undefined for the base rate. */
export function resolveRule<R extends PricingRuleInput>(
  iso: string,
  rules: readonly R[],
): R | undefined {
  let best: R | undefined;
  for (const r of rules) {
    if (iso < r.startDate || iso > r.endDate) continue;
    if (!best || compareRules(r, best) < 0) best = r;
  }
  return best;
}

/**
 * Pure stay calculator. `checkIn` and `checkOut` are date-only.
 * Nights are the days in `[checkIn, checkOut)`; each night is priced for the
 * group's size tier. Callers must validate the interval (see
 * `validateStayDates`) and guest count before calling.
 */
export function calculateStay(
  checkIn: Date | string,
  checkOut: Date | string,
  rules: readonly PricingRuleInput[],
  base: BasePricingInput,
  guests: number,
): StayCalc {
  const tier = tierForGuests(base.tiers, guests);
  const start = typeof checkIn === "string" ? parseISO(checkIn) : checkIn;
  const end = typeof checkOut === "string" ? parseISO(checkOut) : checkOut;

  const nightDates = end > start ? eachDayOfInterval({ start, end }).slice(0, -1) : [];

  let minNightsRequired = base.minNights;
  const applied = new Set<string>();

  const breakdown: StayNight[] = nightDates.map((d) => {
    const iso = toIso(d);
    const hit = resolveRule(iso, rules);
    const cents = nightlyPrice(hit, tier);
    if (hit?.minNights) minNightsRequired = Math.max(minNightsRequired, hit.minNights);
    if (hit?.name) applied.add(hit.name);
    return {
      date: iso,
      cents,
      baseCents: tier.nightlyCents,
      ruleName: hit?.name,
      ruleKind: hit?.kind,
      discountPct: hit?.kind === "discount" ? hit.discountPct : null,
    };
  });

  const totalCents = breakdown.reduce((a, b) => a + b.cents, 0);
  const baseTotalCents = breakdown.reduce((a, b) => a + b.baseCents, 0);
  const savingsCents = Math.max(0, baseTotalCents - totalCents);

  const firstPct = breakdown[0]?.discountPct ?? null;
  const uniformPct =
    firstPct && breakdown.every((n) => n.discountPct === firstPct) ? firstPct : null;

  return {
    nights: breakdown.length,
    tier,
    breakdown,
    totalCents,
    baseTotalCents,
    savingsCents,
    minNightsRequired,
    appliedRuleNames: [...applied],
    appliedDiscountPct: uniformPct,
    effectiveDiscountPct:
      savingsCents > 0 && baseTotalCents > 0
        ? Math.round((savingsCents / baseTotalCents) * 100)
        : null,
  };
}

/**
 * Months (property-local `YYYY-MM`) in which every night resolves to the same
 * discount rule. Uses the same resolver as quotes, so a higher-priority rule
 * inside the month suppresses the badge.
 */
export function monthlyDiscountBadges(
  months: readonly { ym: string; start: string; end: string }[],
  rules: readonly PricingRuleInput[],
): { ym: string; pct: number; ruleName: string }[] {
  const result: { ym: string; pct: number; ruleName: string }[] = [];
  for (const m of months) {
    const days = eachDayOfInterval({ start: parseISO(m.start), end: parseISO(m.end) });
    let winner: PricingRuleInput | undefined;
    let uniform = true;
    for (const d of days) {
      const hit = resolveRule(toIso(d), rules);
      if (!hit || hit.kind !== "discount" || !hit.discountPct) {
        uniform = false;
        break;
      }
      if (!winner) winner = hit;
      else if (hit !== winner) {
        uniform = false;
        break;
      }
    }
    if (uniform && winner?.discountPct) {
      result.push({ ym: m.ym, pct: winner.discountPct, ruleName: winner.name ?? "" });
    }
  }
  return result;
}
