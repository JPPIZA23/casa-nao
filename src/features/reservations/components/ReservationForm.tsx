"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toIso } from "@/lib/dates";
import { formatUSD } from "@/lib/money";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { StaySummary } from "./StaySummary";
import { PhoneInput } from "./PhoneInput";
import { submitReservation, type ReservationFormState } from "../actions";
import { calculateStay, type BasePricingInput, type PricingRuleInput } from "../pricing";
import { cn } from "@/lib/utils";
import { applicableRevision } from "../quote";

type Props = {
  blockedIso: string[];
  rules: PricingRuleInput[];
  base: BasePricingInput;
  monthlyDiscounts: { ym: string; pct: number; ruleName: string }[];
  today: string;
};

type DocType = "DNI" | "CE" | "PASSPORT";

const initial: ReservationFormState = null;

const MESSAGE_MAX = 1000;
const NAME_MAX = 50;
const EMAIL_MAX = 254;
const NAME_PATTERN = "[\\p{L}][\\p{L} '.\\-]{1,49}";

const FIELD_LABELS: Record<string, string> = {
  checkIn: "Fecha de llegada",
  checkOut: "Fecha de salida",
  docType: "Tipo de documento",
  docNumber: "Número de documento",
  lastName: "Apellidos",
  firstName: "Nombres",
  email: "Correo",
  phone: "Celular",
  guests: "Huéspedes",
  message: "Mensaje",
  consent: "Aceptación de políticas",
};

const DOC_CONFIG: Record<
  DocType,
  {
    inputMode: "numeric" | "text";
    maxLength: number;
    pattern: string;
    placeholder: string;
    title: string;
    sanitize: (value: string) => string;
  }
> = {
  DNI: {
    inputMode: "numeric",
    maxLength: 8,
    pattern: "\\d{8}",
    placeholder: "12345678",
    title: "DNI de 8 dígitos",
    sanitize: (value) => value.replace(/\D/g, "").slice(0, 8),
  },
  CE: {
    inputMode: "numeric",
    maxLength: 9,
    pattern: "\\d{9}",
    placeholder: "123456789",
    title: "Carné de extranjería de 9 dígitos",
    sanitize: (value) => value.replace(/\D/g, "").slice(0, 9),
  },
  PASSPORT: {
    inputMode: "text",
    maxLength: 12,
    pattern: "[A-Za-z0-9]{6,12}",
    placeholder: "A1234567",
    title: "Pasaporte alfanumérico de 6 a 12 caracteres",
    sanitize: (value) => value.replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase(),
  },
};

