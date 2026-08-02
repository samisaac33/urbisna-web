import { MapPin } from "lucide-react";
import ManabiCitiesCarousel from "@/components/ManabiCitiesCarousel";

export default function ManabiCitiesStrip() {
  return (
    <section
      aria-labelledby="manabi-zones-heading"
      className="border-t border-slate-200 bg-white py-12 px-4 text-slate-900"
    >
      <div className="container mx-auto max-w-6xl">
        <div className="mb-10 flex flex-col gap-2 text-center sm:flex-row sm:items-center sm:justify-center sm:gap-3 sm:text-left">
          <div className="flex justify-center sm:justify-start">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 ring-1 ring-cyan-200/80">
              <MapPin className="h-5 w-5" aria-hidden />
            </span>
          </div>
          <div>
            <h2 id="manabi-zones-heading" className="font-serif text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Ciudades y zonas en Manabí
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 sm:text-base">
              Accede al catálogo filtrado por localidad.
            </p>
          </div>
        </div>

        <ManabiCitiesCarousel />
      </div>
    </section>
  );
}
