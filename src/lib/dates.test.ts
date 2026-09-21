import { describe, expect, it } from "vitest";
import { formatEs, isIsoDate, monthBounds, stayNightDates, todayIso, fromIso, toIso } from "./dates";

describe("isIsoDate", () => {
  it("accepts real dates and rejects impossible ones", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-01")).toBe(false);
    expect(isIsoDate("not-a-date")).toBe(false);
  });
});

describe("todayIso", () => {
  it("uses the property time zone, not UTC", () => {
    // 03:30 UTC on Oct 2 is still Oct 1 in Lima (UTC-5).
    expect(todayIso(new Date("2026-10-02T03:30:00Z"))).toBe("2026-10-01");
    expect(todayIso(new Date("2026-10-02T05:00:00Z"))).toBe("2026-10-02");
  });
});

describe("stayNightDates", () => {
  it("covers [checkIn, checkOut)", () => {
    const nights = stayNightDates(fromIso("2026-10-01"), fromIso("2026-10-04")).map(toIso);
    expect(nights).toEqual(["2026-10-01", "2026-10-02", "2026-10-03"]);
  });
});

describe("monthBounds", () => {
  it("returns inclusive month limits", () => {
    expect(monthBounds(0, "2026-02-15")).toEqual({ start: "2026-02-01", end: "2026-02-28", days: 28 });
    expect(monthBounds(1, "2026-12-31").start).toBe("2027-01-01");
  });
});

describe("formatEs", () => {
  it("formats in Spanish", () => {
    expect(formatEs("2026-10-01")).toBe("jue 1 oct 2026");
  });
});
