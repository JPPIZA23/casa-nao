import Link from "next/link";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { getDashboardKpis, getMonthHeatmap } from "@/features/reservations/queries.admin";
import { formatUSDPrecise } from "@/lib/money";
import { formatEs, toIso } from "@/lib/dates";
import { missingCronEnv, missingNotificationEnv } from "@/lib/env";
import { getOutboxHealth } from "@/features/notifications/outbox";
import { eachDayOfInterval, parseISO } from "date-fns";

export default async function AdminHomePage() {
  const [kpis, heatmap] = await Promise.all([getDashboardKpis(), getMonthHeatmap(0)]);
  const outbox = await getOutboxHealth();
  const missingEnv = [...missingNotificationEnv(), ...missingCronEnv()];
  const days = eachDayOfInterval({
    start: parseISO(heatmap.start),
    end: parseISO(heatmap.end),
  });

  return (
    <div className="space-y-10">
      <header>
        <p className="tracking-label text-xs text-ink/60">Resumen</p>
        <h1 className="text-3xl font-display">Hoy en CASA NAO</h1>
      </header>

      {missingEnv.length > 0 ? (
        <p role="alert" className="rounded-xl border border-rose/60 bg-rose/20 p-4 text-sm">
          Las notificaciones por correo no están configuradas ({missingEnv.join(", ")}). Las
          solicitudes se guardan y los correos quedan en cola hasta configurarlas.
        </p>
      ) : null}
      {outbox.failed > 0 || outbox.overdue > 0 ? (
        <p role="alert" className="rounded-xl border border-rose/60 bg-rose/20 p-4 text-sm">
          Correos con problemas: {outbox.failed} fallidos, {outbox.overdue} en cola hace más de 30
          minutos. Revisa el detalle de cada reserva para reintentar.
        </p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-4">
        <Kpi label="Pendientes" value={String(kpis.pending)} />
        <Kpi label="Llegadas confirmadas (mes)" value={String(kpis.confirmedArrivalsThisMonth)} />
        <Kpi
          label="Valor reservado (llegadas del mes)"
          value={formatUSDPrecise(kpis.bookedValueCentsThisMonth)}
        />
        <Kpi
          label="Ocupación (noches confirmadas)"
          value={`${kpis.occupancyPct}%`}
          hint={`${kpis.occupiedNights} noches reservadas · ${kpis.manualBlockedNights} bloqueadas manualmente`}
        />
      </section>

      <section>
        <h2 className="tracking-label text-xs text-ink/60 mb-3">Mapa de ocupación · este mes</h2>
        <div className="grid grid-cols-7 gap-1.5 rounded-xl border border-line bg-white/60 p-4">
          {days.map((d) => {
            const iso = toIso(d);
            const reason = heatmap.map[iso];
            return (
              <div
                key={iso}
                title={`${iso}${reason ? ` — ${reason}` : " — libre"}`}
                className={
                  "aspect-square rounded-sm flex items-center justify-center text-[10px] " +
                  (reason === "reservation"
                    ? "bg-teal text-white"
                    : reason
                      ? "bg-rose/60 text-ink"
                      : "bg-sand/40 text-ink/50")
                }
              >
                {d.getDate()}
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between mb-3">
          <h2 className="tracking-label text-xs text-ink/60">Últimas 5 solicitudes</h2>
          <Link
            href="/admin/reservas"
            className="tracking-label text-[11px] underline underline-offset-4"
          >
            Ver todas →
          </Link>
        </div>
        <ul className="divide-y divide-line rounded-xl border border-line bg-white/60">
          {kpis.latest.length === 0 ? (
            <li className="p-4 text-ink/60 text-sm">Aún no hay reservas.</li>
          ) : (
            kpis.latest.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/reservas/${r.id}`}
                  className="flex items-center justify-between p-4 hover:bg-sand/30"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {r.firstName} {r.lastName}
                    </p>
                    <p className="text-xs text-ink/60">
                      {formatEs(r.checkIn)} → {formatEs(r.checkOut)} · {r.nights} noches ·{" "}
                      {r.guests} huéspedes
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm">{formatUSDPrecise(r.totalCents)}</span>
                    <StatusBadge status={r.status} />
                  </div>
                </Link>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white/60 p-5">
      <p className="tracking-label text-[11px] text-ink/60">{label}</p>
      <p className="mt-2 font-display text-3xl">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-ink/50">{hint}</p> : null}
    </div>
  );
}