export function ReservationForm({ blockedIso, rules, base, monthlyDiscounts, today }: Props) {
  const [range, setRange] = useState<DateRange | undefined>();
  const [docType, setDocType] = useState<DocType>("DNI");
  const [docNumber, setDocNumber] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [guests, setGuests] = useState<number>(Math.min(2, base.maxGuests));
  // Stable per form instance; lets the server collapse retried submissions.
  const [submissionKey, setSubmissionKey] = useState("");
  useEffect(() => setSubmissionKey(crypto.randomUUID()), []);
  const [state, action, pending] = useActionState(submitReservation, initial);
  const summaryRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  const checkIn = range?.from ? toIso(range.from) : "";
  const checkOut = range?.to ? toIso(range.to) : "";

  const estimatedStay = useMemo(() => {
    if (!range?.from || !range?.to) return null;
    return calculateStay(range.from, range.to, rules, base, guests);
  }, [range, rules, base, guests]);

  const serverError = state && !state.ok ? state : null;
  const revision = applicableRevision(serverError?.revisedQuote, { checkIn, checkOut, guests });
  const err = serverError?.revisedQuote && !revision ? null : serverError;
  const stay = revision?.stay ?? estimatedStay;
  const tooShort = Boolean(stay && stay.nights < stay.minNightsRequired);
  const missingDates = !range?.from || !range?.to;
  const disabled = pending || missingDates || tooShort || !submissionKey;
  const fe = err?.fieldErrors ?? {};
  const revised = revision?.stay.totalCents;
  // After a price change, resubmitting with the revised total means acceptance.
  const quotedTotal = stay?.totalCents;

  useEffect(() => {
    if (err) summaryRef.current?.focus();
  }, [err]);

  const docCfg = DOC_CONFIG[docType];
  const errId = (name: string) => `${uid}-${name}-error`;

  const handleDocTypeChange = (next: DocType) => {
    setDocType(next);
    setDocNumber((prev) => DOC_CONFIG[next].sanitize(prev));
  };

  const fieldProps = (name: string) => ({
    id: `${uid}-${name}`,
    "aria-invalid": fe[name] ? true : undefined,
    "aria-describedby": fe[name] ? errId(name) : undefined,
  });

  return (
    <form action={action} className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-7 space-y-8">
        {err ? (
          <div
            ref={summaryRef}
            tabIndex={-1}
            role="alert"
            className="text-sm text-rose-700 bg-rose/25 border border-rose/40 rounded-md px-3 py-2 space-y-1 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            <p>{err.error}</p>
            {revised !== undefined ? (
              <p className="font-medium">Nuevo total: {formatUSD(revised)}</p>
            ) : null}
            {Object.keys(fe).length > 0 ? (
              <ul className="list-disc pl-5">
                {Object.entries(fe).map(([name, msg]) => (
                  <li key={name}>
                    <a href={`#${uid}-${name}`} className="underline">
                      {FIELD_LABELS[name] ?? name}
                    </a>
                    : {msg}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <fieldset className="space-y-3">
          <legend className="tracking-label text-xs text-ink/60 mb-3">1 · Elige tus fechas</legend>
          <div id={`${uid}-checkIn`} tabIndex={-1} />
          <div id={`${uid}-checkOut`} tabIndex={-1} />
          <AvailabilityCalendar
            value={range}
            onChange={setRange}
            blockedIso={blockedIso}
            today={today}
            monthlyDiscounts={monthlyDiscounts}
            describedBy={fe.checkIn || fe.checkOut ? errId("dates") : undefined}
          />
          <input type="hidden" name="checkIn" value={checkIn} />
          <input type="hidden" name="checkOut" value={checkOut} />
          <input type="hidden" name="submissionKey" value={submissionKey} />
          {quotedTotal !== undefined ? (
            <input type="hidden" name="quotedTotalCents" value={quotedTotal} />
          ) : null}
          {fe.checkIn || fe.checkOut ? (
            <p id={errId("dates")} className="text-sm text-rose-700">
              {fe.checkIn ?? fe.checkOut}
            </p>
          ) : null}
          <p className="text-xs text-ink/60">
            Enviar una solicitud no reserva las fechas: quedan reservadas cuando confirmamos tu
            depósito.
          </p>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="tracking-label text-xs text-ink/60 mb-4">2 · Datos del titular</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tipo de documento" htmlFor={`${uid}-docType`} error={fe.docType} errorId={errId("docType")}>
              <select
                name="docType"
                value={docType}
                onChange={(e) => handleDocTypeChange(e.target.value as DocType)}
                className={selectCls}
                {...fieldProps("docType")}
              >
                <option value="DNI">DNI</option>
                <option value="CE">Carné de extranjería</option>
                <option value="PASSPORT">Pasaporte</option>
              </select>
            </Field>
            <Field label="Número de documento" htmlFor={`${uid}-docNumber`} error={fe.docNumber} errorId={errId("docNumber")}>
              <input
                name="docNumber"
                className={inputCls}
                value={docNumber}
                onChange={(e) => setDocNumber(docCfg.sanitize(e.target.value))}
                inputMode={docCfg.inputMode}
                maxLength={docCfg.maxLength}
                pattern={docCfg.pattern}
                placeholder={docCfg.placeholder}
                title={docCfg.title}
                autoComplete="off"
                spellCheck={false}
                required
                {...fieldProps("docNumber")}
              />
            </Field>
            <Field label="Apellidos" htmlFor={`${uid}-lastName`} error={fe.lastName} errorId={errId("lastName")}>
              <input
                name="lastName"
                className={inputCls}
                value={lastName}
                onChange={(e) => setLastName(e.target.value.slice(0, NAME_MAX))}
                maxLength={NAME_MAX}
                minLength={2}
                pattern={NAME_PATTERN}
                title="Solo letras, espacios, apóstrofes o guiones"
                autoComplete="family-name"
                required
                {...fieldProps("lastName")}
              />
            </Field>
            <Field label="Nombres" htmlFor={`${uid}-firstName`} error={fe.firstName} errorId={errId("firstName")}>
              <input
                name="firstName"
                className={inputCls}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value.slice(0, NAME_MAX))}
                maxLength={NAME_MAX}
                minLength={2}
                pattern={NAME_PATTERN}
                title="Solo letras, espacios, apóstrofes o guiones"
                autoComplete="given-name"
                required
                {...fieldProps("firstName")}
              />
            </Field>
            <Field label="Correo" htmlFor={`${uid}-email`} error={fe.email} errorId={errId("email")}>
              <input
                name="email"
                type="email"
                className={inputCls}
                value={email}
                onChange={(e) => setEmail(e.target.value.slice(0, EMAIL_MAX))}
                maxLength={EMAIL_MAX}
                autoComplete="email"
                spellCheck={false}
                required
                {...fieldProps("email")}
              />
            </Field>
            <Field label="Celular" error={fe.phone} errorId={errId("phone")}>
              <PhoneInput
                inputClassName={inputCls}
                error={Boolean(fe.phone)}
                inputId={`${uid}-phone`}
                describedBy={fe.phone ? errId("phone") : undefined}
              />
            </Field>
            <Field
              label={`Huéspedes (máx. ${base.maxGuests})`}
              htmlFor={`${uid}-guests`}
              error={fe.guests}
              errorId={errId("guests")}
            >
              <input
                name="guests"
                type="number"
                min={1}
                max={base.maxGuests}
                step={1}
                value={guests}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (Number.isNaN(next)) return setGuests(1);
                  setGuests(Math.min(base.maxGuests, Math.max(1, Math.floor(next))));
                }}
                className={inputCls}
                required
                {...fieldProps("guests")}
              />
            </Field>
          </div>
        </fieldset>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <label htmlFor={`${uid}-message`} className="tracking-label text-xs text-ink/60">
              3 · Mensaje (opcional)
            </label>
            <p className="text-[11px] text-ink/50 tabular-nums" aria-hidden>
              {message.length}/{MESSAGE_MAX}
            </p>
          </div>
          <textarea
            name="message"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
            maxLength={MESSAGE_MAX}
            className={cn(inputCls, "h-auto py-2")}
            placeholder="Cuéntanos si celebran algo, necesitan chef, transporte, etc."
            {...fieldProps("message")}
          />
          {fe.message ? (
            <p id={errId("message")} className="text-sm text-rose-700">
              {fe.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="consent"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-5 w-5"
              {...fieldProps("consent")}
            />
            <span className="text-ink/75">
              Acepto las <a href="/politicas" className="underline">políticas de la casa</a> y
              el tratamiento de mis datos personales según la{" "}
              <a href="/politicas#privacidad" className="underline">política de privacidad</a>.
            </span>
          </label>
          {fe.consent ? (
            <p id={errId("consent")} className="text-sm text-rose-700">
              {fe.consent}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={disabled}
          className="w-full md:w-auto min-h-11 rounded-full bg-ink text-bg tracking-label text-xs px-8 py-4 hover:bg-deep-ocean transition disabled:opacity-40"
        >
          {pending
            ? "Enviando solicitud…"
            : revised !== undefined
              ? `Aceptar nuevo total y enviar`
              : "Solicitar reserva"}
        </button>
      </div>

      <div className="lg:col-span-5">
        <div className="sticky top-24">
          <StaySummary stay={stay} />
        </div>
      </div>
    </form>
  );
}

const inputCls =
  "w-full h-11 rounded-md border border-line bg-white/70 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal aria-[invalid=true]:border-rose-500/60";
const selectCls = inputCls + " appearance-none";

function Field({
  label,
  htmlFor,
  error,
  errorId,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  errorId: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="block tracking-label text-[11px] text-ink/70">
          {label}
        </label>
      ) : (
        <span className="block tracking-label text-[11px] text-ink/70">{label}</span>
      )}
      {children}
      {error ? (
        <span id={errorId} className="block text-xs text-rose-700">
          {error}
        </span>
      ) : null}
    </div>
  );
}
