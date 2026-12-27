import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { generateRenderImage, isMockMode } from '@/lib/casa-mama/aiRouter';
import { THEME_BY_ID } from '@/lib/marketing-b2c/editorialThemes';
import { FEED_DESIGN_STYLES } from '@/lib/marketing-b2c/feedDesignStyles';
import {
  SCHEMA_MARKETING_COPY,
  type MarketingCopyPayload,
} from '@/lib/marketing-b2c/marketingSchemas';
import type {
  AgencyStoreContext,
  BrandingPolicy,
  FeedDesignStyle,
  GeneratedPiece,
  ProgramSlotBase,
} from '@/lib/marketing-b2c/types';

export type PropertySnippet = {
  id: number;
  title: string;
  location: string;
  price: number;
  type?: string;
};

function resolveBranding(
  branding: BrandingPolicy,
  slot?: Pick<ProgramSlotBase, 'kind' | 'feedIndex'>,
): 'with_logo' | 'no_logo' {
  if (branding === 'with_logo') return 'with_logo';
  if (branding === 'no_logo') return 'no_logo';
  if (slot?.kind === 'feed' && slot.feedIndex === 0) return 'with_logo';
  return 'no_logo';
}

function highlightLabel(target: string, properties: PropertySnippet[]): string {
  if (target.startsWith('property:')) {
    const id = Number(target.slice('property:'.length));
    const p = properties.find((x) => x.id === id);
    if (p) {
      return `Propiedad #${p.id}: ${p.title} — ${p.location} — $${p.price.toLocaleString('es-EC')}`;
    }
  }
  if (target.startsWith('theme:')) {
    const theme = THEME_BY_ID.get(target.slice('theme:'.length));
    if (theme) return `${theme.label}: ${theme.commercialAngle}`;
  }
  const theme = THEME_BY_ID.get(target);
  if (theme) return `${theme.label}: ${theme.commercialAngle}`;
  return target;
}

function buildCopyPrompt(params: {
  store: AgencyStoreContext;
  slot: ProgramSlotBase;
  properties: PropertySnippet[];
  branding: BrandingPolicy;
}): string {
  const { store, slot, properties, branding } = params;
  const styleBlock =
    slot.feedDesignStyle && slot.kind === 'feed'
      ? FEED_DESIGN_STYLES[slot.feedDesignStyle]
      : null;

  return [
    'Eres copywriter y director creativo para Instagram inmobiliario en Ecuador (español neutro, cercano).',
    'Genera JSON con brief visual (máx ~8000 caracteres), headline para imagen, caption Instagram (con emojis moderados y hashtags al final) y caption LinkedIn opcional.',
    '',
    'MARCA:',
    JSON.stringify(store, null, 2),
    '',
    'SLOT:',
    JSON.stringify(
      {
        ...slot,
        highlight: highlightLabel(slot.highlightTarget, properties),
        feedStyle: styleBlock,
        brandingLogo: resolveBranding(branding, slot),
      },
      null,
      2,
    ),
    '',
    'Reglas:',
    '- Brief: escena concreta, encuadre, iluminación, elementos de texto en imagen, sin inventar dirección exacta.',
    '- Headline: máximo 8 palabras, mayúsculas solo si encaja con el estilo.',
    '- Caption IG: gancho, valor, CTA suave (WhatsApp/DM/link en bio), 5-12 hashtags relevantes.',
    '- Mismo ángulo comercial del día pero composición distinta a otros feeds del día.',
  ].join('\n');
}

export async function generateMarketingCopy(params: {
  store: AgencyStoreContext;
  slot: ProgramSlotBase;
  properties: PropertySnippet[];
  branding?: BrandingPolicy;
}): Promise<{ copy: MarketingCopyPayload; model: string; mock: boolean }> {
  const branding = params.branding ?? 'auto';
  const model = process.env.GEMINI_MARKETING_TEXT_MODEL?.trim() || 'gemini-2.0-flash';
  if (isMockMode()) {
    return {
      model,
      mock: true,
      copy: {
        brief: `Mock brief para ${params.slot.title}. Composición ${params.slot.aspectRatio}.`,
        headline: 'Tu próximo hogar',
        captionInstagram:
          'Te acompañamos en cada paso. Escríbenos por DM.\n\n#inmobiliaria #manabi #urbisna',
        captionLinkedIn: 'Asesoría inmobiliaria en Manabí.',
      },
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const prompt = buildCopyPrompt({ ...params, branding });
  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_MARKETING_COPY,
    },
  });
  const text = response.text;
  if (!text) throw new Error('Gemini no devolvió copy de marketing');
  const copy = JSON.parse(text) as MarketingCopyPayload;
  return { copy, model, mock: false };
}

function imagePromptFromBrief(params: {
  brief: string;
  headline: string;
  aspectRatio: string;
  feedDesignStyle?: FeedDesignStyle;
  branding: 'with_logo' | 'no_logo';
  store: AgencyStoreContext;
}): string {
  const style = params.feedDesignStyle
    ? FEED_DESIGN_STYLES[params.feedDesignStyle]
    : null;
  return [
    params.brief,
    '',
    `Titular en imagen: "${params.headline}"`,
    `Formato obligatorio: ${params.aspectRatio} (vertical 4:5 para feed, 9:16 para story/reel).`,
    style
      ? `Estilo: ${style.label}. Paleta: ${style.palette}. Layout: ${style.layoutNotes}`
      : 'Estilo fotografía inmobiliaria premium, realista, sin marcas de agua ajenas.',
    params.branding === 'with_logo'
      ? `Incluir logo discreto de ${params.store.name} en esquina.`
      : 'Sin logo ni texto de marca aparte del titular.',
    'Sin personas reconocibles ni datos personales. Evitar texto ilegible.',
  ].join('\n');
}

export async function generateMarketingPiece(params: {
  store: AgencyStoreContext;
  slot: ProgramSlotBase;
  properties: PropertySnippet[];
  branding?: BrandingPolicy;
  imageModel?: string;
}): Promise<GeneratedPiece> {
  const branding = params.branding ?? 'auto';
  const { copy, model: textModel, mock: mockCopy } = await generateMarketingCopy({
    store: params.store,
    slot: params.slot,
    properties: params.properties,
    branding,
  });

  const logoPolicy = resolveBranding(branding, params.slot);
  const imagePrompt = imagePromptFromBrief({
    brief: copy.brief,
    headline: copy.headline,
    aspectRatio: params.slot.aspectRatio,
    feedDesignStyle: params.slot.feedDesignStyle,
    branding: logoPolicy,
    store: params.store,
  });

  const image = await generateRenderImage({
    prompt: imagePrompt,
    model: params.imageModel,
  });

  return {
    brief: copy.brief,
    headline: copy.headline,
    captionInstagram: copy.captionInstagram,
    captionLinkedIn: copy.captionLinkedIn,
    imageBase64: image.imageBase64,
    mimeType: image.mimeType,
    model: `${textModel}+${params.imageModel ?? 'default-image'}`,
    aspectRatio: params.slot.aspectRatio,
    mock: mockCopy || image.mock,
  };
}