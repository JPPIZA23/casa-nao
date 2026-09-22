import type { pricingRules } from "@/db/schema";
import { listPricingRulesForAdmin } from "@/features/reservations/queries.admin";
import {
  deletePricingRule,
  upsertPricingRule,
} from "@/features/pricing-rules/actions";
import { getBasePricing } from "@/features/reservations/queries";
import { nightlyPrice, type PriceTier } from "@/features/reservations/pricing";
import { formatUSDPrecise } from "@/lib/money";
import { formatEs } from "@/lib/dates";
import { RuleForm } from "./RuleForm";
import { BasePricingForm } from "./BasePricingForm";
import { PriceTiersForm } from "./PriceTiersForm";

export const dynamic = "force-dynamic";

type AdminRule = typeof pricingRules.$inferSelect & { tierPrices: Record<string, number> };

export default async function PreciosPage() {
  const [rules, base] = await Promise.all([listPricingRulesForAdmin(), getBasePricing()]);
  const { tiers } = base;

  return (
    <div className="space-y-10">
      <header>
        <p className="tracking-label text-xs text-ink/60">Precios</p>
        <h1 className="text-3xl font-display">Tarifas</h1>
        <p className="text-ink/70 mt-1 max-w-xl">
          El precio por noche depende del tamaño del grupo. Las temporadas pueden aplicar un
          descuento o un precio fijo por grupo, y se aplican automáticamente al calendario.
        </p>
      </header>

      <section className="rounded-xl border border-line bg-white/60 p-5 space-y-4">
        <div>
          <h2 className="tracking-label text-[11px] text-ink/60">Tarifa por grupo</h2>
          <ul className="mt-2 space-y-1">
            {tiers.map((t) => (
              <li key={t.id} className="flex justify-between max-w-sm">
                <span className="text-sm text-ink/70">
                  {t.minGuests}–{t.maxGuests} huéspedes
                </span>
                <span className="font-display text-xl">{formatUSDPrecise(t.nightlyCents)}</span>
              </li>
            ))}
          </ul>
        </div>
        <details>
          <summary className="cursor-pointer tracking-label text-[11px] text-ink/60 hover:text-ink">
            Editar tarifas por grupo
          </summary>
          <div className="pt-3">
            <PriceTiersForm tiers={tiers} />
            <p className="text-[11px] text-ink/50 mt-2">
              Los rangos deben cubrir de 1 a 15 huéspedes sin huecos. Las reservas ya recibidas
              conservan el total cotizado.
            </p>
          </div>
        </details>
      </section>

      <section className="rounded-xl border border-line bg-white/60 p-5 space-y-4">
        <div>
          <h2 className="tracking-label text-[11px] text-ink/60">Reglas generales</h2>
          <p className="text-sm text-ink/70 mt-1">
            Mínimo {base.minNights} noches · capacidad máxima {base.maxGuests} huéspedes.
          </p>
        </div>
        <details>
          <summary className="cursor-pointer tracking-label text-[11px] text-ink/60 hover:text-ink">
            Editar reglas generales
          </summary>
          <div className="pt-3">
            <BasePricingForm base={base} />
          </div>
        </details>
      </section>

      <section>
        <h2 className="tracking-label text-[11px] text-ink/60 mb-3">Temporadas configuradas</h2>
        <div className="space-y-4">
          {rules.length === 0 ? (
            <p className="text-ink/60 text-sm">
              Aún no has creado temporadas. Crea la primera abajo.
            </p>
          ) : (
            rules.map((r) => <RuleCard key={r.id} rule={r} tiers={tiers} />)
          )}
        </div>
      </section>

      <section>
        <h2 className="tracking-label text-[11px] text-ink/60 mb-3">Nueva temporada</h2>
        <RuleForm action={upsertPricingRule} tiers={tiers} submitLabel="Crear temporada" />
      </section>
    </div>
  );
}

function RuleCard({ rule, tiers }: { rule: AdminRule; tiers: PriceTier[] }) {
  const del = async () => {
    "use server";
    await deletePricingRule(rule.id);
  };
  const isDiscount = rule.kind === "discount";
  return (
    <div className="rounded-xl border border-line bg-white/60 p-5 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-display text-xl">{rule.name}</p>
            <span
              className={
                isDiscount
                  ? "rounded-full bg-emerald-600/10 text-emerald-700 px-2 py-0.5 text-[11px] font-medium"
                  : "rounded-full bg-ink/10 text-ink/70 px-2 py-0.5 text-[11px] font-medium"
              }
            >
              {isDiscount ? `Descuento –${rule.discountPct ?? ""}%` : "Precio fijo"}
            </span>
          </div>
          <p className="text-sm text-ink/70">
            {formatEs(rule.startDate)} → {formatEs(rule.endDate)}
          </p>
          <p className="text-xs text-ink/60">
            {rule.minNights ? `Mínimo ${rule.minNights} noches · ` : ""}
            {rule.active ? "Activa" : "Pausada"}
          </p>
        </div>
        <ul className="text-sm space-y-0.5 min-w-48">
          {tiers.map((t) => (
            <li key={t.id} className="flex justify-between gap-4">
              <span className="text-ink/60">
                {t.minGuests}–{t.maxGuests}
              </span>
              <span className="font-medium">
                {formatUSDPrecise(nightlyPrice({ ...rule, tierPrices: rule.tierPrices }, t))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <details>
        <summary className="cursor-pointer tracking-label text-[11px] text-ink/60 hover:text-ink">
          Editar temporada
        </summary>
        <div className="pt-3">
          <RuleForm
            action={upsertPricingRule}
            rule={rule}
            tiers={tiers}
            submitLabel="Guardar cambios"
          />
        </div>
      </details>
      <form action={del}>
        <button className="tracking-label text-[11px] text-rose-700 underline underline-offset-4">
          Eliminar temporada
        </button>
      </form>
    </div>
  );
}
