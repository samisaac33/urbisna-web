import { createClient } from '@supabase/supabase-js';
import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { THEME_CATALOG, THIRTY_DAY_THEME_SCHEDULE } from '@/lib/marketing-b2c/editorialThemes';
import { FEED_DESIGN_STYLES } from '@/lib/marketing-b2c/feedDesignStyles';
import {
  buildProgramSlots,
  defaultProgramStartIso,
} from '@/lib/marketing-b2c/programSchedule';
import { loadAgencyStoreContext } from '@/lib/marketing-b2c/storeContext';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let properties: Array<{
    id: number;
    title: string;
    location: string;
    price: number;
    type?: string;
    image_url?: string;
  }> = [];

  if (url && anon) {
    const token =
      request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
    const supabase = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data } = await supabase
      .from('properties')
      .select('id, title, location, price, type, image_url')
      .order('created_at', { ascending: false })
      .limit(50);
    properties = data ?? [];
  }

  const programStartIso = defaultProgramStartIso();
  const propertyIds = properties.map((p) => p.id);
  const slots = buildProgramSlots({ programStartIso, propertyIds });

  return Response.json({
    store: loadAgencyStoreContext(),
    programStartIso,
    themeSchedule: THIRTY_DAY_THEME_SCHEDULE,
    themes: THEME_CATALOG,
    feedDesignStyles: FEED_DESIGN_STYLES,
    properties,
    slots,
    metaPublishingConfigured: Boolean(process.env.META_IG_ACCESS_TOKEN?.trim()),
  });
}