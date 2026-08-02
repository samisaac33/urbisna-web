import { buildGeoCoordinates, buildPostalAddress } from "@/lib/geo";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_GOOGLE_MAPS_URL,
  SITE_OPENING_HOURS_DISPLAY,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_E164,
  SITE_CITY,
} from "@/lib/site";
import type { ContactPage, WithContext } from "schema-dts";

export function buildContactPageSchema(): WithContext<ContactPage> {
  const origin = getSiteOrigin();
  const url = `${origin}/contacto`;

  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${url}/#webpage`,
    url,
    name: "Contacto — Urbisna Inmobiliaria",
    description:
      "Contacta con Urbisna, inmobiliaria en Manabí. Teléfono, correo electrónico, dirección en Portoviejo y formulario para consultas sobre casas, terrenos y propiedades.",
    inLanguage: "es-EC",
    isPartOf: {
      "@id": `${origin}/#website`,
    },
    about: {
      "@id": `${origin}/#organization`,
    },
    mainEntity: {
      "@type": "RealEstateAgent",
      "@id": `${origin}/#organization`,
      name: "Urbisna",
      url: origin,
      telephone: SITE_PHONE_E164,
      email: SITE_EMAIL,
      address: buildPostalAddress(),
      geo: buildGeoCoordinates(),
      hasMap: SITE_GOOGLE_MAPS_URL,
      contactPoint: {
        "@type": "ContactPoint",
        telephone: SITE_PHONE_E164,
        email: SITE_EMAIL,
        contactType: "atención al cliente",
        areaServed: "EC",
        availableLanguage: ["es"],
      },
    },
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", "[data-contact-summary]"],
    },
  };
}

export function buildContactMetaDescription(): string {
  return `Contacta con Urbisna Inmobiliaria en ${SITE_CITY}, Manabí. Teléfono ${SITE_PHONE_DISPLAY}, email ${SITE_EMAIL}. Horario: ${SITE_OPENING_HOURS_DISPLAY}. Asesoría para compra, venta y alquiler de propiedades.`;
}
