import type { Metadata } from "next";
import Link from "next/link";
import { getBasePricing, getUpcomingPricingRules } from "@/features/reservations/queries";
import { formatTime12h, getPublicSettings } from "@/features/settings/public-settings";
import { formatEs } from "@/lib/dates";
import { formatUSDWhole } from "@/lib/money";
import { nightlyPrice } from "@/features/reservations/pricing";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Precios",
  description:
    "Tarifa por noche de CASA NAO según el tamaño del grupo y temporadas vigentes.",
  alternates: { canonical: "/precios" },
};

export default async function PreciosPage() {
  const [base, rules, settings] = await Promise.all([
    getBasePricing(),
    getUpcomingPricingRules(),
    getPublicSettings(),
  ]);

  return (
    <div className="pt-24 pb-24">
      <div className="mx-auto max-w-4xl px-6">
        <header className="mb-10">
          <p className="tracking-label text-xs text-ink/60 mb-3">Precios</p>
          <h1 className="text-4xl md:text-5xl font-display">Tarifa por noche</h1>
        </header>

        <section className="space-y-6">
          <p className="text-ink/80 leading-relaxed">
            CASA NAO es una residencia frente al mar para hasta {base.maxGuests} huéspedes. La
            tarifa incluye toda la casa con sus cinco habitaciones, áreas comunes, piscina de
            borde infinito y limpieza diaria de 8am a 4pm.
          </p>

          <div className="rounded-2xl border border-line bg-sand/40 p-8 md:p-10">
            <h2 className="tracking-label text-xs text-ink/60 mb-5">Tarifa según tu grupo</h2>
            <ul className="divide-y divide-line">
              {base.tiers.map((t) => (
                <li key={t.id} className="py-3 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-ink/80">
                    {t.minGuests} a {t.maxGuests} personas
                  </span>
                  <span className="font-display text-3xl md:text-4xl leading-none">
                    {formatUSDWhole(t.nightlyCents)}
                    <span className="text-base text-ink/60 font-sans"> / noche</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink/70">
              Casa completa · mínimo {base.minNights} noches · check-in{" "}
              {formatTime12h(settings.checkin_time)} · check-out{" "}
              {formatTime12h(settings.checkout_time)}.
            </p>
          </div>

          {rules.length > 0 ? (
            <div className="rounded-2xl border border-line p-8 md:p-10 space-y-4">
              <h2 className="tracking-label text-xs text-ink/60">Temporadas y promociones vigentes</h2>
              <ul className="divide-y divide-line">
                {rules.map((r) => (
                  <li key={r.id} className="py-3 flex flex-wrap items-baseline justify-between gap-2">
                    <span>
                      <span className="font-medium">{r.name}</span>
                      <span className="block text-sm text-ink/60">
                        {formatEs(r.startDate, "d MMM yyyy")} – {formatEs(r.endDate, "d MMM yyyy")}
                        {r.minNights ? ` · mínimo ${r.minNights} noches` : ""}
                      </span>
                    </span>
                    {r.kind === "discount" && r.discountPct ? (
                      <span className="rounded-full bg-emerald-600/10 text-emerald-700 px-2 py-0.5 text-xs font-medium">
                        –{r.discountPct}% sobre la tarifa de tu grupo
                      </span>
                    ) : (
                      <span className="text-sm text-ink/80 text-right">
                        {base.tiers
                          .map(
                            (t) =>
                              `${t.minGuests}–${t.maxGuests}: ${formatUSDWhole(nightlyPrice(r, t))}`,
                          )
                          .join(" · ")}{" "}
                        <span className="text-ink/60">/ noche</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink/60">
                El calendario de reservas aplica estas tarifas automáticamente a cada noche.
              </p>
            </div>
          ) : null}

          <p className="text-ink/80 leading-relaxed">
            Reservar CASA NAO significa tener la propiedad entera para tu grupo: sin compartir
            espacios y con la libertad de disfrutar la playa, la piscina y el balcón a tu ritmo.
            Precios en dólares estadounidenses (USD).
          </p>
        </section>

        <section className="mt-16 space-y-4">
          <h2 className="text-2xl font-display">¿Listo para reservar?</h2>
          <p className="text-ink/80 leading-relaxed">
            Revisa la disponibilidad y envía tu solicitud. Te responderemos en menos de 12 horas
            con las instrucciones para el depósito; las fechas quedan reservadas cuando lo
            confirmamos.
          </p>
          <div className="pt-2">
            <Link
              href="/#reserva"
              className="inline-flex min-h-11 items-center tracking-label text-xs bg-ink text-bg rounded-full px-6 py-3 hover:bg-deep-ocean transition"
            >
              Consultar disponibilidad
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
