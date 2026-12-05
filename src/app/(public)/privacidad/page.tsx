import type { Metadata } from "next";
import { formatPhone } from "@/lib/phone";
import { getPublicSettings } from "@/features/settings/public-settings";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Política de privacidad",
  description:
    "Cómo CASA NAO usa y protege tus datos en la web y en WhatsApp, incluido el asistente automático.",
  alternates: { canonical: "/privacidad" },
};

const UPDATED_AT = "5 de diciembre de 2026";

export default async function PrivacidadPage() {
  const settings = await getPublicSettings();
  const email = (
    <a href={`mailto:${settings.contact_email}`} className="underline">
      {settings.contact_email}
    </a>
  );
  const whatsapp = formatPhone(settings.whatsapp);

  return (
    <div className="pt-24 pb-24">
      <div className="mx-auto max-w-3xl px-6">
        <header className="mb-10">
          <p className="tracking-label text-xs text-ink/60 mb-3">Privacidad</p>
          <h1 className="text-4xl md:text-5xl font-display">Política de privacidad</h1>
          <p className="mt-6 text-ink/80 leading-relaxed">
            Cuidamos tus datos según la Ley de Protección de Datos Personales del Perú (Ley N°
            29733) y su reglamento. Esta política aplica a la web y a nuestro WhatsApp.
          </p>
        </header>

        <div className="space-y-10 text-ink/80 leading-relaxed">
          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Quién es responsable</h2>
            <p>
              CASA NAO, casa de playa en El Ñuro, Piura. Para cualquier consulta sobre tus
              datos, escríbenos a {email} o por WhatsApp al {whatsapp}.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Qué datos usamos</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                Al escribirnos por WhatsApp: tu número, tu nombre de perfil y tus mensajes. Las
                notas de voz se convierten en texto.
              </li>
              <li>
                Al consultar o reservar: nombre, correo, fechas, cantidad de huéspedes, motivo
                del viaje y si llevas mascotas.
              </li>
              <li>
                Al enviar la solicitud de reserva: tipo y número de documento de quien reserva,
                y nombre, apellido y edad de los huéspedes.
              </li>
              <li>Tu ubicación, solo si decides enviárnosla por WhatsApp.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Para qué los usamos</h2>
            <p>
              Para responderte, preparar tu cotización y gestionar tu reserva y tu estadía. No
              los usamos para enviarte publicidad sin tu permiso.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Qué datos son necesarios</h2>
            <p>
              Puedes hacer consultas sin darnos tu documento. Para reservar sí necesitamos los
              datos de la solicitud: sin ellos no podemos gestionar la reserva.
            </p>
          </section>

          <section id="whatsapp" className="scroll-mt-24 space-y-3">
            <h2 className="text-2xl font-display text-ink">WhatsApp y asistente automático</h2>
            <p>
              En nuestro WhatsApp puede responderte un asistente automático con inteligencia
              artificial o una persona de nuestro equipo. Antes de atenderte te pedimos aceptar
              esta política. Si no la aceptas, el asistente no procesa tus mensajes y te
              atiende una persona.
            </p>
            <p>
              Puedes pedir hablar con una persona cuando quieras. El asistente no confirma
              reservas ni aprueba pagos o descuentos: eso siempre lo hace una persona.
            </p>
            <p>
              WhatsApp guarda las conversaciones cifradas en sus servidores, dentro o fuera del
              Perú. El historial queda en tu teléfono hasta que lo borres.
            </p>
          </section>

          <section id="seguridad" className="scroll-mt-24 space-y-3">
            <h2 className="text-2xl font-display text-ink">Nuestro número oficial y tu seguridad</h2>
            <p>
              Nuestro único WhatsApp es el {whatsapp}. Si alguien te escribe desde otro número
              diciendo ser CASA NAO, no le envíes dinero ni datos y avísanos.
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                Nunca te pediremos claves, códigos de verificación de WhatsApp ni datos de tu
                tarjeta.
              </li>
              <li>
                El depósito se hace por transferencia bancaria, Yape o Plin a la cuenta que te
                indica una persona de nuestro equipo. El asistente automático nunca te pide
                pagos.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Quién nos ayuda</h2>
            <p>Estas empresas procesan datos por encargo nuestro para darnos su servicio:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Meta (WhatsApp): envía y recibe los mensajes.</li>
              <li>Anthropic: genera las respuestas del asistente.</li>
              <li>OpenAI: convierte las notas de voz en texto.</li>
              <li>Google: aloja el asistente y recibe el formulario de solicitud.</li>
              <li>Vercel: aloja esta web.</li>
              <li>Supabase: guarda las reservas.</li>
              <li>Resend: envía los correos de tu solicitud.</li>
            </ul>
            <p>No vendemos tus datos. Solo los entregamos a otros si la ley lo exige.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Datos fuera del Perú</h2>
            <p>
              Algunas de estas empresas guardan o procesan datos en otros países, como Estados
              Unidos.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Cuánto tiempo los guardamos</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Si no reservas: hasta 12 meses después de tu último mensaje.</li>
              <li>
                Si reservas: hasta 12 meses después de tu estadía, o más si la ley nos obliga.
              </li>
              <li>Las copias de seguridad se borran a los 90 días.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Otros huéspedes y menores</h2>
            <p>
              Si nos das datos de otras personas, debes contar con su permiso. Si son menores de
              edad, debes ser su madre, padre o tutor, o tener su autorización.
            </p>
          </section>

          <section id="derechos" className="scroll-mt-24 space-y-3">
            <h2 className="text-2xl font-display text-ink">Tus derechos</h2>
            <p>
              Puedes pedir ver, corregir o borrar tus datos, u oponerte a que los usemos.
              Escríbenos a {email} o por WhatsApp al {whatsapp}.
            </p>
            <p>
              Respondemos en hasta 8 días hábiles si pides información, 20 si pides ver tus
              datos y 10 si pides corregirlos, borrarlos u oponerte. Si no estás de acuerdo con
              la respuesta, puedes reclamar ante la Autoridad Nacional de Protección de Datos
              Personales.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-display text-ink">Cambios a esta política</h2>
            <p>
              Si la cambiamos, actualizamos esta página y su fecha. Si el cambio es importante,
              te pediremos aceptarla de nuevo por WhatsApp antes de seguir atendiéndote.
            </p>
          </section>

          <p className="text-sm text-ink/60">Última actualización: {UPDATED_AT}</p>
        </div>
      </div>
    </div>
  );
}
