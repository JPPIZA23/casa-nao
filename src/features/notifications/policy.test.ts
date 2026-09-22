import { describe, expect, it } from "vitest";
import { canDeliver, retryWindowExpired, SAFE_RETRY_WINDOW_MS } from "./policy";

describe("notification lifecycle", () => {
  it("never confirms cancelled, rejected, or pending reservations", () => {
    for (const status of ["cancelled", "rejected", "pending"]) {
      expect(canDeliver("guest_reservation_confirmed", status)).toBe(false);
    }
    expect(canDeliver("guest_reservation_confirmed", "confirmed")).toBe(true);
  });
  it("suppresses outdated acknowledgements and unknown event kinds", () => {
    expect(canDeliver("guest_request_received", "confirmed")).toBe(false);
    expect(canDeliver("staff_new_request", "rejected")).toBe(false);
    expect(canDeliver("unknown", "pending")).toBe(false);
  });
  it("stops retries before the provider deduplication window expires", () => {
    const first = new Date("2026-10-01T00:00:00Z");
    expect(retryWindowExpired(first, first.getTime() + SAFE_RETRY_WINDOW_MS - 1)).toBe(false);
    expect(retryWindowExpired(first, first.getTime() + SAFE_RETRY_WINDOW_MS)).toBe(true);
    expect(retryWindowExpired(null)).toBe(false);
  });
});
