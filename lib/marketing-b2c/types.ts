export type SlotKind = 'feed' | 'story' | 'reel';

export type ContentPillar =
  | 'educativo'
  | 'prueba_social'
  | 'conversion'
  | 'temporada'
  | 'producto';

export type EditorialGoal = 'alcance' | 'autoridad' | 'conversion' | 'engagement';

export type FeedDesignStyle =
  | 'editorial_premium'
  | 'bloques_conversion'
  | 'calm_minimal';

export type IgPlacement = 'feed' | 'story' | 'reel';

export type SlotStatus = 'draft' | 'scheduled' | 'published';

export type DayAggregateStatus =
  | 'empty'
  | 'partial'
  | 'generated'
  | 'in_progress'
  | 'scheduled'
  | 'published';

export type BrandingPolicy = 'auto' | 'with_logo' | 'no_logo';

export type ThemeGroup =
  | 'producto'
  | 'zona'
  | 'ocasion'
  | 'servicio'
  | 'confianza'
  | 'conversion'
  | 'temporada';

export type AspectRatio = '4:5' | '9:16';

export interface EditorialTheme {
  id: string;
  group: ThemeGroup;
  label: string;
  commercialAngle: string;
}

export interface ProgramSlotBase {
  id: string;
  dateIso: string;
  dayIndex: number;
  kind: SlotKind;
  feedIndex?: 0 | 1 | 2;
  pillar: ContentPillar;
  editorialGoal: EditorialGoal;
  highlightTarget: string;
  feedDesignStyle?: FeedDesignStyle;
  aspectRatio: AspectRatio;
  title: string;
  angle: string;
  seasonalHint?: string;
  suggestedPublishTime: string;
}

export interface ProgramSlot extends ProgramSlotBase {
  status: SlotStatus;
}

export interface GeneratedPiece {
  brief: string;
  headline: string;
  captionInstagram: string;
  captionLinkedIn?: string;
  imageBase64?: string;
  mimeType?: string;
  model?: string;
  aspectRatio: AspectRatio;
  estimatedCostUsd?: number;
  mock?: boolean;
}

export interface ProgramSlotWithOutput extends ProgramSlot {
  generated?: GeneratedPiece;
}

export interface AgencyStoreContext {
  storeId: string;
  name: string;
  slug: string;
  tagline: string;
  logoUrl?: string;
  serviceArea: string;
  instagramUrl?: string;
}

export interface ManualGenerationRequest {
  highlightTargets: string[];
  imageCount: number;
  placement: IgPlacement;
  feedDesignStyle?: FeedDesignStyle;
  pillar: ContentPillar;
  editorialGoal: EditorialGoal;
  branding: BrandingPolicy;
  imageModel?: string;
}

export type GenerateDayScope = 'feeds' | 'vertical' | 'full';