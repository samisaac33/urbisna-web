/** Cantones y localidades de la provincia de Manabí (filtros, búsqueda y formularios). */
export const MANABI_CITIES = [
  "Portoviejo",
  "Manta",
  "Montecristi",
  "Santa Ana",
  "Crucita",
  "Jipijapa",
  "Pedernales",
  "Bahía de Caráquez",
  "Chone",
  "El Carmen",
  "Jaramijó",
] as const;

export type ManabiCity = (typeof MANABI_CITIES)[number];

/** Contexto SEO por cantón: por qué es una zona clave dentro de Manabí. */
export const MANABI_CITY_HIGHLIGHTS: Record<ManabiCity, string> = {
  Portoviejo:
    "Capital de la provincia de Manabí y polo comercial del interior. Conecta la sierra costera con centros de servicios, universidades y mercado inmobiliario en crecimiento.",
  Manta:
    "Principal puerto pesquero y ciudad costera de Manabí. Alta demanda residencial y turística, aeropuerto internacional y desarrollo urbano sostenido.",
  Montecristi:
    "Patrimonio histórico junto a Manta, con encanto colonial y cercanía al mar. Zona valorada para vivienda tranquila con acceso rápido a la costa.",
  "Santa Ana":
    "Localidad costera en expansión, ideal para quienes buscan playa, clima cálido y proyectos residenciales cerca de Manta y Montecristi.",
  Crucita:
    "Destino de playa y descanso en el sur de Manabí. Reconocida por su malecón, mariscos y oportunidades de inversión en segunda vivienda.",
  Jipijapa:
    "Corazón agrícola e histórico de Manabí, famoso por el sombrero de paja toquilla. Mercado estable para fincas, casas campestres y terrenos.",
  Pedernales:
    "Frontera sur con playas vírgenes y proyectos turísticos emergentes. Punto estratégico para inversión costera a largo plazo en Manabí.",
  "Bahía de Caráquez":
    "Ciudad peninsular eco-turística de referencia en Ecuador. Alta calidad de vida, marina y demanda de propiedades premium frente al Pacífico.",
  Chone:
    "Ciudad interandina de Manabí, hub logístico hacia Quito y la costa. Oportunidades en vivienda accesible y terrenos para desarrollo.",
  "El Carmen":
    "Cantón del norte manabita con vocación agrícola y comercial. Zona en crecimiento para familias que buscan espacio y conectividad regional.",
  Jaramijó:
    "Corredor urbano entre Manta y Montecristi. Ubicación práctica para quienes trabajan en la costa manabita y prefieren precios competitivos.",
};

/** Resuelve el cantón de Manabí mencionado en una cadena de ubicación. */
export function resolveManabiCity(location: string): ManabiCity | undefined {
  const normalized = location.toLowerCase();
  return MANABI_CITIES.find((city) => normalized.includes(city.toLowerCase()));
}

/** Texto de contexto geográfico para la sección «Contexto de Ubicación». */
export function getManabiLocationContext(location: string): {
  matchedCity: ManabiCity | null;
  highlight: string;
  provinceSummary: string;
} {
  const matchedCity = resolveManabiCity(location) ?? null;

  const provinceSummary =
    "Manabí concentra las ciudades más dinámicas de la costa ecuatoriana — Portoviejo, Manta, Bahía de Caráquez y Pedernales — con acceso al Pacífico, aeropuerto en Manta y conectividad hacia Quito y Guayaquil.";

  const highlight = matchedCity
    ? MANABI_CITY_HIGHLIGHTS[matchedCity]
    : `Esta propiedad se ubica en ${location || "la provincia de Manabí"}, dentro de uno de los mercados inmobiliarios más activos del litoral ecuatoriano, con cobertura de Urbisna en ${MANABI_CITIES.slice(0, 4).join(", ")} y el resto de cantones manabitas.`;

  return { matchedCity, highlight, provinceSummary };
}

/** Slug URL para landing SEO: «Bahía de Caráquez» → `bahia-de-caraquez`. */
export function cityToSlug(city: ManabiCity): string {
  return city
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

/** Resuelve slug de ciudad a cantón; devuelve `undefined` si no coincide. */
export function slugToCity(slug: string): ManabiCity | undefined {
  const normalized = slug.toLowerCase();
  return MANABI_CITIES.find((city) => cityToSlug(city) === normalized);
}

export function getCityPagePath(city: ManabiCity): string {
  return `/propiedades/ciudad/${cityToSlug(city)}`;
}

/** Copy SEO para landing por ciudad. */
export function getCitySeoCopy(city: ManabiCity): {
  title: string;
  description: string;
  highlight: string;
} {
  const highlight = MANABI_CITY_HIGHLIGHTS[city];
  return {
    title: `Propiedades en ${city}, Manabí | Urbisna`,
    description: `Casas, departamentos, terrenos y locales en ${city}, Manabí. Compra, venta y alquiler con asesoría local de Urbisna Inmobiliaria.`,
    highlight,
  };
}
