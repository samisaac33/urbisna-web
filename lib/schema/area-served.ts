import { MANABI_CITIES, resolveManabiCity } from "@/lib/manabi-cities";

export { resolveManabiCity };
import type { AdministrativeArea, City, Country, Place } from "schema-dts";

const ECUADOR: Country = {
  "@type": "Country",
  name: "Ecuador",
};

const MANABI_PROVINCE: AdministrativeArea = {
  "@type": "AdministrativeArea",
  name: "Provincia de Manabí",
  containedInPlace: ECUADOR,
};

/** Ciudades y cantones de Manabí como Place[] para areaServed de Schema.org. */
export function buildManabiAreaServed(): Place[] {
  const cities: City[] = MANABI_CITIES.map((city) => ({
    "@type": "City",
    name: city,
    containedInPlace: {
      "@type": "AdministrativeArea",
      name: "Manabí",
      containedInPlace: ECUADOR,
    },
  }));

  return [MANABI_PROVINCE, ...cities];
}

