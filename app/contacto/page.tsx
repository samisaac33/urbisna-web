import type { Metadata } from "next";
import Image from "next/image";
import { Clock, ExternalLink, MapPin, Phone, Mail } from "lucide-react";
import Navbar from "@/components/Navbar";
import JsonLd from "@/components/JsonLd";
import ContactForm from "./ContactForm";
import {
  buildContactMetaDescription,
  buildContactPageSchema,
} from "@/lib/schema/contact";
import { buildBreadcrumbSchema } from "@/lib/schema/breadcrumb";
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleReviewUrl,
} from "@/lib/geo";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_GOOGLE_MAPS_URL,
  SITE_LOCATION,
  SITE_OPENING_HOURS_DISPLAY,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_E164,
  SITE_CITY,
} from "@/lib/site";

import { CONTACT_HERO_IMAGE } from "@/lib/site-images";

const canonicalUrl = `${getSiteOrigin()}/contacto`;

export const metadata: Metadata = {
  title: "Contacto | Urbisna Inmobiliaria — Portoviejo, Manabí",
  description: buildContactMetaDescription(),
  alternates: {
    canonical: canonicalUrl,
  },
  keywords: [
    "contacto Urbisna",
    "inmobiliaria Manabí",
    "Portoviejo",
    "Manta",
    "casas",
    "terrenos",
    "asesoría inmobiliaria",
    "Ecuador",
  ],
  openGraph: {
    type: "website",
    locale: "es_EC",
    siteName: "Urbisna",
    title: "Contacto | Urbisna Inmobiliaria",
    description: buildContactMetaDescription(),
    url: canonicalUrl,
    images: [{ url: CONTACT_HERO_IMAGE, alt: "Oficina Urbisna — inmobiliaria en Manabí" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contacto | Urbisna Manabí",
    description: buildContactMetaDescription(),
  },
  robots: {
    index: true,
    follow: true,
    "max-snippet": -1,
  },
};

export default function ContactoPage() {
  const origin = getSiteOrigin();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Inicio", url: origin },
    { name: "Contacto", url: canonicalUrl },
  ]);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      <section className="relative flex min-h-[320px] items-center justify-center">
        <div className="absolute inset-0 z-0">
          <Image
            src={CONTACT_HERO_IMAGE}
            alt="Oficina Urbisna — inmobiliaria en Manabí"
            fill
            className="object-cover"
            priority
          />
        </div>
        <div className="absolute inset-0 z-10 bg-black/50" />
        <div className="container relative z-20 mx-auto px-4 text-center">
          <h1 className="mb-4 text-4xl font-bold text-white md:text-5xl">
            Contacto — Urbisna Inmobiliaria en Manabí
          </h1>
          <p
            data-contact-summary
            className="mx-auto max-w-2xl text-lg text-slate-300 md:text-xl"
          >
            Escríbenos para consultas sobre casas, terrenos y locales en Manta,
            Portoviejo y toda la provincia de Manabí. Teléfono{" "}
            <a href={`tel:${SITE_PHONE_E164}`} className="text-white hover:underline">
              {SITE_PHONE_DISPLAY}
            </a>
            , correo{" "}
            <a href={`mailto:${SITE_EMAIL}`} className="text-white hover:underline">
              {SITE_EMAIL}
            </a>
            .
          </p>
        </div>
      </section>

      <div className="container mx-auto max-w-6xl px-4 py-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
          <div className="space-y-6">
            <article className="rounded-lg border border-slate-700 bg-slate-800 p-6">
              <h2 className="mb-4 text-xl font-semibold text-white">
                Datos de contacto
              </h2>
              <p className="mb-6 leading-relaxed text-slate-300">
                Urbisna es una inmobiliaria con oficina en {SITE_CITY} y cobertura
                en toda la provincia de Manabí, Ecuador. Atendemos consultas de
                compra, venta y alquiler de propiedades residenciales y comerciales.
              </p>

              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" aria-hidden />
                  <div>
                    <p className="font-medium text-white">Dirección</p>
                    <p className="text-slate-300">{SITE_LOCATION}</p>
                    <a
                      href={SITE_GOOGLE_MAPS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-sm text-cyan-400 hover:text-cyan-300"
                    >
                      Ver en Google Maps
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 shrink-0 text-green-400" aria-hidden />
                  <div>
                    <p className="font-medium text-white">Teléfono</p>
                    <a
                      href={`tel:${SITE_PHONE_E164}`}
                      className="text-slate-300 transition-colors hover:text-indigo-400"
                    >
                      {SITE_PHONE_DISPLAY}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" aria-hidden />
                  <div>
                    <p className="font-medium text-white">Correo electrónico</p>
                    <a
                      href={`mailto:${SITE_EMAIL}`}
                      className="text-slate-300 transition-colors hover:text-indigo-400"
                    >
                      {SITE_EMAIL}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden />
                  <div>
                    <p className="font-medium text-white">Horario de atención</p>
                    <p className="text-slate-300">{SITE_OPENING_HOURS_DISPLAY}</p>
                  </div>
                </li>
              </ul>
            </article>

            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">
                  Mapa de ubicación
                </h2>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={SITE_GOOGLE_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-white transition-colors hover:border-cyan-600/50 hover:bg-slate-700"
                  >
                    Cómo llegar
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  <a
                    href={buildGoogleReviewUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-white transition-colors hover:border-cyan-600/50 hover:bg-slate-700"
                  >
                    Ver en Google
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </div>
              </div>
              <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-800 shadow-lg">
                <div className="h-64 w-full bg-slate-700">
                  <iframe
                    src={buildGoogleMapsEmbedUrl()}
                    width="100%"
                    height="100%"
                    style={{ border: 0 }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="h-full w-full"
                    title={`Ubicación de Urbisna en ${SITE_CITY}, Manabí`}
                  />
                </div>
              </div>
            </div>
          </div>

          <ContactForm />
        </div>
      </div>

      <JsonLd data={[buildContactPageSchema(), breadcrumb]} />
    </div>
  );
}
