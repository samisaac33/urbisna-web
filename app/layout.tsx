import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import WhatsAppFloating from "@/components/WhatsAppFloating";
import ManabiCitiesStrip from "@/components/ManabiCitiesStrip";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_FACEBOOK_URL,
  SITE_GOOGLE_MAPS_URL,
  SITE_INSTAGRAM_URL,
  SITE_LOCATION,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_E164,
} from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = getSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
  title: "Urbisna | Portoviejo, Manta y provincia de Manabí",
  description:
    "Inmobiliaria con foco en Portoviejo y Manta. Casas, departamentos, terrenos y locales en la provincia de Manabí: compra, venta y alquiler con Urbisna.",
  keywords: [
    "Urbisna",
    "inmobiliaria",
    "Portoviejo",
    "Manta",
    "Manabí",
    "Ecuador",
    "casas",
    "departamentos",
    "terrenos",
    "alquiler",
    "venta",
  ],
  openGraph: {
    url: siteUrl,
    siteName: "Urbisna",
    title: "Urbisna | Portoviejo, Manta y Manabí",
    description:
      "Propiedades en Portoviejo y Manta con cobertura en la provincia de Manabí. Compra, venta y alquiler de vivienda, terrenos y locales.",
    locale: "es_EC",
    images: [
      {
        url: "/logo.png",
        width: 512,
        height: 512,
        alt: "Urbisna Inmobiliaria — Manabí, Ecuador",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Urbisna | Portoviejo, Manta y Manabí",
    description:
      "Encuentra propiedades en Portoviejo y Manta; también en el resto de la provincia de Manabí.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased flex flex-col min-h-screen`}
      >
        <main className="flex-1">
          {children}
        </main>
        
        {/* Botón flotante de WhatsApp */}
        <WhatsAppFloating />

        <ManabiCitiesStrip />

        {/* Footer Global */}
        <footer className="mt-auto bg-slate-950 text-slate-400">
          <div className="container mx-auto px-4 py-10 md:py-12">
            <div className="grid grid-cols-1 gap-10 border-b border-slate-800/90 pb-10 md:grid-cols-12 md:gap-8 md:pb-12">
              <div className="md:col-span-4 lg:col-span-5">
                <Link
                  href="/"
                  className="inline-block font-serif text-2xl font-bold tracking-tight text-white transition-colors hover:text-cyan-300 md:text-3xl"
                >
                  Urbisna
                </Link>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
                  Inmobiliaria en Portoviejo, Manta y la provincia de Manabí. Compra, venta y alquiler de propiedades.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-10 sm:grid-cols-3 md:col-span-8 lg:col-span-7 md:gap-8">
                <div>
                  <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Síguenos</h4>
                  <div className="flex gap-4">
                    <a
                      href={SITE_FACEBOOK_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
                      aria-label="Facebook"
                    >
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                    </a>
                    <a
                      href={SITE_INSTAGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
                      aria-label="Instagram"
                    >
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                      </svg>
                    </a>
                    <a
                      href={SITE_GOOGLE_MAPS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
                      aria-label="Google Maps"
                    >
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5S13.38 11.5 12 11.5z" />
                      </svg>
                    </a>
                  </div>
                </div>

                <div>
                  <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Contacto</h4>
                  <ul className="space-y-3 text-sm">
                    <li className="flex items-start gap-2.5">
                      <svg className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600/90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                      </svg>
                      <a href={`tel:${SITE_PHONE_E164}`} className="transition-colors hover:text-white">
                        {SITE_PHONE_DISPLAY}
                      </a>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <svg className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600/90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      <a href={`mailto:${SITE_EMAIL}`} className="break-all transition-colors hover:text-white">
                        {SITE_EMAIL}
                      </a>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <svg className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600/90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span>{SITE_LOCATION}</span>
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Legal</h4>
                  <ul className="space-y-3 text-sm">
                    <li>
                      <Link href="/privacidad" className="transition-colors hover:text-white">
                        Privacidad
                      </Link>
                    </li>
                    <li>
                      <Link href="/terminos" className="transition-colors hover:text-white">
                        Términos
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <p className="pt-8 text-center text-sm text-slate-600 md:pt-10">
              © 2026. Todos los derechos reservados.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
