import { addDaysIso, addMonthsIso, isIsoDate, nightsBetween } from "@/lib/dates";

/** Hard property limit; admin can lower capacity but never above this. */
export const PROPERTY_MAX_GUESTS = 15;
export const MAX_STAY_NIGHTS = 30;
export const BOOKING_HORIZON_MONTHS = 18;

/** Last date a guest may check out on, counted from property-local today. */
export function bookingHorizonIso(today: string): string {
  return addMonthsIso(today, BOOKING_HORIZON_MONTHS);
}

export type StayDateErrors = { checkIn?: string; checkOut?: string };

/**
 * Validates a requested interval before any pricing or night expansion.
 * `today` is the property-local date (see `todayIso`).
 */
export function validateStayDates(
  checkIn: string,
  checkOut: string,
  today: string,
): StayDateErrors {
  const errors: StayDateErrors = {};
  if (!isIsoDate(checkIn)) errors.checkIn = "Fecha de llegada inválida";
  if (!isIsoDate(checkOut)) errors.checkOut = "Fecha de salida inválida";
  if (errors.checkIn || errors.checkOut) return errors;

  if (checkIn < today) {
    errors.checkIn = "La fecha de llegada no puede estar en el pasado";
  }
  if (checkOut <= checkIn) {
    errors.checkOut = "La fecha de salida debe ser posterior a la llegada";
    return errors;
  }
  if (checkOut > bookingHorizonIso(today)) {
    errors.checkOut = `Solo aceptamos solicitudes hasta ${BOOKING_HORIZON_MONTHS} meses adelante`;
  } else if (nightsBetween(checkIn, checkOut) > MAX_STAY_NIGHTS) {
    errors.checkOut = `La estadía máxima es de ${MAX_STAY_NIGHTS} noches`;
  }
  return errors;
}

/**
 * Whether `checkOut` is a valid departure after `checkIn` given occupied
 * nights. Occupancy is `[checkIn, checkOut)`, so departing on the morning
 * another stay begins is allowed.
 */
export function isValidCheckout(
  checkIn: string,
  checkOut: string,
  blocked: ReadonlySet<string>,
  today: string,
): boolean {
  const errors = validateStayDates(checkIn, checkOut, today);
  if (errors.checkIn || errors.checkOut) return false;
  for (let d = checkIn; d < checkOut; d = addDaysIso(d, 1)) {
    if (blocked.has(d)) return false;
  }
  return true;
}
