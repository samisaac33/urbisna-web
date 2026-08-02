import { buildManabiAreaServed } from "@/lib/schema/area-served";
import {
  buildGeoCoordinates,
  buildOpeningHoursSpecification,
  buildPostalAddress,
} from "@/lib/geo";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_GOOGLE_MAPS_URL,
  SITE_LOCATION,
  SITE_ORGANIZATION_DESCRIPTION,
  SITE_PHONE_E164,
  SITE_SAME_AS,
} from "@/lib/site";
import type { RealEstateAgent, WithContext } from "schema-dts";

export function buildOrganizationSchema(): WithContext<RealEstateAgent> {
  const origin = getSiteOrigin();

  return {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    "@id": `${origin}/#organization`,
    name: "Urbisna",
    alternateName: "Urbisna Inmobiliaria",
    url: origin,
    logo: `${origin}/logo.png`,
    image: `${origin}/logo.png`,
    description: SITE_ORGANIZATION_DESCRIPTION,
    telephone: SITE_PHONE_E164,
    email: SITE_EMAIL,
    address: buildPostalAddress(),
    geo: buildGeoCoordinates(),
    hasMap: SITE_GOOGLE_MAPS_URL,
    openingHoursSpecification: buildOpeningHoursSpecification(),
    areaServed: buildManabiAreaServed(),
    knowsLanguage: ["es"],
    sameAs: [...SITE_SAME_AS],
    contactPoint: {
      "@type": "ContactPoint",
      telephone: SITE_PHONE_E164,
      contactType: "atención al cliente",
      email: SITE_EMAIL,
      areaServed: "EC",
      availableLanguage: ["es"],
    },
    slogan: `Propiedades en ${SITE_LOCATION}`,
  };
}
