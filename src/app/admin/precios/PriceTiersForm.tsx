"use client";

import { useActionState } from "react";
import {
  upsertPriceTiers,
  type PriceTiersFormState,
} from "@/features/pricing-rules/actions";
import type { PriceTier } from "@/features/reservations/pricing";

const inputCls =
  "w-full h-10 rounded-md border border-line bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal";

export function PriceTiersForm({ tiers }: { tiers: PriceTier[] }) {
  const [state, action, pending] = useActionState<PriceTiersFormState, FormData>(
    upsertPriceTiers,
    null,
  );
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3">
        {tiers.map((t) => (
          <fieldset key={t.id} className="grid grid-cols-3 gap-3 items-end">
            <legend className="sr-only">
              Grupo de {t.minGuests} a {t.maxGuests} huéspedes
            </legend>
            <label className="block space-y-1.5">
              <span className="tracking-label text-[11px] text-ink/70">Desde (huéspedes)</span>
              <input
                name={`tier.${t.id}.min`}
                type="number"
                min={1}
                max={15}
                required
                defaultValue={t.minGuests}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="tracking-label text-[11px] text-ink/70">Hasta</span>
              <input
                name={`tier.${t.id}.max`}
                type="number"
                min={1}
                max={15}
                required
                defaultValue={t.maxGuests}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="tracking-label text-[11px] text-ink/70">USD / noche</span>
              <input
                name={`tier.${t.id}.price`}
                type="number"
                step="0.01"
                min={1}
                required
                defaultValue={t.nightlyCents / 100}
                className={inputCls}
              />
            </label>
            {fe[`tier.${t.id}.min`] || fe[`tier.${t.id}.price`] ? (
              <span className="col-span-3 text-xs text-rose-700">
                {fe[`tier.${t.id}.min`] ?? fe[`tier.${t.id}.price`]}
              </span>
            ) : null}
          </fieldset>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button
          disabled={pending}
          className="rounded-full bg-ink text-bg tracking-label text-[11px] px-5 py-2.5 hover:bg-deep-ocean transition disabled:opacity-40"
        >
          {pending ? "Guardando…" : "Guardar tarifas por grupo"}
        </button>
        {state && !state.ok ? <span className="text-xs text-rose-700">{state.error}</span> : null}
        {state?.ok ? <span className="text-xs text-emerald-700">Tarifas actualizadas.</span> : null}
      </div>
    </form>
  );
}
