"use client";

import { formatUSD } from "@/lib/money";
import { formatEs } from "@/lib/dates";
import type { StayCalc } from "../pricing";

export function StaySummary({ stay }: { stay: StayCalc | null }) {
  if (!stay || stay.nights === 0) {
    return (
      <aside className="rounded-2xl border border-line bg-white/70 p-6 space-y-3" aria-live="polite">
        <p className="tracking-label text-xs text-ink/60">Resumen</p>
        <p className="text-ink/60 text-sm">
          Selecciona fechas en el calendario para ver el total de tu estadía.
        </p>
      </aside>
    );
  }

  const tooShort = stay.nights < stay.minNightsRequired;
  const hasSavings = stay.savingsCents > 0;
  const discountedNights = stay.breakdown.filter((n) => n.cents < n.baseCents).length;

  return (
    <aside className="rounded-2xl border border-line bg-white/70 p-6 space-y-4" aria-live="polite">
      <p className="tracking-label text-xs text-ink/60">Resumen</p>

      <p className="text-xs text-ink/70">
        Tarifa para grupos de {stay.tier.minGuests} a {stay.tier.maxGuests} huéspedes:{" "}
        {formatUSD(stay.tier.nightlyCents)} por noche.
      </p>

      <ul className="space-y-1.5 text-sm">
        {stay.breakdown.map((n) => {
          const discounted = n.cents < n.baseCents;
          return (
            <li key={n.date} className="flex justify-between gap-3 text-ink/80">
              <span className="capitalize">{formatEs(n.date, "EEE d MMM")}</span>
              <span className="flex items-baseline gap-2 tabular-nums">
                {discounted ? (
                  <s className="text-ink/40 text-xs">
                    <span className="sr-only">Antes </span>
                    {formatUSD(n.baseCents)}
                  </s>
                ) : null}
                <span>{formatUSD(n.cents)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {stay.appliedRuleNames.length > 0 ? (
        <p className="text-xs text-ink/60 flex items-center gap-2 flex-wrap">
          <span>Tarifa de temporada aplicada: {stay.appliedRuleNames.join(", ")}.</span>
        </p>
      ) : null}

      {hasSavings ? (
        <div className="flex justify-between items-baseline gap-3 text-xs text-emerald-700">
          <span>
            Ahorras {stay.effectiveDiscountPct ? `${stay.effectiveDiscountPct}% ` : ""}frente a la
            tarifa de tu grupo
            {discountedNights < stay.nights
              ? ` (${discountedNights} de ${stay.nights} noches con descuento)`
              : ""}
          </span>
          <span className="font-medium tabular-nums">{formatUSD(stay.savingsCents)}</span>
        </div>
      ) : null}

      <div className="border-t border-line pt-3 flex justify-between items-baseline">
        <span className="tracking-label text-xs text-ink/70">
          Total · {stay.nights} {stay.nights === 1 ? "noche" : "noches"}
        </span>
        <span className="text-right">
          {hasSavings ? (
            <s className="block text-ink/40 text-xs tabular-nums">
              <span className="sr-only">Antes </span>
              {formatUSD(stay.baseTotalCents)}
            </s>
          ) : null}
          <span className="font-display text-2xl tabular-nums">{formatUSD(stay.totalCents)}</span>
        </span>
      </div>

      {tooShort ? (
        <p className="text-sm text-rose-700 bg-rose/25 border border-rose/40 rounded-md px-3 py-2">
          Estas fechas requieren mínimo {stay.minNightsRequired} noches.
        </p>
      ) : null}

      <p className="text-[11px] text-ink/50">
        Precios en dólares estadounidenses (USD). Tras revisar tu solicitud te enviaremos las
        instrucciones para el depósito por transferencia, Yape o Plin.
      </p>
    </aside>
  );
}
