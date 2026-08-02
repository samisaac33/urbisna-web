/**
 * Origen público del sitio (sin barra final), para URLs canónicas y SEO.
 * En producción debe ser el host definitivo (p. ej. https://urbisna.com), no una URL que acabe redirigiendo.
 */
export function getSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
}

/** Contacto público: footer, páginas legales, WhatsApp flotante y valores por defecto en propiedades/admin. */
export const SITE_PHONE_E164 = "+593989881619";
/** Solo dígitos (wa.me, fallback `contact_phone`). */
export const SITE_PHONE_DIGITS = "593989881619";
export const SITE_PHONE_DISPLAY = "+593 98 988 1619";
export const SITE_EMAIL = "urbisna@gmail.com";

/** Perfil de Google Business / Maps (NAP debe coincidir con GBP). */
export const SITE_GOOGLE_MAPS_URL =
  "https://maps.app.goo.gl/SKyYBKSZnS5sYKzt8";
export const SITE_GOOGLE_BUSINESS_URL =
  "https://share.google/trLNzEhyXMncsTVQs";

/** Calle del local según GBP (vacío si el perfil solo publica ciudad + pin). */
export const SITE_STREET_ADDRESS = "";

export const SITE_CITY = "Portoviejo";
export const SITE_REGION = "Manabí";
export const SITE_POSTAL_CODE = "130101";
export const SITE_LATITUDE = -1.0434535;
export const SITE_LONGITUDE = -80.464935;

/** Texto visible de ubicación (footer, contacto, legales). */
export const SITE_LOCATION = `${SITE_CITY}, ${SITE_REGION} - Ecuador`;

/** Horario de atención alineado con GBP (L–V y sábado). */
export const SITE_OPENING_HOURS = [
  {
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const,
    opens: "09:00",
    closes: "18:00",
  },
  {
    days: ["Saturday"] as const,
    opens: "09:00",
    closes: "13:00",
  },
] as const;

export const SITE_OPENING_HOURS_DISPLAY =
  "Lunes a viernes 09:00–18:00 · Sábados 09:00–13:00";

/** Redes sociales y perfiles externos. */
export const SITE_FACEBOOK_URL = "https://www.facebook.com/Urbisna";
export const SITE_INSTAGRAM_URL = "https://www.instagram.com/urbisna.ec/";

export const SITE_SAME_AS = [
  SITE_FACEBOOK_URL,
  SITE_INSTAGRAM_URL,
  SITE_GOOGLE_MAPS_URL,
  SITE_GOOGLE_BUSINESS_URL,
] as const;

/** Descripción del negocio para schema.org y GBP. */
export const SITE_ORGANIZATION_DESCRIPTION =
  "Urbisna es una inmobiliaria en la provincia de Manabí, Ecuador, especializada en conectar compradores y vendedores en la costa e interior manabita. Ofrecemos compra, venta y alquiler de casas, departamentos, terrenos y locales comerciales en Portoviejo, Manta, Montecristi, Bahía de Caráquez, Crucita, Jipijapa, Chone y más cantones de la región.";
