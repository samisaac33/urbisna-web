import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bath, Bed, Building2, MapPin } from "lucide-react";
import Navbar from "@/components/Navbar";
import JsonLd from "@/components/JsonLd";
import HeroBackground from "@/components/HeroBackground";
import { supabase } from "@/lib/supabase";
import { getCityPagePath } from "@/lib/manabi-cities";
import { buildHomeSchemas } from "@/lib/schema/website";
import { getSiteOrigin } from "@/lib/site";
import { SELL_WITH_URBISNA_IMAGE } from "@/lib/site-images";

const homeCanonical = getSiteOrigin();

export const metadata: Metadata = {
  alternates: { canonical: homeCanonical },
  openGraph: {
    url: homeCanonical,
    title: "Urbisna | Portoviejo, Manta y provincia de Manabí",
    description:
      "Inmobiliaria en Manabí: casas, departamentos, terrenos y locales en Portoviejo, Manta y toda la provincia. Compra, venta y alquiler con Urbisna.",
  },
};

interface Property {
  id: number;
  title: string;
  price: number;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area_m2: number;
  image_url: string;
  type?: string;
  description?: string;
}

export default async function Home() {
  const { data: properties } = await supabase
    .from("properties")
    .select("*")
    .order("id", { ascending: false })
    .limit(10);

  const propiedadesInicio: Property[] = properties || [];
  const homeSchemas = buildHomeSchemas();

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Hero Section */}
      <section id="inicio" className="relative py-20 px-4 min-h-[600px] flex items-center">
        <div className="absolute inset-0 z-0">
          <HeroBackground />
        </div>
        <div className="absolute inset-0 z-10 bg-gradient-to-b from-slate-950/85 via-black/55 to-slate-950/80" />
        <div className="container mx-auto max-w-4xl text-center relative z-20">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif font-bold text-white mb-4 leading-tight drop-shadow-lg">
            Inmobiliaria en Manabí: Casas y Terrenos en Manta y Portoviejo
          </h1>
          <p className="text-lg md:text-xl text-slate-200 mb-8 drop-shadow-md max-w-2xl mx-auto">
            Urbisna conecta compradores y vendedores en la costa e interior manabita: departamentos, locales comerciales, compra, venta y alquiler con asesoría local.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center items-stretch sm:items-center">
            <Button
              asChild
              size="lg"
              className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-semibold shadow-lg shadow-cyan-500/20"
            >
              <Link href="/propiedades">Ver propiedades</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/40 bg-white/5 text-white hover:bg-white/10 hover:text-white backdrop-blur-sm"
            >
              <Link href="/contacto">Contacto</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Propiedades disponibles — fondo claro (contraste con hero) */}
      <section id="propiedades" className="relative overflow-hidden bg-white py-20 px-4 text-slate-900 border-t border-slate-200">
        <div className="pointer-events-none absolute inset-0 opacity-90">
          <div className="absolute -top-24 right-0 h-80 w-80 rounded-full bg-cyan-100/80 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-slate-100 blur-3xl" />
        </div>

        <div className="container relative z-10 mx-auto max-w-7xl">
          <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl text-center lg:text-left">
              <h2 className="font-serif text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                Propiedades disponibles
              </h2>
              <p className="mt-3 text-base text-slate-600 md:text-lg">
                Explora el catálogo con foco en{" "}
                <span className="font-semibold text-cyan-700">Portoviejo</span> y{" "}
                <span className="font-semibold text-cyan-700">Manta</span>, y el resto de la provincia de Manabí.
              </p>
            </div>
            <Link
              href="/propiedades"
              className="inline-flex shrink-0 items-center justify-center gap-2 self-center rounded-full border border-cyan-600/25 bg-cyan-50 px-5 py-2.5 text-sm font-semibold text-cyan-800 shadow-sm transition-colors hover:bg-cyan-100 lg:self-end"
            >
              Ver catálogo completo
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <div className="mb-10 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            <span className="mr-1 w-full text-center text-xs font-medium uppercase tracking-wider text-slate-500 lg:mr-2 lg:w-auto lg:text-left">
              Explorar por ciudad
            </span>
            <Link
              href={getCityPagePath("Portoviejo")}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:border-cyan-400 hover:text-cyan-800"
            >
              Portoviejo
            </Link>
            <Link
              href={getCityPagePath("Manta")}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:border-cyan-400 hover:text-cyan-800"
            >
              Manta
            </Link>
            <Link
              href="/propiedades"
              className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900"
            >
              Toda Manabí
            </Link>
          </div>

          <div className="mb-8 flex flex-wrap items-center justify-center gap-2 border-y border-slate-200 py-5 lg:justify-start">
            <span className="mr-1 w-full text-center text-xs font-medium uppercase tracking-wider text-slate-500 lg:mr-3 lg:w-auto lg:text-left">
              Tipo de inmueble
            </span>
            {[
              { label: "Casas", type: "Casa" },
              { label: "Departamentos", type: "Departamento" },
              { label: "Terrenos", type: "Terreno" },
              { label: "Locales", type: "Local Comercial" },
            ].map(({ label, type }) => (
              <Link
                key={type}
                href={`/propiedades?type=${encodeURIComponent(type)}`}
                className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 transition-colors hover:bg-cyan-50 hover:text-cyan-900 hover:ring-cyan-300 md:text-sm"
              >
                {label}
              </Link>
            ))}
          </div>

          {propiedadesInicio.length === 0 ? (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white px-6 py-14 shadow-md md:px-12 md:py-16">
              <div className="absolute right-6 top-6 text-slate-200 md:right-10 md:top-10">
                <Building2 className="h-40 w-40 md:h-52 md:w-52" strokeWidth={1} aria-hidden />
              </div>
              <div className="relative mx-auto max-w-lg text-center">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-100 ring-1 ring-cyan-200/80">
                  <Building2 className="h-8 w-8 text-cyan-700" aria-hidden />
                </div>
                <h3 className="font-serif text-2xl font-bold text-slate-900 md:text-3xl">
                  Pronto más opciones en Portoviejo y Manta
                </h3>
                <p className="mt-4 leading-relaxed text-slate-600">
                  Estamos armando el catálogo. Mientras tanto, cuéntanos qué buscas y te orientamos; también puedes
                  filtrar por ciudad o tipo en el catálogo cuando haya publicaciones.
                </p>
                <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:justify-center">
                  <Button
                    asChild
                    size="lg"
                    className="bg-cyan-500 font-semibold text-slate-950 shadow-md shadow-cyan-500/25 hover:bg-cyan-600"
                  >
                    <Link href="/propiedades">Ir al catálogo</Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Link href="/contacto">Escribirnos</Link>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {propiedadesInicio.map((propiedad) => (
                  <Card
                    key={propiedad.id}
                    className="group overflow-hidden border-slate-200 bg-white shadow-md shadow-slate-200/60 transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-lg hover:shadow-slate-300/50"
                  >
                    <Link href={`/propiedades/${propiedad.id}`} className="block cursor-pointer">
                      <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                        <Image
                          src={
                            propiedad.image_url ||
                            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1920&auto=format&fit=crop"
                          }
                          alt={propiedad.title}
                          fill
                          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                    </Link>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/propiedades/${propiedad.id}`}
                          className="min-w-0 cursor-pointer transition-opacity hover:opacity-90"
                        >
                          <CardTitle className="text-lg leading-snug text-slate-900">{propiedad.title}</CardTitle>
                        </Link>
                        {propiedad.type && (
                          <Badge
                            variant="secondary"
                            className={`shrink-0 ${
                              propiedad.type === "Venta" || propiedad.type === "venta"
                                ? "border-green-200 bg-green-50 text-green-800"
                                : "border-blue-200 bg-blue-50 text-blue-800"
                            }`}
                          >
                            {propiedad.type}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 pb-2">
                      <div className="flex items-start gap-2 text-sm text-slate-600">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" aria-hidden />
                        <span>{propiedad.location}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
                        {propiedad.bedrooms > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <Bed className="h-4 w-4 text-slate-400" aria-hidden />
                            {propiedad.bedrooms} hab.
                          </span>
                        )}
                        {propiedad.bathrooms > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <Bath className="h-4 w-4 text-slate-400" aria-hidden />
                            {propiedad.bathrooms} baños
                          </span>
                        )}
                        {propiedad.area_m2 > 0 && (
                          <span className="text-slate-500">{propiedad.area_m2} m²</span>
                        )}
                      </div>
                      <p className="text-2xl font-bold text-slate-900">
                        ${propiedad.price.toLocaleString("es-EC")}
                      </p>
                    </CardContent>
                    <CardFooter className="pt-0">
                      <Link href={`/propiedades/${propiedad.id}`} className="w-full">
                        <Button
                          variant="outline"
                          className="w-full cursor-pointer border-slate-300 bg-white font-medium text-slate-800 transition-colors hover:border-cyan-500 hover:bg-cyan-50 hover:text-cyan-900"
                        >
                          Ver detalles
                          <ArrowRight className="ml-2 h-4 w-4 opacity-70" aria-hidden />
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>

              <div className="mt-12 flex justify-center">
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-cyan-600/30 bg-cyan-50 font-semibold text-cyan-900 hover:bg-cyan-100 hover:text-cyan-950"
                >
                  <Link href="/propiedades" className="inline-flex items-center gap-2">
                    Ver todas las propiedades
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Vende con Urbisna — mismo tono que el footer (slate-950), intercalado con blanco */}
      <section className="relative border-t border-slate-800 bg-slate-950 py-20 px-4">
        <div className="container mx-auto max-w-5xl">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 shadow-lg shadow-black/40 ring-1 ring-white/5">
            <div className="grid gap-0 md:grid-cols-2 md:items-stretch">
              <div className="relative min-h-[240px] md:min-h-[320px]">
                <Image
                  src={SELL_WITH_URBISNA_IMAGE}
                  alt="Vende con Urbisna"
                  fill
                  className="object-cover"
                />
              </div>
              <div className="flex flex-col justify-center border-t border-slate-800 bg-slate-950 px-6 py-12 text-center md:border-l md:border-t-0 md:px-10 md:text-left">
                <h2 className="font-serif text-3xl font-bold text-white md:text-4xl">
                  ¿Quieres vender o arrendar tu propiedad?
                </h2>
                <p className="mt-4 text-lg leading-relaxed text-slate-300">
                  Publicamos tu inmueble en nuestra plataforma y te conectamos con personas interesadas en comprar o alquilar.
                </p>
                <div className="mt-8 flex justify-center md:justify-start">
                  <Button asChild size="lg" className="bg-cyan-500 font-semibold text-slate-950 shadow-md hover:bg-cyan-600">
                    <Link href="/contacto">Vende con Urbisna</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <JsonLd data={homeSchemas} />
    </div>
  );
}
