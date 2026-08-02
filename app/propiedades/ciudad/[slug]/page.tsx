import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import PropertyGrid from "@/components/PropertyGrid";
import JsonLd from "@/components/JsonLd";
import {
  cityToSlug,
  getCityPagePath,
  getCitySeoCopy,
  MANABI_CITIES,
  slugToCity,
} from "@/lib/manabi-cities";
import { fetchProperties } from "@/lib/properties";
import { buildBreadcrumbSchema } from "@/lib/schema/breadcrumb";
import { buildCityCollectionSchemas } from "@/lib/schema/city-collection";
import { getSiteOrigin } from "@/lib/site";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return MANABI_CITIES.map((city) => ({ slug: cityToSlug(city) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const city = slugToCity(slug);

  if (!city) {
    return {
      title: "Ciudad no encontrada | Urbisna",
      robots: { index: false, follow: false },
    };
  }

  const { title, description } = getCitySeoCopy(city);
  const canonicalUrl = `${getSiteOrigin()}${getCityPagePath(city)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    keywords: [
      city,
      "Manabí",
      "Ecuador",
      "inmobiliaria",
      "Urbisna",
      "casas",
      "terrenos",
      "alquiler",
      "venta",
    ],
    openGraph: {
      type: "website",
      locale: "es_EC",
      siteName: "Urbisna",
      title,
      description,
      url: canonicalUrl,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: { index: true, follow: true },
  };
}

export default async function CiudadPropiedadesPage({ params }: PageProps) {
  const { slug } = await params;
  const city = slugToCity(slug);

  if (!city) {
    notFound();
  }

  const origin = getSiteOrigin();
  const cityPath = getCityPagePath(city);
  const { highlight } = getCitySeoCopy(city);
  const propiedades = await fetchProperties({ searchQuery: city });
  const schemas = buildCityCollectionSchemas(city, propiedades);
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Inicio", url: origin },
    { name: "Propiedades", url: `${origin}/propiedades` },
    { name: city, url: `${origin}${cityPath}` },
  ]);

  const otherCities = MANABI_CITIES.filter((c) => c !== city);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      <div className="container mx-auto max-w-6xl px-4 py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-slate-400">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="hover:text-white">
                Inicio
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/propiedades" className="hover:text-white">
                Propiedades
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="text-white">{city}</li>
          </ol>
        </nav>

        <header className="mb-10 max-w-3xl">
          <h1 className="mb-4 text-4xl font-bold text-white">
            Propiedades en {city}, Manabí
          </h1>
          <p className="text-lg leading-relaxed text-slate-300">{highlight}</p>
        </header>

        <PropertyGrid
          properties={propiedades}
          emptyMessage={`No hay propiedades publicadas en ${city} por el momento. Explora otras zonas de Manabí o contáctanos.`}
        />

        <section className="mt-16 border-t border-slate-800 pt-10">
          <h2 className="mb-4 text-xl font-semibold text-white">
            Otras ciudades en Manabí
          </h2>
          <ul className="flex flex-wrap gap-2">
            {otherCities.map((otherCity) => (
              <li key={otherCity}>
                <Link
                  href={getCityPagePath(otherCity)}
                  className="rounded-full border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm text-slate-300 transition-colors hover:border-cyan-600/40 hover:text-white"
                >
                  {otherCity}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <JsonLd data={[...schemas, breadcrumb]} />
    </div>
  );
}
