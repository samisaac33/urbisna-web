import type { MetadataRoute } from "next";
import { cityToSlug, MANABI_CITIES } from "@/lib/manabi-cities";
import { supabase } from "@/lib/supabase";
import { getSiteOrigin } from "@/lib/site";

/** Regenera el sitemap como máximo cada 5 minutos (300 s) para reflejar propiedades nuevas en Supabase. */
export const revalidate = 300;

type PropertyRow = {
  id: number;
  created_at?: string | null;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteOrigin();
  const generatedAt = new Date();

  const staticPaths: {
    path: string;
    priority: number;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  }[] = [
    { path: "", priority: 1, changeFrequency: "daily" },
    { path: "/contacto", priority: 0.9, changeFrequency: "monthly" },
    { path: "/propiedades", priority: 0.9, changeFrequency: "daily" },
    { path: "/privacidad", priority: 0.5, changeFrequency: "yearly" },
    { path: "/terminos", priority: 0.5, changeFrequency: "yearly" },
  ];

  const staticEntries: MetadataRoute.Sitemap = staticPaths.map(
    ({ path, priority, changeFrequency }) => ({
      url: `${base}${path}`,
      lastModified: generatedAt,
      changeFrequency,
      priority,
    }),
  );

  const cityEntries: MetadataRoute.Sitemap = MANABI_CITIES.map((city) => ({
    url: `${base}/propiedades/ciudad/${cityToSlug(city)}`,
    lastModified: generatedAt,
    changeFrequency: "daily" as const,
    priority: 0.85,
  }));

  const { data: rows, error } = await supabase
    .from("properties")
    .select("id, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[sitemap] Error al consultar propiedades:", error.message);
  }

  const propertyEntries: MetadataRoute.Sitemap = ((rows ?? []) as PropertyRow[]).map(
    (row) => ({
      url: `${base}/propiedades/${row.id}`,
      lastModified: row.created_at ? new Date(row.created_at) : generatedAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    }),
  );

  return [...staticEntries, ...cityEntries, ...propertyEntries];
}
