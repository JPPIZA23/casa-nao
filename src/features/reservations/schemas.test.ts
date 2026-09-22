import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reservationInputSchema } from "./schemas";

const valid = {
  checkIn: "2026-10-01",
  checkOut: "2026-10-04",
  guests: "4",
  docType: "DNI",
  docNumber: "12345678",
  firstName: "Ana",
  lastName: "Pérez",
  email: "Ana@Example.com",
  phone: "+51987654321",
  message: "",
  consent: "on",
  submissionKey: "5b0c7f1e-8f8a-4c1b-9d59-7b9d2a3c4e5f",
  quotedTotalCents: "210000",
};

describe("reservationInputSchema", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-21T15:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("accepts a valid request and normalizes fields", () => {
    const r = reservationInputSchema.parse(valid);
    expect(r.email).toBe("ana@example.com");
    expect(r.message).toBeNull();
    expect(r.guests).toBe(4);
    expect(r.quotedTotalCents).toBe(210000);
  });

  it("rejects February 30 with a field error", () => {
    const r = reservationInputSchema.safeParse({ ...valid, checkIn: "2027-02-30", checkOut: "2027-03-02" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === "checkIn")).toBe(true);
  });

  it("rejects more than 15 guests and missing consent", () => {
    expect(reservationInputSchema.safeParse({ ...valid, guests: "16" }).success).toBe(false);
    expect(reservationInputSchema.safeParse({ ...valid, consent: undefined }).success).toBe(false);
  });

  it("rejects a checkout far in the future before any night expansion", () => {
    const r = reservationInputSchema.safeParse({ ...valid, checkOut: "9999-01-01" });
    expect(r.success).toBe(false);
  });
});
