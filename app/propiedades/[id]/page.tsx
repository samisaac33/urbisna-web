import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import Link from "next/link";
import { Bed, Bath, Square, MapPin, MessageCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import JsonLd from "@/components/JsonLd";
import { supabase } from "@/lib/supabase";
import { notFound } from "next/navigation";
import ImageGallery from "./ImageGallery";
import type { Metadata } from "next";
import { getSiteOrigin, SITE_PHONE_DIGITS } from "@/lib/site";
import {
  getCityPagePath,
  getManabiLocationContext,
  MANABI_CITIES,
} from "@/lib/manabi-cities";
import { buildBreadcrumbSchema } from "@/lib/schema/breadcrumb";
import {
  buildPropertyMetaDescription,
  buildPropertySchema,
  type Property,
} from "@/lib/schema/property";

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

function parseSupabaseProperty(raw: Record<string, unknown>): Property {
  let galleryArray: string[] = [];
  if (raw.gallery) {
    if (typeof raw.gallery === "string") {
      try {
        galleryArray = JSON.parse(raw.gallery);
      } catch {
        galleryArray = [];
      }
    } else if (Array.isArray(raw.gallery)) {
      galleryArray = raw.gallery as string[];
    }
  }

  let amenitiesArray: string[] = [];
  if (raw.amenities) {
    if (typeof raw.amenities === "string") {
      try {
        amenitiesArray = JSON.parse(raw.amenities);
      } catch {
        amenitiesArray = [];
      }
    } else if (Array.isArray(raw.amenities)) {
      amenitiesArray = raw.amenities as string[];
    }
  }

  return {
    id: raw.id as number,
    title: raw.title as string,
    price: raw.price as number,
    location: raw.location as string,
    bedrooms: (raw.bedrooms as number) || 0,
    bathrooms: (raw.bathrooms as number) || 0,
    area_m2: (raw.area_m2 as number) || 0,
    image_url: raw.image_url as string,
    gallery: galleryArray,
    description: (raw.description as string) || "",
    contact_phone: (raw.contact_phone as string) || SITE_PHONE_DIGITS,
    type: (raw.type as string) || "Venta",
    amenities: amenitiesArray,
  };
}

async function fetchProperty(id: string) {
  const propertyId = Number(id);
  if (Number.isNaN(propertyId)) return null;

  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .eq("id", propertyId)
    .single();

  if (error || !data) return null;
  return parseSupabaseProperty(data);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const { id } = await params;
    const propiedad = await fetchProperty(id);

    if (!propiedad) {
      return {
        title: "Propiedad no encontrada | Urbisna",
        description: "La propiedad que buscas no está disponible.",
        robots: { index: false, follow: false },
      };
    }

    const canonicalUrl = `${getSiteOrigin()}/propiedades/${propiedad.id}`;
    const description = buildPropertyMetaDescription(propiedad);
    const listingType = propiedad.type ?? "Propiedad";
    const city = getManabiLocationContext(propiedad.location).matchedCity;

    return {
      title: `${propiedad.title} en ${propiedad.location} | ${listingType} Manabí | Urbisna`,
      description,
      alternates: {
        canonical: canonicalUrl,
      },
      keywords: [
        propiedad.title,
        listingType,
        propiedad.location,
        city ?? "Manabí",
        "Ecuador",
        "inmobiliaria",
        "Urbisna",
        "Portoviejo",
        "Manta",
        ...(propiedad.amenities?.slice(0, 6) ?? []),
      ],
      openGraph: {
        type: "website",
        locale: "es_EC",
        siteName: "Urbisna",
        title: `${propiedad.title} | ${listingType} en Manabí`,
        description,
        url: canonicalUrl,
        images: propiedad.image_url
          ? [
              {
                url: propiedad.image_url,
                alt: `${propiedad.title} — ${propiedad.location}, Manabí`,
              },
            ]
          : [],
      },
      twitter: {
        card: "summary_large_image",
        title: `${propiedad.title} | Urbisna Manabí`,
        description,
        images: propiedad.image_url ? [propiedad.image_url] : undefined,
      },
      robots: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    };
  } catch {
    return {
      title: "Propiedad no encontrada | Urbisna",
      description: "La propiedad que buscas no está disponible.",
      robots: { index: false, follow: false },
    };
  }
}

