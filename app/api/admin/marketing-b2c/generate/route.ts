import { createClient } from '@supabase/supabase-js';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import type { PropertySnippet } from '@/lib/marketing-b2c/marketingGenerate';
import { generateMarketingPiece } from '@/lib/marketing-b2c/marketingGenerate';
import { loadAgencyStoreContext } from '@/lib/marketing-b2c/storeContext';
import type {
  BrandingPolicy,
  ManualGenerationRequest,
  ProgramSlotBase,
} from '@/lib/marketing-b2c/types';
import { withAdminRequest } from '@/lib/marketing-b2c/withAdminRequest';
import { FEED_DESIGN_STYLES } from '@/lib/marketing-b2c/feedDesignStyles';
import type { FeedDesignStyle } from '@/lib/marketing-b2c/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

async function loadProperties(request: Request): Promise<PropertySnippet[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return [];
  const token =
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data } = await supabase
    .from('properties')
    .select('id, title, location, price, type')
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []) as PropertySnippet[];
}

function manualToSlot(manual: ManualGenerationRequest, index: number): ProgramSlotBase {
  const aspectRatio = manual.placement === 'feed' ? '4:5' : '9:16';
  const target = manual.highlightTargets[index % manual.highlightTargets.length] ?? 'theme:propiedad_destacada';
  const style: FeedDesignStyle | undefined =
    manual.placement === 'feed'
      ? (manual.feedDesignStyle ?? 'editorial_premium')
      : undefined;

  return {
    id: `manual-${Date.now()}-${index}`,
    dateIso: new Date().toISOString().slice(0, 10),
    dayIndex: -1,
    kind: manual.placement === 'feed' ? 'feed' : manual.placement,
    feedIndex: manual.placement === 'feed' ? ((index % 3) as 0 | 1 | 2) : undefined,
    pillar: manual.pillar,
    editorialGoal: manual.editorialGoal,
    highlightTarget: target,
    feedDesignStyle: style,
    aspectRatio,
    title: `Generación manual ${index + 1}`,
    angle: `Pieza ${manual.placement} — estilo ${style ? FEED_DESIGN_STYLES[style].label : 'vertical'}`,
    suggestedPublishTime: '12:00',
  };
}

export async function POST(request: Request) {
  return withAdminRequest(request, async () => {
    const body = (await request.json()) as {
      slot?: ProgramSlotBase;
      manual?: ManualGenerationRequest;
      branding?: BrandingPolicy;
      imageModel?: string;
    };

    const store = loadAgencyStoreContext();
    const properties = await loadProperties(request);
    const branding = body.branding ?? 'auto';

    if (body.slot) {
      const generated = await generateMarketingPiece({
        store,
        slot: body.slot,
        properties,
        branding,
        imageModel: body.imageModel,
      });
      return Response.json({ generated });
    }

    if (body.manual) {
      const count = Math.min(5, Math.max(1, body.manual.imageCount ?? 1));
      const pieces = [];
      for (let i = 0; i < count; i++) {
        const slot = manualToSlot(body.manual, i);
        const generated = await generateMarketingPiece({
          store,
          slot,
          properties,
          branding,
          imageModel: body.imageModel,
        });
        pieces.push({ slot, generated });
      }
      return Response.json({ pieces });
    }

    return jsonError('Indica slot (programa) o manual', 400);
  });
}