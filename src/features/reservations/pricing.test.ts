import { describe, expect, it } from "vitest";
import { calculateStay, monthlyDiscountBadges, resolveRule, type PricingRuleInput } from "./pricing";

const base = { nightlyCents: 70000, minNights: 2, maxGuests: 15 };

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
    const s = calculateStay("2026-11-01", "2026-11-04", [], base);
    expect(s.nights).toBe(3);
    expect(s.totalCents).toBe(210000);
    expect(s.appliedDiscountPct).toBeNull();
    expect(s.effectiveDiscountPct).toBeNull();
  });

  it("does not show 20% when only one of two nights is discounted", () => {
    const s = calculateStay("2026-10-31", "2026-11-02", [discount({})], base);
    expect(s.totalCents).toBe(56000 + 70000);
    expect(s.appliedDiscountPct).toBeNull();
    expect(s.effectiveDiscountPct).toBe(10);
  });

  it("shows the uniform discount when every night has it", () => {
    const s = calculateStay("2026-10-02", "2026-10-04", [discount({})], base);
    expect(s.appliedDiscountPct).toBe(20);
    expect(s.effectiveDiscountPct).toBe(20);
  });

  it("applies the strictest seasonal minimum nights", () => {
    const s = calculateStay(
      "2026-12-30",
      "2027-01-01",
      [discount({ kind: "manual", discountPct: null, nightlyCents: 90000, startDate: "2026-12-20", endDate: "2027-01-05", minNights: 4 })],
      base,
    );
    expect(s.minNightsRequired).toBe(4);
  });

  it("returns zero nights for empty or reversed intervals", () => {
    expect(calculateStay("2026-10-05", "2026-10-05", [], base).nights).toBe(0);
    expect(calculateStay("2026-10-05", "2026-10-01", [], base).nights).toBe(0);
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