export default async function PropiedadDetallePage({ params }: PageProps) {
  const { id } = await params;
  const propiedad = await fetchProperty(id);

  if (!propiedad) {
    notFound();
  }

  const origin = getSiteOrigin();
  const propertyUrl = `${origin}/propiedades/${propiedad.id}`;
  const jsonLd = buildPropertySchema(propiedad);
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Inicio", url: origin },
    { name: "Propiedades", url: `${origin}/propiedades` },
    { name: propiedad.title, url: propertyUrl },
  ]);
  const geoContext = getManabiLocationContext(propiedad.location);

  const allImages: string[] = [];
  if (propiedad.image_url) {
    allImages.push(propiedad.image_url);
  }
  if (propiedad.gallery && propiedad.gallery.length > 0) {
    allImages.push(...propiedad.gallery);
  }

  const imagenes =
    allImages.length > 0
      ? allImages
      : [
          "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1920&auto=format&fit=crop",
        ];

  const phoneNumber =
    propiedad.contact_phone?.replace(/\D/g, "") || SITE_PHONE_DIGITS;
  const whatsappMessage = `Hola, estoy interesado en la propiedad: ${propiedad.title} que vi en Urbisna.`;
  const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-6">
            <ImageGallery images={imagenes} title={propiedad.title} />

            <div>
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                {propiedad.title}
              </h1>
              <div className="flex items-center gap-2 text-slate-400 text-lg">
                <MapPin className="w-5 h-5" />
                <span>{propiedad.location}</span>
              </div>
            </div>

            <div className="flex items-center gap-6 py-6 border-y border-slate-800">
              {propiedad.bedrooms > 0 && (
                <div className="flex items-center gap-2">
                  <Bed className="w-5 h-5 text-slate-400" />
                  <span className="text-white font-medium">
                    {propiedad.bedrooms} Habitaciones
                  </span>
                </div>
              )}
              {propiedad.bathrooms > 0 && (
                <div className="flex items-center gap-2">
                  <Bath className="w-5 h-5 text-slate-400" />
                  <span className="text-white font-medium">
                    {propiedad.bathrooms} Baños
                  </span>
                </div>
              )}
              {propiedad.area_m2 > 0 && (
                <div className="flex items-center gap-2">
                  <Square className="w-5 h-5 text-slate-400" />
                  <span className="text-white font-medium">
                    {propiedad.area_m2} m²
                  </span>
                </div>
              )}
            </div>

            <div>
              <h2 className="text-2xl font-bold text-white mb-4">
                Acerca de esta propiedad
              </h2>
                {propiedad.description ? (
                  <p className="text-slate-300 leading-relaxed whitespace-pre-line text-lg">
                    {propiedad.description}
                  </p>
                ) : (
                  <p className="text-slate-300 leading-relaxed text-lg">
                    {propiedad.type ?? "Propiedad"} disponible en{" "}
                    {propiedad.location}, provincia de Manabí. Consulta con
                    Urbisna para más detalles, visitas y condiciones de{" "}
                    {propiedad.type?.toLowerCase().includes("alquiler")
                      ? "alquiler"
                      : "compra"}
                    .
                  </p>
                )}

                <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/50 p-6">
                  <h3 className="text-xl font-bold text-cyan-300 mb-3">
                    Contexto de Ubicación
                  </h3>
                  {geoContext.matchedCity && (
                    <p className="text-white font-medium mb-2">
                      {geoContext.matchedCity}, Manabí — Ecuador
                    </p>
                  )}
                  <p className="text-slate-300 leading-relaxed mb-4">
                    {geoContext.highlight}
                  </p>
                  <p className="text-slate-400 text-sm leading-relaxed mb-4">
                    {geoContext.provinceSummary}
                  </p>
                  <p className="text-slate-500 text-sm">
                    Urbisna opera en{" "}
                    {MANABI_CITIES.map((city, index) => (
                      <span key={city}>
                        {index > 0 && (index === MANABI_CITIES.length - 1 ? " y " : ", ")}
                        <Link
                          href={getCityPagePath(city)}
                          className="text-cyan-400/90 hover:text-cyan-300 transition-colors"
                        >
                          {city}
                        </Link>
                      </span>
                    ))}
                    .
                  </p>
                </div>
              </div>

            {propiedad.amenities && propiedad.amenities.length > 0 && (
              <div>
                <h2 className="text-2xl font-bold text-white mb-4">
                  Amenidades
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {propiedad.amenities.map((amenidad, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 text-slate-300"
                    >
                      <div className="w-2 h-2 rounded-full bg-green-400" />
                      <span>{amenidad}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-1">
            <Card className="bg-white border border-slate-200 shadow-lg sticky top-4">
              <CardContent className="p-6 space-y-6">
                <div>
                  <p className="text-3xl md:text-4xl font-bold text-slate-900 mb-2">
                    ${propiedad.price.toLocaleString("es-EC")}
                  </p>
                  {propiedad.type && (
                    <Badge
                      variant="secondary"
                      className={`${
                        propiedad.type === "Venta" ||
                        propiedad.type === "venta"
                          ? "bg-green-100 text-green-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {propiedad.type}
                    </Badge>
                  )}
                </div>

                <Separator className="bg-slate-200" />

                <div className="flex items-center gap-3">
                  <div className="relative w-12 h-12 rounded-full overflow-hidden bg-slate-200">
                    <Image
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=100&auto=format&fit=crop"
                      alt="Agente Inmobiliario"
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Corredor Inmobiliario
                    </p>
                    <p className="text-sm text-slate-600">Urbisna Manabí</p>
                  </div>
                </div>

                <Separator className="bg-slate-200" />

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button className="w-full bg-green-600 hover:bg-green-700 text-white h-12 text-base font-semibold">
                    <MessageCircle className="w-5 h-5 mr-2" />
                    Contactar Corredor
                  </Button>
                </a>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <JsonLd data={[jsonLd, breadcrumb]} />
    </div>
  );
}
