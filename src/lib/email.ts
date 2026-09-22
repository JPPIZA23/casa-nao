import "server-only";

import { siteConfig } from "@/config/site";
import { formatEs, formatTime12h } from "./dates";
import { formatUSD } from "./money";
import { formatPhone, telHref } from "./phone";
import { EMAIL_LOGO_ATTACHMENT, EMAIL_LOGO_CID } from "./email-logo";

export type EmailAttachment = {
  filename: string;
  content: string;
  content_type?: string;
  /** Referenced from HTML as `cid:<content_id>` (inline image). */
  content_id?: string;
};

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

/** Persist this complete request before contacting the provider. */
export type PreparedEmail = EmailMessage & { from: string };

export type ReservationEmailData = {
  id: string;
  reference: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message: string | null;
  totalCents: number;
};

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email not configured (RESEND_API_KEY / RESEND_FROM / RESERVATION_NOTIFICATION_EMAIL)");
    this.name = "EmailNotConfiguredError";
  }
}

export function assertEmailConfigured() {
  if (!process.env.RESEND_API_KEY?.trim()) throw new EmailNotConfiguredError();
}

export function prepareEmail(message: EmailMessage): PreparedEmail {
  const from = process.env.RESEND_FROM?.trim();
  if (!from) throw new EmailNotConfiguredError();
  return { ...message, from };
}

