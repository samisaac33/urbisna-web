import { supabase } from "@/lib/supabase";

export interface PropertyListItem {
  id: number;
  title: string;
  price: number;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area_m2: number;
  image_url: string;
  type?: string;
}

export interface PropertyFilters {
  searchQuery?: string;
  typeFilter?: string;
}

export async function fetchProperties(
  filters: PropertyFilters = {},
): Promise<PropertyListItem[]> {
  const searchQuery = filters.searchQuery?.trim() || "";
  const typeFilter = filters.typeFilter?.trim() || "";

  let query = supabase.from("properties").select("*");

  if (typeFilter) {
    query = query.ilike("type", `%${typeFilter}%`);
  }

  if (searchQuery) {
    query = query.or(
      `title.ilike.%${searchQuery}%,location.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`,
    );
  }

  const { data, error } = await query.order("id", { ascending: false });

  if (error) {
    console.error("[properties] Error al consultar propiedades:", error.message);
    return [];
  }

  return (data ?? []) as PropertyListItem[];
}
