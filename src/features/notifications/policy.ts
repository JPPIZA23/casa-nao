/** Stop slightly before Resend's 24-hour retention to allow for clock/network skew. */
export const SAFE_RETRY_WINDOW_MS = 23 * 60 * 60 * 1000;

export function retryWindowExpired(firstAttemptAt: Date | null, now = Date.now()): boolean {
  return firstAttemptAt !== null && now - firstAttemptAt.getTime() >= SAFE_RETRY_WINDOW_MS;
}

export function canDeliver(kind: string, status: string): boolean {
  if (kind === "guest_reservation_confirmed") return status === "confirmed";
  if (kind === "guest_request_received" || kind === "staff_new_request") return status === "pending";
  return false;
}
