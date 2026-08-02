import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import PropertyGrid from "@/components/PropertyGrid";
import { MANABI_CITIES, getCityPagePath } from "@/lib/manabi-cities";
import { fetchProperties } from "@/lib/properties";
import { getSiteOrigin } from "@/lib/site";

interface PageProps {
  searchParams: Promise<{ q?: string; type?: string }>;
}

const canonicalUrl = `${getSiteOrigin()}/propiedades`;

export const metadata: Metadata = {
  title: "Propiedades en Manabí | Casas, Terrenos y Locales | Urbisna",
  description:
    "Catálogo de propiedades en Portoviejo, Manta y toda la provincia de Manabí. Compra, venta y alquiler de casas, departamentos, terrenos y locales comerciales con Urbisna.",
  alternates: { canonical: canonicalUrl },
  keywords: [
    "propiedades Manabí",
    "inmobiliaria",
    "Urbisna",
    "Portoviejo",
    "Manta",
    "casas",
    "terrenos",
    "alquiler",
    "venta",
    "Ecuador",
  ],
  openGraph: {
    type: "website",
    locale: "es_EC",
    siteName: "Urbisna",
    title: "Propiedades en Manabí | Urbisna",
    description:
      "Explora casas, departamentos, terrenos y locales en Portoviejo, Manta y Manabí.",
    url: canonicalUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Propiedades en Manabí | Urbisna",
    description: "Catálogo inmobiliario en la provincia de Manabí, Ecuador.",
  },
  robots: { index: true, follow: true },
};

export default async function PropiedadesPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const searchQuery = params.q?.trim() || "";
  const typeFilter = params.type?.trim() || "";

  const propiedades = await fetchProperties({ searchQuery, typeFilter });

  const emptyMessage = searchQuery
    ? `No encontramos propiedades que coincidan con '${searchQuery}'.`
    : "No hay propiedades registradas por el momento.";

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      <div className="container mx-auto px-4 py-12">
        <div className="mb-8">
          <h1 className="mb-8 text-4xl font-bold text-white">Propiedades Disponibles</h1>

          <form action="/propiedades" method="GET" className="mb-8 flex flex-col gap-4 sm:flex-row">
            <select
              name="type"
              defaultValue={params.type || ""}
              className="h-9 w-full rounded-md border border-gray-700 bg-gray-900 px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-slate-600 focus:ring-offset-2 focus:ring-offset-slate-950 sm:w-48"
            >
              <option value="">Todos los tipos</option>
              <option value="Casa">Casa</option>
              <option value="Departamento">Departamento</option>
              <option value="Terreno">Terreno</option>
              <option value="Local Comercial">Local Comercial</option>
              <option value="Finca">Finca</option>
            </select>
            <select
              name="q"
              defaultValue={params.q || ""}
              className="h-9 w-full rounded-md border border-gray-700 bg-gray-900 px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-slate-600 focus:ring-offset-2 focus:ring-offset-slate-950 sm:w-48"
            >
              <option value="">Todas las ciudades</option>
              {MANABI_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              className="h-9 cursor-pointer bg-blue-600 px-6 text-white hover:bg-blue-700"
            >
              Filtrar
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {MANABI_CITIES.slice(0, 6).map((city) => (
              <a
                key={city}
                href={getCityPagePath(city)}
                className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-400 transition-colors hover:border-cyan-600/40 hover:text-white"
              >
                {city}
              </a>
            ))}
          </div>
        </div>

        <PropertyGrid properties={propiedades} emptyMessage={emptyMessage} />
      </div>
    </div>
  );
}