export function staffRecipient(): string | null {
  return process.env.RESERVATION_NOTIFICATION_EMAIL?.trim() || null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Public contact and stay details shown in guest emails. */
export type EmailContext = {
  whatsapp: string;
  contactEmail: string;
  attentionHours: string;
  checkinTime: string;
  checkoutTime: string;
  addressLine: string;
};

export const DEFAULT_EMAIL_CONTEXT: EmailContext = {
  whatsapp: "+51916021799",
  contactEmail: "casanaoperu@gmail.com",
  attentionHours: "7am - 11pm",
  checkinTime: "14:00",
  checkoutTime: "11:00",
  addressLine: "Carretera Panamericana Km 1145, Condominio NORD, El Ñuro, Piura",
};

const MAPS_URL = "https://www.google.com/maps/place/NORD+CONDOMINIO/@-4.199064,-81.1596561,16z";

const C = {
  page: "#efe9df",
  card: "#faf7f2",
  ink: "#111111",
  muted: "#6b6459",
  line: "#d7cfc0",
  sand: "#ebe1d2",
  ocean: "#0f2a36",
  teal: "#2a7a73",
  amber: "#8a5a12",
  amberBg: "#f6ead3",
};

const FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

type Row = { label: string; value: string; detail?: string; href?: string; strong?: boolean };
type Tone = "pending" | "success" | "info";

type Section =
  | { kind: "paragraph"; text: string }
  | { kind: "rows"; title: string; rows: Row[] }
  | { kind: "steps"; title: string; steps: string[] }
  | { kind: "note"; title: string; text: string }
  | { kind: "button"; label: string; href: string };

type Layout = {
  preheader: string;
  badge: { text: string; tone: Tone };
  title: string;
  sections: Section[];
  footer: string[];
};

const TONES: Record<Tone, { fg: string; bg: string }> = {
  pending: { fg: C.amber, bg: C.amberBg },
  success: { fg: C.teal, bg: "#dcefeb" },
  info: { fg: C.ocean, bg: C.sand },
};

function waLink(phone: string, text?: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

function renderHtml(l: Layout): string {
  const e = escapeHtml;
  const logo = `cid:${EMAIL_LOGO_CID}`;
  const tone = TONES[l.badge.tone];
  const value = (r: Row) =>
    (r.href
      ? `<a href="${e(r.href)}" style="color:${C.ink};text-decoration:underline;">${e(r.value)}</a>`
      : e(r.value)) +
    (r.detail ? `<br><span style="font-size:12px;color:${C.muted};">${e(r.detail)}</span>` : "");

  const section = (s: Section): string => {
    switch (s.kind) {
      case "paragraph":
        return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${C.ink};">${e(s.text)}</p>`;
      case "rows":
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border:1px solid ${C.line};border-radius:12px;background:#ffffff;">
  <tr><td style="padding:16px 20px 4px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${e(s.title)}</td></tr>
  <tr><td style="padding:4px 20px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${s.rows
        .map(
          (r, i) => `<tr>
        <td style="padding:10px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:14px;color:${C.muted};vertical-align:top;">${e(r.label)}</td>
        <td align="right" style="padding:10px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:${r.strong ? "18px" : "14px"};${r.strong ? `font-family:${SERIF};` : ""}color:${C.ink};font-weight:${r.strong ? "bold" : "normal"};white-space:pre-wrap;">${value(r)}</td>
      </tr>`,
        )
        .join("")}
    </table>
  </td></tr>
</table>`;
      case "steps":
        return `<p style="margin:8px 0 10px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${e(s.title)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
  ${s.steps
    .map(
      (step, i) => `<tr>
    <td width="32" style="vertical-align:top;padding:0 0 12px;"><div style="width:24px;height:24px;border-radius:12px;background:${C.ocean};color:#ffffff;font-size:12px;line-height:24px;text-align:center;">${i + 1}</div></td>
    <td style="vertical-align:top;padding:2px 0 12px;font-size:14px;line-height:1.55;color:${C.ink};">${e(step)}</td>
  </tr>`,
    )
    .join("")}
</table>`;
      case "note":
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.sand};border-radius:12px;">
  <tr><td style="padding:16px 20px;">
    <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${e(s.title)}</p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:${C.ink};white-space:pre-wrap;">${e(s.text)}</p>
  </td></tr>
</table>`;
      case "button":
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 28px;"><tr>
  <td style="border-radius:999px;background:${C.ink};"><a href="${e(s.href)}" style="display:inline-block;padding:14px 28px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#ffffff;text-decoration:none;">${e(s.label)}</a></td>
</tr></table>`;
    }
  };

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(l.title)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};">
<tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${C.card};border-radius:16px;overflow:hidden;">
    <tr><td align="center" style="padding:36px 32px 20px;border-bottom:1px solid ${C.line};">
      <img src="${logo}" width="64" height="64" alt="CASA NAO" style="display:block;border:0;width:64px;height:64px;">
      <p style="margin:12px 0 0;font-size:12px;letter-spacing:6px;color:${C.ink};">CASA NAO</p>
      <p style="margin:4px 0 0;font-size:10px;letter-spacing:3px;color:${C.muted};">EL ÑURO · PIURA</p>
    </td></tr>
    <tr><td style="padding:32px 32px 8px;">
      <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${tone.bg};color:${tone.fg};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;">${e(l.badge.text)}</span>
      <h1 style="margin:16px 0 20px;font-family:${SERIF};font-size:26px;line-height:1.25;font-weight:normal;color:${C.ink};">${e(l.title)}</h1>
      ${l.sections.map(section).join("\n      ")}
    </td></tr>
    <tr><td style="padding:20px 32px 32px;border-top:1px solid ${C.line};">
      ${l.footer
        .map((f) => `<p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:${C.muted};">${e(f)}</p>`)
        .join("\n      ")}
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}

function renderText(l: Layout): string {
  const out: string[] = ["CASA NAO", "", `[${l.badge.text}]`, l.title, ""];
  for (const s of l.sections) {
    if (s.kind === "paragraph") out.push(s.text, "");
    if (s.kind === "rows") out.push(s.title.toUpperCase(), ...s.rows.map((r) => `${r.label}: ${r.value}${r.detail ? ` (${r.detail})` : ""}`), "");
    if (s.kind === "steps") out.push(s.title.toUpperCase(), ...s.steps.map((t, i) => `${i + 1}. ${t}`), "");
    if (s.kind === "note") out.push(s.title.toUpperCase(), s.text, "");
    if (s.kind === "button") out.push(`${s.label}: ${s.href}`, "");
  }
  out.push("—", ...l.footer);
  return out.join("\n");
}

function render(l: Layout) {
  return { html: renderHtml(l), text: renderText(l), attachments: [{ ...EMAIL_LOGO_ATTACHMENT }] };
}

function stayRows(r: ReservationEmailData, ctx: EmailContext, totalLabel: string): Row[] {
  return [
    { label: "Referencia", value: r.reference ?? "—" },
    {
      label: "Llegada",
      value: formatEs(r.checkIn, "EEEE d 'de' MMMM 'de' yyyy"),
      detail: `check-in desde las ${formatTime12h(ctx.checkinTime)}`,
    },
    {
      label: "Salida",
      value: formatEs(r.checkOut, "EEEE d 'de' MMMM 'de' yyyy"),
      detail: `check-out hasta las ${formatTime12h(ctx.checkoutTime)}`,
    },
    { label: "Noches", value: String(r.nights) },
    { label: "Huéspedes", value: String(r.guests) },
    { label: totalLabel, value: formatUSD(r.totalCents), strong: true },
  ];
}

function guestFooter(ctx: EmailContext): string[] {
  return [
    `WhatsApp ${formatPhone(ctx.whatsapp)} · ${ctx.contactEmail} · Atención ${ctx.attentionHours}`,
    ctx.addressLine,
    "Recibes este correo por tu solicitud de reserva en casanao.pe. Puedes responder directamente a este mensaje.",
  ];
}

/** Staff alert. Contains no identity document number; details are in admin. */
export function staffNewRequestEmail(
  r: ReservationEmailData,
  to: string,
  ctx: EmailContext = DEFAULT_EMAIL_CONTEXT,
): EmailMessage {
  const adminUrl = `${siteConfig.url}/admin/reservas/${r.id}`;
  const sections: Section[] = [
    {
      kind: "paragraph",
      text: `${r.firstName} ${r.lastName} solicitó ${r.nights} ${r.nights === 1 ? "noche" : "noches"} para ${r.guests} ${r.guests === 1 ? "huésped" : "huéspedes"}. Las fechas no se bloquean hasta que confirmes la reserva en el panel.`,
    },
    { kind: "button", label: "Abrir en el panel", href: adminUrl },
    { kind: "rows", title: "Estadía", rows: stayRows(r, ctx, "Total cotizado") },
    {
      kind: "rows",
      title: "Huésped",
      rows: [
        { label: "Nombre", value: `${r.firstName} ${r.lastName}` },
        { label: "Correo", value: r.email, href: `mailto:${r.email}` },
        { label: "Celular", value: formatPhone(r.phone), href: telHref(r.phone) },
        { label: "WhatsApp", value: "Abrir chat", href: waLink(r.phone) },
      ],
    },
  ];
  if (r.message) sections.push({ kind: "note", title: "Mensaje del huésped", text: r.message });
  return {
    to,
    replyTo: r.email,
    subject: `Nueva solicitud ${r.reference ?? ""} · ${r.firstName} ${r.lastName} · ${formatEs(r.checkIn, "d MMM")} → ${formatEs(r.checkOut, "d MMM")}`,
    ...render({
      preheader: `${r.guests} huéspedes · ${r.nights} noches · ${formatUSD(r.totalCents)}`,
      badge: { text: "Nueva solicitud", tone: "info" },
      title: "Nueva solicitud de reserva",
      sections,
      footer: ["Aviso interno de casanao.pe. Responder a este correo le escribe al huésped."],
    }),
  };
}

export function guestRequestReceivedEmail(
  r: ReservationEmailData,
  ctx: EmailContext = DEFAULT_EMAIL_CONTEXT,
): EmailMessage {
  return {
    to: r.email,
    replyTo: ctx.contactEmail,
    subject: `Recibimos tu solicitud ${r.reference ?? ""} · CASA NAO`,
    ...render({
      preheader: "Revisaremos la disponibilidad y te escribiremos con los siguientes pasos.",
      badge: { text: "Solicitud recibida", tone: "pending" },
      title: `Hola ${r.firstName}, gracias por elegir CASA NAO`,
      sections: [
        {
          kind: "paragraph",
          text: "Recibimos tu solicitud de reserva. Estos son los datos que nos enviaste:",
        },
        { kind: "rows", title: "Tu solicitud", rows: stayRows(r, ctx, "Total estimado") },
        {
          kind: "note",
          title: "Importante",
          text: "Tu solicitud todavía no reserva las fechas. Quedan reservadas para ti cuando confirmemos tu depósito.",
        },
        {
          kind: "steps",
          title: "Próximos pasos",
          steps: [
            `Revisamos la disponibilidad y te respondemos en menos de 12 horas (horario de atención ${ctx.attentionHours}).`,
            "Te enviamos las instrucciones para el depósito por transferencia bancaria, Yape o Plin.",
            "Al verificar tu depósito confirmamos la reserva y te enviamos un correo de confirmación.",
          ],
        },
        {
          kind: "button",
          label: "Escríbenos por WhatsApp",
          href: waLink(ctx.whatsapp, `Hola, tengo una consulta sobre mi solicitud ${r.reference ?? ""}.`),
        },
      ],
      footer: guestFooter(ctx),
    }),
  };
}

export function guestReservationConfirmedEmail(
  r: ReservationEmailData,
  ctx: EmailContext = DEFAULT_EMAIL_CONTEXT,
): EmailMessage {
  return {
    to: r.email,
    replyTo: ctx.contactEmail,
    subject: `Reserva confirmada ${r.reference ?? ""} · CASA NAO`,
    ...render({
      preheader: `Te esperamos el ${formatEs(r.checkIn, "d 'de' MMMM")} desde las ${formatTime12h(ctx.checkinTime)}.`,
      badge: { text: "Reserva confirmada", tone: "success" },
      title: `¡Tu reserva está confirmada, ${r.firstName}!`,
      sections: [
        {
          kind: "paragraph",
          text: "Recibimos tu depósito y las fechas quedaron reservadas para ti. Este es el resumen de tu estadía:",
        },
        { kind: "rows", title: "Tu reserva", rows: stayRows(r, ctx, "Total") },
        {
          kind: "steps",
          title: "Antes de llegar",
          steps: [
            `Check-in desde las ${formatTime12h(ctx.checkinTime)} y check-out hasta las ${formatTime12h(ctx.checkoutTime)}.`,
            `Dirección: ${ctx.addressLine}. A 1 hora del aeropuerto de Talara.`,
            "Si necesitas chef, transporte o tienes alguna celebración, avísanos con anticipación.",
          ],
        },
        { kind: "button", label: "Ver ubicación en Google Maps", href: MAPS_URL },
      ],
      footer: guestFooter(ctx),
    }),
  };
}

/**
 * Sends through Resend. `idempotencyKey` must be stable per outbox event so a
 * retry within Resend's 24h window cannot deliver twice.
 */
export async function sendEmail(
  message: PreparedEmail,
  idempotencyKey: string,
): Promise<{ providerId: string | null }> {
  assertEmailConfigured();
  const { replyTo, ...payload } = message;
  // A bounded request prevents a provider outage from holding reservation
  // locks indefinitely. An aborted request is still an uncertain delivery.
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ ...payload, ...(replyTo ? { reply_to: replyTo } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`);
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("id" in result) || typeof result.id !== "string") {
    throw new Error("Resend returned no delivery identifier");
  }
  return { providerId: result.id };
}
