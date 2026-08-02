import type { BreadcrumbList, ListItem, WithContext } from "schema-dts";

export interface BreadcrumbItem {
  /** Texto visible del enlace (en español). */
  name: string;
  /** URL absoluta del elemento. */
  url: string;
}

export function buildBreadcrumbSchema(
  items: BreadcrumbItem[],
): WithContext<BreadcrumbList> {
  const itemListElement: ListItem[] = items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url,
  }));

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement,
  };
}
