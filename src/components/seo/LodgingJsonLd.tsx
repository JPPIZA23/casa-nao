import { siteConfig } from "@/config/site";
import { getPublicSettings } from "@/features/settings/public-settings";
import { getBasePricing, getUpcomingPricingRules } from "@/features/reservations/queries";
import { AMENITIES, NUMBER_OF_ROOMS } from "@/content/property";
import { formatUSDWhole } from "@/lib/money";
import { nightlyPrice } from "@/features/reservations/pricing";

export async function LodgingJsonLd() {
  const [settings, pricing] = await Promise.all([
    getPublicSettings(),
    Promise.all([getBasePricing(), getUpcomingPricingRules()]).catch((err) => {
      console.error("[json-ld] pricing unavailable", err);
      return null;
    }),
  ]);
  let priceRange: string | undefined;
  if (pricing) {
    const [base, rules] = pricing;
    const prices = base.tiers.flatMap((t) => [
      t.nightlyCents,
      ...rules.map((r) => nightlyPrice(r, t)),
    ]);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    priceRange =
      min === max ? formatUSDWhole(min) : `${formatUSDWhole(min)} – ${formatUSDWhole(max)}`;
  }

  const data = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: siteConfig.name,
    description:
      "CASA NAO se encuentra detrás del majestuoso Cerro del Encanto, un refugio frente al mar en El Ñuro, Piura.",
    url: siteConfig.url,
    image: `${siteConfig.url}/images/POOL_NIGHT_OG.jpg`,
    priceRange,
    currenciesAccepted: "USD, PEN",
    telephone: settings.whatsapp,
    email: settings.contact_email,
    checkinTime: settings.checkin_time,
    checkoutTime: settings.checkout_time,
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.address_line,
      addressLocality: "El Ñuro",
      addressRegion: "Piura",
      addressCountry: "PE",
    },
    geo:
      settings.latitude && settings.longitude
        ? {
            "@type": "GeoCoordinates",
            latitude: settings.latitude,
            longitude: settings.longitude,
          }
        : undefined,
    numberOfRooms: NUMBER_OF_ROOMS,
    maximumAttendeeCapacity: pricing?.[0].maxGuests,
    amenityFeature: AMENITIES.map((a) => ({
      "@type": "LocationFeatureSpecification",
      name: a,
    })),
    sameAs: [
      `https://instagram.com/${settings.instagram}`,
      `https://facebook.com/${settings.facebook}`,
      `https://tiktok.com/@${settings.tiktok}`,
    ],
  };

  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
