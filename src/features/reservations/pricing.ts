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
};

export type BasePricingInput = {
  nightlyCents: number;
  minNights: number;
  maxGuests: number;
};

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
 * Nights are the days in `[checkIn, checkOut)`. Callers must validate the
 * interval (see `validateStayDates`) before calling.
 */
export function calculateStay(
  checkIn: Date | string,
  checkOut: Date | string,
  rules: readonly PricingRuleInput[],
  base: BasePricingInput,
): StayCalc {
  const start = typeof checkIn === "string" ? parseISO(checkIn) : checkIn;
  const end = typeof checkOut === "string" ? parseISO(checkOut) : checkOut;

  const nightDates = end > start ? eachDayOfInterval({ start, end }).slice(0, -1) : [];

  let minNightsRequired = base.minNights;
  const applied = new Set<string>();

  const breakdown: StayNight[] = nightDates.map((d) => {
    const iso = toIso(d);
    const hit = resolveRule(iso, rules);
    const cents = hit ? hit.nightlyCents : base.nightlyCents;
    if (hit?.minNights) minNightsRequired = Math.max(minNightsRequired, hit.minNights);
    if (hit?.name) applied.add(hit.name);
    return {
      date: iso,
      cents,
      baseCents: base.nightlyCents,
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
