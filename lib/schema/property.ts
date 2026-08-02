import { buildManabiAreaServed, resolveManabiCity } from "@/lib/schema/area-served";
import { getSiteOrigin } from "@/lib/site";
import type { Accommodation, Offer, RealEstateListing, WithContext } from "schema-dts";

export interface Property {
  id: number;
  title: string;
  price: number;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area_m2: number;
  image_url: string;
  gallery?: string[];
  description?: string;
  contact_phone?: string;
  type?: string;
  amenities?: string[];
}

function normalizeListingType(type?: string): string {
  if (!type) return "Propiedad inmobiliaria";
  const normalized = type.trim();
  const map: Record<string, string> = {
    venta: "Venta",
    alquiler: "Alquiler",
    casa: "Casa",
    departamento: "Departamento",
    terreno: "Terreno",
    "local comercial": "Local comercial",
  };
  return map[normalized.toLowerCase()] ?? normalized;
}

function buildOffer(property: Property): Offer {
  const listingType = property.type?.toLowerCase() ?? "";
  const isRent = listingType.includes("alquiler");

  return {
    "@type": "Offer",
    price: property.price,
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    businessFunction: {
      "@id": isRent
        ? "http://purl.org/goodrelations/v1#LeaseOut"
        : "http://purl.org/goodrelations/v1#Sell",
    },
    url: `${getSiteOrigin()}/propiedades/${property.id}`,
  };
}

function buildImages(property: Property): string[] {
  const images = new Set<string>();
  if (property.image_url) images.add(property.image_url);
  property.gallery?.forEach((url) => {
    if (url) images.add(url);
  });
  return [...images];
}

function buildAccommodation(property: Property): Accommodation {
  const city = resolveManabiCity(property.location);
  const listingType = normalizeListingType(property.type);
  const images = buildImages(property);

  const accommodation: Accommodation = {
    "@type": "Accommodation",
    name: property.title,
    accommodationCategory: listingType,
    address: {
      "@type": "PostalAddress",
      streetAddress: property.location,
      addressLocality: city ?? property.location,
      addressRegion: "Manabí",
      addressCountry: "EC",
    },
  };

  if (images.length > 0) {
    accommodation.image = images.length === 1 ? images[0] : images;
  }

  if (property.bedrooms > 0) {
    accommodation.numberOfRooms = property.bedrooms;
  }

  if (property.bathrooms > 0) {
    accommodation.numberOfBathroomsTotal = property.bathrooms;
  }

  if (property.area_m2 > 0) {
    accommodation.floorSize = {
      "@type": "QuantitativeValue",
      value: property.area_m2,
      unitCode: "MTK",
      unitText: "m²",
    };
  }

  if (property.amenities && property.amenities.length > 0) {
    accommodation.amenityFeature = property.amenities.map((amenity) => ({
      "@type": "LocationFeatureSpecification",
      name: amenity,
      value: true,
    }));
  }

  return accommodation;
}

export function buildPropertySchema(property: Property): WithContext<RealEstateListing> {
  const origin = getSiteOrigin();
  const url = `${origin}/propiedades/${property.id}`;
  const city = resolveManabiCity(property.location);
  const images = buildImages(property);
  const listingType = normalizeListingType(property.type);

  const description =
    property.description?.trim() ||
    `${listingType} en ${property.location}, provincia de Manabí. ${property.bedrooms > 0 ? `${property.bedrooms} habitaciones. ` : ""}${property.area_m2 > 0 ? `${property.area_m2} m². ` : ""}Consulta con Urbisna.`;

  const schema: WithContext<RealEstateListing> = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    "@id": url,
    name: property.title,
    description,
    url,
    inLanguage: "es-EC",
    offers: buildOffer(property),
    mainEntity: buildAccommodation(property),
    provider: {
      "@type": "RealEstateAgent",
      "@id": `${origin}/#organization`,
      name: "Urbisna",
      url: origin,
      areaServed: city
        ? {
            "@type": "City",
            name: city,
            containedInPlace: {
              "@type": "AdministrativeArea",
              name: "Manabí",
              containedInPlace: {
                "@type": "Country",
                name: "Ecuador",
              },
            },
          }
        : buildManabiAreaServed(),
    },
  };

  if (images.length > 0) {
    schema.image = images.length === 1 ? images[0] : images;
  }

  return schema;
}

/** Meta description densa en datos estructurados, optimizada para buscadores e IAs. */
export function buildPropertyMetaDescription(property: Property): string {
  const listingType = normalizeListingType(property.type);
  const city = resolveManabiCity(property.location);
  const parts: string[] = [];

  parts.push(
    `${property.title} — ${listingType} en ${property.location}, Manabí, Ecuador.`,
  );
  parts.push(`Precio: USD $${property.price.toLocaleString("es-EC")}.`);

  const specs: string[] = [];
  if (property.bedrooms > 0) specs.push(`${property.bedrooms} habitaciones`);
  if (property.bathrooms > 0) specs.push(`${property.bathrooms} baños`);
  if (property.area_m2 > 0) specs.push(`${property.area_m2} m²`);
  if (specs.length > 0) parts.push(specs.join(", ") + ".");

  if (city) {
    parts.push(
      `Zona clave: ${city}, cantón estratégico de la provincia de Manabí.`,
    );
  }

  if (property.amenities && property.amenities.length > 0) {
    const amenidades = property.amenities.slice(0, 5).join(", ");
    parts.push(`Amenidades: ${amenidades}.`);
  }

  if (property.description?.trim()) {
    const snippet = property.description.trim().replace(/\s+/g, " ");
    parts.push(snippet.length > 180 ? `${snippet.slice(0, 180)}…` : snippet);
  }

  parts.push(
    "Listado verificado por Urbisna Inmobiliaria (Portoviejo, Manta y Manabí). Contacto directo por WhatsApp.",
  );

  const result = parts.join(" ");
  return result.length > 480 ? `${result.slice(0, 477)}…` : result;
}
