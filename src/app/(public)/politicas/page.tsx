import type { Metadata } from "next";
import { formatPhone } from "@/lib/phone";
import { formatTime12h, getPublicSettings } from "@/features/settings/public-settings";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Políticas",
  description: "Reglas de la casa, reserva y depósito, y privacidad — CASA NAO.",
  alternates: { canonical: "/politicas" },
};

export default async function PoliticasPage() {
  const settings = await getPublicSettings();

  return (
    <div className="pt-24 pb-24">
      <div className="mx-auto max-w-4xl px-6">
        <header className="mb-10">
          <p className="tracking-label text-xs text-ink/60 mb-3">Políticas</p>
          <h1 className="text-4xl md:text-5xl font-display">Políticas de la casa</h1>
          <nav aria-label="Secciones" className="mt-6 flex flex-wrap gap-4 text-sm">
            <a href="#reglas" className="underline underline-offset-4">Reglas</a>
            <a href="#reserva" className="underline underline-offset-4">Reserva y depósito</a>
            <a href="#privacidad" className="underline underline-offset-4">Privacidad</a>
          </nav>
        </header>

        <section id="reglas" className="scroll-mt-24 space-y-3">
          <h2 className="text-2xl font-display">Reglas</h2>
          <ul className="divide-y divide-line">
            <li className="py-3 text-ink/80">Check-in: {formatTime12h(settings.checkin_time)}</li>
            <li className="py-3 text-ink/80">Check-out: {formatTime12h(settings.checkout_time)}</li>
            <li className="py-3 text-ink/80">Prohibido fumar dentro de la casa</li>
            <li className="py-3 text-ink/80">Prohibida la música alta después de medianoche</li>
          </ul>
        </section>

        <section id="reserva" className="scroll-mt-24 mt-16 space-y-4">
          <h2 className="text-2xl font-display">Reserva y depósito</h2>
          <ol className="list-decimal pl-5 space-y-2 text-ink/80 leading-relaxed">
            <li>
              Envías una solicitud desde la web. Recibes un correo con tu número de referencia. La
              solicitud todavía no reserva las fechas.
            </li>
            <li>
              Revisamos la disponibilidad y te enviamos las instrucciones del depósito por
              transferencia bancaria, Yape o Plin. No hay pagos en línea en esta web.
            </li>
            <li>
              Cuando verificamos tu depósito confirmamos la reserva: las fechas quedan bloqueadas
              para ti y te enviamos la confirmación por correo.
            </li>
          </ol>
          <p className="text-ink/80 leading-relaxed">
            Mientras una solicitud está pendiente, otras personas pueden solicitar las mismas
            fechas; se reservan para quien completa primero el depósito.
          </p>
        </section>

        <section id="privacidad" className="scroll-mt-24 mt-16 space-y-4">
          <h2 className="text-2xl font-display">Privacidad</h2>
          <p className="text-ink/80 leading-relaxed">
            Tus datos personales (incluyendo DNI / CE / pasaporte, teléfono y correo) se
            recopilan únicamente con el fin de gestionar tu reserva, cumpliendo con la Ley de
            Protección de Datos Personales N° 29733 del Perú. Para operar la web usamos
            proveedores que procesan estos datos por encargo nuestro: alojamiento web y base de
            datos, y un servicio de envío de correos para las notificaciones de tu solicitud. No
            vendemos ni compartimos tu información con otros terceros salvo por obligación legal.
          </p>
          <p className="text-ink/80 leading-relaxed">
            Para consultas o para solicitar la eliminación de tus datos, escríbenos a{" "}
            <a href={`mailto:${settings.contact_email}`} className="underline">
              {settings.contact_email}
            </a>{" "}
            o por WhatsApp {formatPhone(settings.whatsapp)}.
          </p>
        </section>
      </div>
    </div>
  );
}
