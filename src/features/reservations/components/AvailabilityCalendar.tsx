"use client";

import { DayPicker, type DateRange, type MonthCaptionProps } from "react-day-picker";
import { es } from "date-fns/locale";
import { parseISO } from "date-fns";
import { useMemo } from "react";
import { toIso } from "@/lib/dates";
import { bookingHorizonIso, isValidCheckout } from "../rules";
import "react-day-picker/style.css";

type MonthlyDiscount = { ym: string; pct: number; ruleName: string };

type Props = {
  value: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
  blockedIso: string[];
  /** Property-local today, from the server, so every visitor sees the same bounds. */
  today: string;
  monthlyDiscounts?: MonthlyDiscount[];
  describedBy?: string;
};

/**
 * Occupied nights are `[checkIn, checkOut)`: a blocked date cannot be an
 * arrival or a night of the stay, but it can be the departure day.
 */
export function AvailabilityCalendar({
  value,
  onChange,
  blockedIso,
  today,
  monthlyDiscounts = [],
  describedBy,
}: Props) {
  const blocked = useMemo(() => new Set(blockedIso), [blockedIso]);
  const horizon = bookingHorizonIso(today);
  const startMonth = parseISO(today);
  const endMonth = parseISO(horizon);

  const selectingCheckout = Boolean(value?.from && !value.to);
  const fromIso = value?.from ? toIso(value.from) : null;

  const isDisabled = (day: Date) => {
    const iso = toIso(day);
    if (iso < today || iso > horizon) return true;
    if (!blocked.has(iso)) return false;
    // A blocked day stays clickable only as a valid departure.
    return !(selectingCheckout && fromIso && isValidCheckout(fromIso, iso, blocked, today));
  };

  const handleDayClick = (day: Date) => {
    const iso = toIso(day);
    if (!value?.from || value.to) {
      if (!blocked.has(iso)) onChange({ from: day, to: undefined });
      return;
    }
    const from = toIso(value.from);
    if (iso > from && isValidCheckout(from, iso, blocked, today)) {
      onChange({ from: value.from, to: day });
    } else if (!blocked.has(iso)) {
      onChange({ from: day, to: undefined });
    }
  };

  const bookedDates = useMemo(() => blockedIso.map((d) => parseISO(d)), [blockedIso]);

  const discountByYm = useMemo(() => {
    const m = new Map<string, MonthlyDiscount>();
    for (const d of monthlyDiscounts) m.set(d.ym, d);
    return m;
  }, [monthlyDiscounts]);

  const MonthCaption = useMemo(
    () =>
      function MonthCaptionWithBadge(props: MonthCaptionProps) {
        const { calendarMonth, displayIndex: _displayIndex, children, ...divProps } = props;
        void _displayIndex;
        const date = calendarMonth.date;
        const ym = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const discount = discountByYm.get(ym);
        return (
          <div {...divProps} className={(divProps.className ?? "") + " flex items-center justify-between gap-2"}>
            <div className="flex-1 min-w-0">{children}</div>
            {discount ? (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 text-emerald-700 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
                title={`${discount.ruleName} · ${discount.pct}% de descuento todo el mes`}
              >
                <span aria-hidden>%</span>
                <span>–{discount.pct}%</span>
                <span className="sr-only">de descuento todo el mes ({discount.ruleName})</span>
              </span>
            ) : null}
          </div>
        );
      },
    [discountByYm],
  );

  return (
    <div className="rounded-2xl border border-line bg-white/70 p-4" aria-describedby={describedBy}>
      <DayPicker
        mode="range"
        selected={value}
        onSelect={() => undefined}
        onDayClick={handleDayClick}
        disabled={isDisabled}
        modifiers={{ booked: bookedDates }}
        modifiersClassNames={{ booked: "cn-booked" }}
        locale={es}
        numberOfMonths={2}
        pagedNavigation
        startMonth={startMonth}
        endMonth={endMonth}
        weekStartsOn={1}
        components={{ MonthCaption }}
        classNames={{
          selected: "bg-teal text-white",
          range_start: "bg-teal text-white rounded-l-full",
          range_end: "bg-teal text-white rounded-r-full",
          range_middle: "bg-teal/30 text-ink",
          disabled: "bg-rose/30 text-ink/40 line-through",
          today: "underline",
        }}
      />
      <p className="mt-2 text-xs text-ink/60" aria-live="polite">
        {selectingCheckout
          ? "Ahora elige tu fecha de salida. Puedes salir el mismo día en que llega otro huésped."
          : "Elige tu fecha de llegada."}
      </p>
      <div className="mt-3 flex gap-4 text-[11px] tracking-label text-ink/60 flex-wrap">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-teal" /> Seleccionado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-rose/60" /> Noche no disponible
        </span>
        {monthlyDiscounts.length > 0 ? (
          <span className="inline-flex items-center gap-2">
            <span className="rounded-full bg-emerald-600/10 text-emerald-700 px-1.5 py-0.5 text-[10px]">
              –%
            </span>{" "}
            Mes con descuento
          </span>
        ) : null}
      </div>
    </div>
  );
}
