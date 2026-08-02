import { buildOrganizationSchema } from "@/lib/schema/organization";
import { getSiteOrigin } from "@/lib/site";
import type { SearchActionLeaf, WebSite, WithActionConstraints, WithContext } from "schema-dts";

export function buildWebsiteSchema(): WithContext<WebSite> {
  const origin = getSiteOrigin();

  const searchAction: WithActionConstraints<SearchActionLeaf> = {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${origin}/propiedades?q={search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  };

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: "Urbisna",
    alternateName: "Urbisna Inmobiliaria",
    url: origin,
    description:
      "Inmobiliaria en Manabí: casas, terrenos, departamentos y locales en Manta, Portoviejo y toda la provincia.",
    inLanguage: "es-EC",
    publisher: {
      "@id": `${origin}/#organization`,
    },
    potentialAction: searchAction,
  };
}

/** Organization + WebSite para la página de inicio. */
export function buildHomeSchemas(): [
  ReturnType<typeof buildOrganizationSchema>,
  WithContext<WebSite>,
] {
  return [buildOrganizationSchema(), buildWebsiteSchema()];
}
