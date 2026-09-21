const usd = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "USD",
  currencyDisplay: "code",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdWhole = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "USD",
  currencyDisplay: "code",
  maximumFractionDigits: 0,
});

/** `USD 700.00` — always cents precision so line items add up to totals. */
export function formatUSD(cents: number): string {
  return usd.format(cents / 100);
}

/** Alias kept for existing call sites; identical to `formatUSD`. */
export const formatUSDPrecise = formatUSD;

/** Whole-dollar display for headline prices that are exact dollar amounts. */
export function formatUSDWhole(cents: number): string {
  return cents % 100 === 0 ? usdWhole.format(cents / 100) : usd.format(cents / 100);
}
