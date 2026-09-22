import { describe, expect, it } from "vitest";
import { isValidCheckout, validateStayDates } from "./rules";

const today = "2026-09-21";

describe("validateStayDates", () => {
  it("accepts a normal stay", () => {
    expect(validateStayDates("2026-10-01", "2026-10-04", today)).toEqual({});
  });
  it("rejects impossible calendar dates", () => {
    expect(validateStayDates("2026-02-30", "2026-03-02", today).checkIn).toBeDefined();
  });
  it("rejects past arrivals but allows arriving today", () => {
    expect(validateStayDates("2020-01-01", "2020-01-03", today).checkIn).toBeDefined();
    expect(validateStayDates(today, "2026-09-23", today)).toEqual({});
  });
  it("rejects equal and reversed dates", () => {
    expect(validateStayDates("2026-10-01", "2026-10-01", today).checkOut).toBeDefined();
    expect(validateStayDates("2026-10-05", "2026-10-01", today).checkOut).toBeDefined();
  });
  it("enforces the 30-night maximum", () => {
    expect(validateStayDates("2026-10-01", "2026-10-31", today)).toEqual({});
    expect(validateStayDates("2026-10-01", "2026-11-01", today).checkOut).toMatch(/30/);
  });
  it("enforces the 18-month horizon", () => {
    expect(validateStayDates("2028-03-18", "2028-03-21", today)).toEqual({});
    expect(validateStayDates("2028-03-20", "2028-03-22", today).checkOut).toBeDefined();
    expect(validateStayDates("9999-01-01", "9999-01-03", today).checkOut).toBeDefined();
  });
});

describe("isValidCheckout", () => {
  const blocked = new Set(["2026-10-05", "2026-10-06"]);
  it("allows departing on the day another stay arrives", () => {
    expect(isValidCheckout("2026-10-02", "2026-10-05", blocked, today)).toBe(true);
  });
  it("rejects stays spanning an occupied night", () => {
    expect(isValidCheckout("2026-10-02", "2026-10-06", blocked, today)).toBe(false);
    expect(isValidCheckout("2026-10-04", "2026-10-08", blocked, today)).toBe(false);
  });
  it("allows arriving on the day the previous stay departs", () => {
    expect(isValidCheckout("2026-10-07", "2026-10-09", blocked, today)).toBe(true);
  });
});
