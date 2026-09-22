import { describe, expect, it } from "vitest";
import {
  calculateStay,
  monthlyDiscountBadges,
  resolveRule,
  tierForGuests,
  type PricingRuleInput,
} from "./pricing";

const tiers = [
  { id: "t1", minGuests: 1, maxGuests: 4, nightlyCents: 32000 },
  { id: "t2", minGuests: 5, maxGuests: 9, nightlyCents: 45000 },
  { id: "t3", minGuests: 10, maxGuests: 15, nightlyCents: 70000 },
];
const base = { minNights: 2, maxGuests: 15, tiers };

const discount = (over: Partial<PricingRuleInput>): PricingRuleInput => ({
  name: "Promo",
  startDate: "2026-10-01",
  endDate: "2026-10-31",
  nightlyCents: 56000,
  minNights: null,
  priority: 100,
  kind: "discount",
  discountPct: 20,
  ...over,
});

describe("calculateStay", () => {
  it("prices every night at base without rules", () => {
    const s = calculateStay("2026-11-01", "2026-11-04", [], base, 12);
    expect(s.nights).toBe(3);
    expect(s.totalCents).toBe(210000);
    expect(s.appliedDiscountPct).toBeNull();
    expect(s.effectiveDiscountPct).toBeNull();
  });

  it("does not show 20% when only one of two nights is discounted", () => {
    const s = calculateStay("2026-10-31", "2026-11-02", [discount({})], base, 12);
    expect(s.totalCents).toBe(56000 + 70000);
    expect(s.appliedDiscountPct).toBeNull();
    expect(s.effectiveDiscountPct).toBe(10);
  });

  it("shows the uniform discount when every night has it", () => {
    const s = calculateStay("2026-10-02", "2026-10-04", [discount({})], base, 12);
    expect(s.appliedDiscountPct).toBe(20);
    expect(s.effectiveDiscountPct).toBe(20);
  });

  it("applies the strictest seasonal minimum nights", () => {
    const s = calculateStay(
      "2026-12-30",
      "2027-01-01",
      [discount({ kind: "manual", discountPct: null, nightlyCents: 90000, startDate: "2026-12-20", endDate: "2027-01-05", minNights: 4 })],
      base,
      12,
    );
    expect(s.minNightsRequired).toBe(4);
  });

  it("returns zero nights for empty or reversed intervals", () => {
    expect(calculateStay("2026-10-05", "2026-10-05", [], base, 12).nights).toBe(0);
    expect(calculateStay("2026-10-05", "2026-10-01", [], base, 12).nights).toBe(0);
  });
});

describe("resolveRule", () => {
  it("prefers higher priority", () => {
    const low = discount({ id: "a", priority: 1 });
    const high = discount({ id: "b", priority: 5, nightlyCents: 90000 });
    expect(resolveRule("2026-10-10", [low, high])).toBe(high);
  });
  it("breaks priority ties deterministically regardless of input order", () => {
    const wide = discount({ id: "a", startDate: "2026-10-01", endDate: "2026-10-31" });
    const narrow = discount({ id: "b", startDate: "2026-10-10", endDate: "2026-10-12" });
    expect(resolveRule("2026-10-11", [wide, narrow])).toBe(narrow);
    expect(resolveRule("2026-10-11", [narrow, wide])).toBe(narrow);
    const x = discount({ id: "x" });
    const y = discount({ id: "y" });
    expect(resolveRule("2026-10-11", [y, x])).toBe(x);
  });
});

describe("monthlyDiscountBadges", () => {
  const october = [{ ym: "2026-10", start: "2026-10-01", end: "2026-10-31" }];
  it("badges a month fully covered by one discount", () => {
    expect(monthlyDiscountBadges(october, [discount({})])).toEqual([
      { ym: "2026-10", pct: 20, ruleName: "Promo" },
    ]);
  });
  it("suppresses the badge when a higher-priority rule overrides part of the month", () => {
    const override = discount({
      kind: "manual",
      discountPct: null,
      nightlyCents: 90000,
      priority: 200,
      startDate: "2026-10-15",
      endDate: "2026-10-16",
    });
    expect(monthlyDiscountBadges(october, [discount({}), override])).toEqual([]);
  });
});

describe("group-size tiers", () => {
  it("picks the tier by guest count at the boundaries", () => {
    expect(tierForGuests(tiers, 1).id).toBe("t1");
    expect(tierForGuests(tiers, 4).id).toBe("t1");
    expect(tierForGuests(tiers, 5).id).toBe("t2");
    expect(tierForGuests(tiers, 9).id).toBe("t2");
    expect(tierForGuests(tiers, 10).id).toBe("t3");
    expect(tierForGuests(tiers, 15).id).toBe("t3");
  });

  it("prices each night at the group's tier", () => {
    expect(calculateStay("2026-11-01", "2026-11-03", [], base, 2).totalCents).toBe(64000);
    expect(calculateStay("2026-11-01", "2026-11-03", [], base, 7).totalCents).toBe(90000);
  });

  it("applies percentage seasons to the tier price", () => {
    const s = calculateStay("2026-10-02", "2026-10-03", [discount({})], base, 3);
    expect(s.totalCents).toBe(25600);
    expect(s.breakdown[0].baseCents).toBe(32000);
  });

  it("uses the fixed season price for the group's tier", () => {
    const fixed = discount({
      kind: "manual",
      discountPct: null,
      nightlyCents: 90000,
      tierPrices: { t1: 40000, t2: 55000, t3: 90000 },
    });
    expect(calculateStay("2026-10-02", "2026-10-03", [fixed], base, 2).totalCents).toBe(40000);
    expect(calculateStay("2026-10-02", "2026-10-03", [fixed], base, 6).totalCents).toBe(55000);
  });

  it("falls back to the legacy single price when a tier price is missing", () => {
    const legacy = discount({ kind: "manual", discountPct: null, nightlyCents: 56000, tierPrices: null });
    expect(calculateStay("2026-10-02", "2026-10-03", [legacy], base, 2).totalCents).toBe(56000);
  });
});
