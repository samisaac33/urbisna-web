import { Type, type Schema } from '@google/genai';

export const SCHEMA_MARKETING_COPY: Schema = {
  type: Type.OBJECT,
  required: ['brief', 'headline', 'captionInstagram'],
  properties: {
    brief: { type: Type.STRING },
    headline: { type: Type.STRING },
    captionInstagram: { type: Type.STRING },
    captionLinkedIn: { type: Type.STRING },
  },
};

export type MarketingCopyPayload = {
  brief: string;
  headline: string;
  captionInstagram: string;
  captionLinkedIn?: string;
};