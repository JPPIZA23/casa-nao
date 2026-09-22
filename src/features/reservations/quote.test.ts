import { describe, expect, it } from "vitest";
import { applicableRevision } from "./quote";
import { calculateStay } from "./pricing";

const selection = { checkIn: "2026-10-01", checkOut: "2026-10-03", guests: 2 };
const stay = calculateStay(selection.checkIn, selection.checkOut, [], {
  nightlyCents: 80000, minNights: 2, maxGuests: 15,
});
const revision = { ...selection, stay };

describe("revised quote selection", () => {
  it("uses the complete authoritative breakdown and total for the same stay", () => {
    const selected = applicableRevision(revision, selection);
    expect(selected?.stay.totalCents).toBe(160000);
    expect(selected?.stay.breakdown.map((night) => night.cents)).toEqual([80000, 80000]);
  });
  it.each([
    { ...selection, checkIn: "2026-10-02" },
    { ...selection, checkOut: "2026-10-04" },
    { ...selection, guests: 3 },
  ])("does not submit an old revision after changing the selection", (changed) => {
    expect(applicableRevision(revision, changed)).toBeUndefined();
  });
});
