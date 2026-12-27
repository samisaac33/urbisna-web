import type { FeedDesignStyle } from '@/lib/marketing-b2c/types';

export const FEED_DESIGN_STYLES: Record<
  FeedDesignStyle,
  { label: string; palette: string; layoutNotes: string }
> = {
  editorial_premium: {
    label: 'Editorial premium',
    palette: 'Azul marino, blanco roto, acento dorado suave',
    layoutNotes:
      'Tipografía serif en titular, mucho aire, foto protagonista con viñeta sutil',
  },
  bloques_conversion: {
    label: 'Bloques conversión',
    palette: 'Verde confianza, blanco, CTA en contraste',
    layoutNotes:
      'Bloques con datos (m², zona, precio desde), botón o franja CTA, iconografía simple',
  },
  calm_minimal: {
    label: 'Calm / minimal inmobiliario',
    palette: 'Grises cálidos, beige, un solo acento',
    layoutNotes: 'Composición limpia, líneas finas, titular corto centrado o inferior',
  },
};

const ROTATION: FeedDesignStyle[] = [
  'editorial_premium',
  'bloques_conversion',
  'calm_minimal',
];

export function feedStyleForSlot(dayIndex: number, feedIndex: 0 | 1 | 2): FeedDesignStyle {
  return ROTATION[(dayIndex + feedIndex) % ROTATION.length];
}