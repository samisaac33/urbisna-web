import { cityToSlug, getCitySeoCopy, type ManabiCity } from "@/lib/manabi-cities";
import { getSiteOrigin } from "@/lib/site";
import type { CollectionPage, ItemList, ListItem, WithContext } from "schema-dts";

export interface CityPropertySummary {
  id: number;
  title: string;
  location: string;
  price: number;
}

export function buildCityCollectionSchemas(
  city: ManabiCity,
  properties: CityPropertySummary[],
): WithContext<CollectionPage | ItemList>[] {
  const origin = getSiteOrigin();
  const path = `/propiedades/ciudad/${cityToSlug(city)}`;
  const url = `${origin}${path}`;
  const { title, description } = getCitySeoCopy(city);

  const itemListElement: ListItem[] = properties.map((property, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: property.title,
    url: `${origin}/propiedades/${property.id}`,
  }));

  const collectionPage: WithContext<CollectionPage> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}/#webpage`,
    url,
    name: title,
    description,
    inLanguage: "es-EC",
    isPartOf: { "@id": `${origin}/#website` },
    about: { "@id": `${origin}/#organization` },
    mainEntity: { "@id": `${url}/#itemlist` },
  };

  const itemList: WithContext<ItemList> = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}/#itemlist`,
    name: `Propiedades en ${city}, Manabí`,
    numberOfItems: properties.length,
    itemListElement,
  };

  return [collectionPage, itemList];
}
