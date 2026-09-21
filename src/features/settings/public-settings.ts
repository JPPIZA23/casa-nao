import "server-only";

import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { settings } from "@/db/schema";

export type PublicSettings = {
  whatsapp: string;
  contact_email: string;
  attention_hours: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  checkin_time: string;
  checkout_time: string;
  address_line: string;
  latitude: string | null;
  longitude: string | null;
};

const FALLBACK: PublicSettings = {
  whatsapp: "+51916021799",
  contact_email: "casanaoperu@gmail.com",
  attention_hours: "7am - 11pm",
  instagram: "casanao.peru",
  facebook: "profile.php?id=61585307518613",
  tiktok: "naohouse",
  checkin_time: "14:00",
  checkout_time: "11:00",
  address_line:
    "Carretera Panamericana Km 1145, Condominio NORD, El Ñuro, Piura",
  latitude: null,
  longitude: null,
};

/** Explicit public projection of `settings`; private columns are never selected. */
export const getPublicSettings = unstable_cache(
  async (): Promise<PublicSettings> => {
    try {
      const [row] = await db
        .select({
          whatsapp: settings.whatsapp,
          contact_email: settings.contactEmail,
          attention_hours: settings.attentionHours,
          instagram: settings.instagram,
          facebook: settings.facebook,
          tiktok: settings.tiktok,
          checkin_time: settings.checkinTime,
          checkout_time: settings.checkoutTime,
          address_line: settings.addressLine,
          latitude: settings.latitude,
          longitude: settings.longitude,
        })
        .from(settings)
        .limit(1);
      return row ?? FALLBACK;
    } catch (err) {
      console.error("[settings] falling back to defaults:", err);
      return FALLBACK;
    }
  },
  ["public_settings"],
  { revalidate: 120, tags: ["settings"] },
);

/** "14:00" → "2:00 pm" for guest-facing copy. */
export function formatTime12h(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}
