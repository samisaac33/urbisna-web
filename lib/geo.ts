import type { GeoCoordinates, OpeningHoursSpecification, PostalAddress } from "schema-dts";
import {
  SITE_CITY,
  SITE_GOOGLE_MAPS_URL,
  SITE_LATITUDE,
  SITE_LONGITUDE,
  SITE_OPENING_HOURS,
  SITE_POSTAL_CODE,
  SITE_REGION,
  SITE_STREET_ADDRESS,
} from "@/lib/site";

export function buildPostalAddress(): PostalAddress {
  const address: PostalAddress = {
    "@type": "PostalAddress",
    addressLocality: SITE_CITY,
    addressRegion: SITE_REGION,
    postalCode: SITE_POSTAL_CODE,
    addressCountry: "EC",
  };

  if (SITE_STREET_ADDRESS) {
    address.streetAddress = SITE_STREET_ADDRESS;
  }

  return address;
}

export function buildGeoCoordinates(): GeoCoordinates {
  return {
    "@type": "GeoCoordinates",
    latitude: SITE_LATITUDE,
    longitude: SITE_LONGITUDE,
  };
}

export function buildOpeningHoursSpecification(): OpeningHoursSpecification[] {
  return SITE_OPENING_HOURS.map((entry) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: [...entry.days],
    opens: entry.opens,
    closes: entry.closes,
  }));
}

/** URL de embed de Google Maps centrada en el pin del negocio (coordenadas GBP). */
export function buildGoogleMapsEmbedUrl(): string {
  return `https://maps.google.com/maps?q=${SITE_LATITUDE},${SITE_LONGITUDE}&hl=es&z=17&output=embed`;
}

/** Enlace para dejar reseña en Google (mismo destino que el perfil). */
export function buildGoogleReviewUrl(): string {
  return SITE_GOOGLE_MAPS_URL;
}
