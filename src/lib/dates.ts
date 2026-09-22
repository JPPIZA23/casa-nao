import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  format,
  formatISO,
  parseISO,
  startOfMonth,
} from "date-fns";
import { es } from "date-fns/locale";

/** All booking dates are calendar days at the property. */
export const PROPERTY_TIME_ZONE = "America/Lima";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toIso(d: Date): string {
  return formatISO(d, { representation: "date" });
}

export function fromIso(s: string): Date {
  return parseISO(s);
}

/** True only for real calendar dates in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = parseISO(s);
  return !Number.isNaN(d.getTime()) && toIso(d) === s;
}

/** Today's date at the property, independent of server/browser time zone. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PROPERTY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(iso: string, days: number): string {
  return toIso(addDays(parseISO(iso), days));
}

export function addMonthsIso(iso: string, months: number): string {
  return toIso(addMonths(parseISO(iso), months));
}

export function nightsBetween(checkIn: Date | string, checkOut: Date | string): number {
  const a = typeof checkIn === "string" ? parseISO(checkIn) : checkIn;
  const b = typeof checkOut === "string" ? parseISO(checkOut) : checkOut;
  return Math.max(0, differenceInCalendarDays(b, a));
}

/**
 * All blocked dates for a stay: every night from check-in up to (but not
 * including) check-out. i.e. [checkIn, checkOut) in date-only terms.
 */
export function stayNightDates(checkIn: Date, checkOut: Date): Date[] {
  const n = nightsBetween(checkIn, checkOut);
  if (n <= 0) return [];
  return eachDayOfInterval({ start: checkIn, end: addDays(checkIn, n - 1) });
}

/** First and last day (inclusive) of a property-local month, offset from today. */
export function monthBounds(offset = 0, today: string = todayIso()) {
  const target = addMonths(parseISO(today), offset);
  const start = startOfMonth(target);
  const end = endOfMonth(target);
  return { start: toIso(start), end: toIso(end), days: end.getDate() };
}

export function formatEs(d: Date | string, pattern = "EEE d MMM yyyy"): string {
  const date = typeof d === "string" ? parseISO(d) : d;
  return format(date, pattern, { locale: es });
}

/** "14:00" → "2:00 pm" for guest-facing copy. */
export function formatTime12h(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}
