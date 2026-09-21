import "server-only";
import { Resend } from "resend";

import { siteConfig } from "@/config/site";
import { formatEs } from "./dates";
import { formatUSD } from "./money";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
};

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

let cachedClient: Resend | null = null;

function getClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  if (!cachedClient) cachedClient = new Resend(apiKey);
  return cachedClient;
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

type Row = [label: string, value: string];

function layout(title: string, intro: string[], rows: Row[], outro: string[] = []) {
  const text = [
    title,
    "",
    ...intro,
    ...(intro.length ? [""] : []),
    ...rows.map(([l, v]) => `${l}: ${v}`),
    ...(outro.length ? ["", ...outro] : []),
  ].join("\n");
  const p = (s: string) => `<p style="margin:0 0 12px;">${escapeHtml(s)}</p>`;
  const html = `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;">
  <h2 style="margin:0 0 12px;">${escapeHtml(title)}</h2>
  ${intro.map(p).join("\n  ")}
  <table style="border-collapse:collapse;font-size:14px;margin:0 0 12px;">
    ${rows
      .map(
        ([l, v]) =>
          `<tr><td style="padding:4px 12px 4px 0;color:#555;">${escapeHtml(l)}</td><td style="padding:4px 0;white-space:pre-wrap;">${escapeHtml(v)}</td></tr>`,
      )
      .join("\n    ")}
  </table>
  ${outro.map(p).join("\n  ")}
</body></html>`;
  return { text, html };
}

function stayRows(r: ReservationEmailData): Row[] {
  return [
    ["Referencia", r.reference ?? "—"],
    ["Llegada", formatEs(r.checkIn)],
    ["Salida", formatEs(r.checkOut)],
    ["Noches", String(r.nights)],
    ["Huéspedes", String(r.guests)],
    ["Total", formatUSD(r.totalCents)],
  ];
}

/** Staff alert. Contains no identity document number; details are in admin. */
export function staffNewRequestEmail(r: ReservationEmailData, to: string): EmailMessage {
  const adminUrl = `${siteConfig.url}/admin/reservas/${r.id}`;
  const rows: Row[] = [
    ["Nombre", `${r.firstName} ${r.lastName}`],
    ["Email", r.email],
    ["Teléfono", r.phone],
    ...stayRows(r),
  ];
  if (r.message) rows.push(["Mensaje", r.message]);
  return {
    to,
    replyTo: r.email,
    subject: `Nueva solicitud ${r.reference ?? ""}: ${r.firstName} ${r.lastName} (${r.checkIn} → ${r.checkOut})`,
    ...layout("Nueva solicitud de reserva", [], rows, [`Ver en el panel: ${adminUrl}`]),
  };
}

export function guestRequestReceivedEmail(r: ReservationEmailData): EmailMessage {
  return {
    to: r.email,
    subject: `Recibimos tu solicitud ${r.reference ?? ""} — ${siteConfig.name}`,
    ...layout(
      `Hola ${r.firstName}, recibimos tu solicitud`,
      [
        "Gracias por elegir CASA NAO. Revisaremos la disponibilidad y te escribiremos con las instrucciones para el depósito.",
        "Importante: esta solicitud todavía no reserva las fechas. Quedan reservadas cuando confirmemos tu depósito.",
      ],
      stayRows(r),
      ["Si tienes preguntas, responde a este correo."],
    ),
  };
}

export function guestReservationConfirmedEmail(r: ReservationEmailData): EmailMessage {
  return {
    to: r.email,
    subject: `Reserva confirmada ${r.reference ?? ""} — ${siteConfig.name}`,
    ...layout(
      `¡Tu reserva está confirmada, ${r.firstName}!`,
      ["Recibimos tu depósito y las fechas quedaron reservadas para ti."],
      stayRows(r),
      ["Te esperamos en CASA NAO. Si tienes preguntas, responde a este correo."],
    ),
  };
}

/**
 * Sends through Resend. `idempotencyKey` must be stable per outbox event so a
 * retry within Resend's 24h window cannot deliver twice.
 */
export async function sendEmail(
  message: EmailMessage,
  idempotencyKey: string,
): Promise<{ providerId: string | null }> {
  const client = getClient();
  const from = process.env.RESEND_FROM?.trim();
  if (!client || !from) throw new EmailNotConfiguredError();

  const result = await client.emails.send(
    {
      from,
      to: message.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
    },
    { idempotencyKey },
  );
  if (result.error) throw new Error(`Resend error: ${result.error.message}`);
  return { providerId: result.data?.id ?? null };
}
