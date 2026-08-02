import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Image from "next/image";
import Link from "next/link";
import { Bed, Bath, MapPin } from "lucide-react";
import type { PropertyListItem } from "@/lib/properties";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1920&auto=format&fit=crop";

interface PropertyGridProps {
  properties: PropertyListItem[];
  emptyMessage: string;
}

export default function PropertyGrid({ properties, emptyMessage }: PropertyGridProps) {
  if (properties.length === 0) {
    return (
      <div className="py-16 text-center">
        <p className="text-lg text-slate-400">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {properties.map((propiedad) => (
        <Card
          key={propiedad.id}
          className="overflow-hidden border-slate-700 bg-slate-800 transition-shadow hover:shadow-lg"
        >
          <Link href={`/propiedades/${propiedad.id}`} className="block cursor-pointer">
            <div className="relative h-48 w-full">
              <Image
                src={propiedad.image_url || FALLBACK_IMAGE}
                alt={propiedad.title}
                fill
                className="object-cover transition-opacity hover:opacity-90"
              />
            </div>
          </Link>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <Link
                href={`/propiedades/${propiedad.id}`}
                className="cursor-pointer transition-opacity hover:opacity-80"
              >
                <CardTitle className="text-lg text-white">{propiedad.title}</CardTitle>
              </Link>
              {propiedad.type && (
                <Badge
                  variant="secondary"
                  className={
                    propiedad.type === "Venta" || propiedad.type === "venta"
                      ? "border-green-600/50 bg-green-600/20 text-green-400"
                      : "border-blue-600/50 bg-blue-600/20 text-blue-400"
                  }
                >
                  {propiedad.type}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex items-center gap-2 text-sm text-slate-400">
              <MapPin className="h-4 w-4" aria-hidden />
              <span>{propiedad.location}</span>
            </div>
            <div className="mb-4 flex items-center gap-4">
              {propiedad.bedrooms > 0 && (
                <div className="flex items-center gap-1 text-sm text-slate-300">
                  <Bed className="h-4 w-4" aria-hidden />
                  <span>{propiedad.bedrooms}</span>
                </div>
              )}
              {propiedad.bathrooms > 0 && (
                <div className="flex items-center gap-1 text-sm text-slate-300">
                  <Bath className="h-4 w-4" aria-hidden />
                  <span>{propiedad.bathrooms}</span>
                </div>
              )}
              {propiedad.area_m2 > 0 && (
                <div className="text-sm text-slate-300">
                  <span>{propiedad.area_m2} m²</span>
                </div>
              )}
            </div>
            <p className="text-2xl font-bold text-white">
              ${propiedad.price ? propiedad.price.toLocaleString("es-EC") : "Consultar"}
            </p>
          </CardContent>
          <CardFooter>
            <Link href={`/propiedades/${propiedad.id}`} className="w-full">
              <Button
                variant="outline"
                className="w-full cursor-pointer border-slate-600 bg-slate-100 text-slate-900 transition-all hover:bg-slate-200 hover:shadow-lg"
              >
                Ver detalles
              </Button>
            </Link>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
