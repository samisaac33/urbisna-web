import { describe, expect, it } from 'vitest';
import {
  computeCostUsd,
  type PricingTable,
  type UsageMetadataLike,
} from '@/lib/casa-mama/costTracker';

const SAMPLE_PRICING: PricingTable = {
  currency: 'USD',
  per_million_tokens: {
    'gemini-4-neon': { input: 3.0, cachedInput: 0.15, output: 15.0 },
    'gemini-4-hydrogen': { input: 1.5, cachedInput: 0.075, output: 7.5 },
  },
  image_generation_usd: { default: 0.04 },
};

describe('computeCostUsd', () => {
  it('aplica fórmula con caché y thinking tokens', () => {
    const usage: UsageMetadataLike = {
      promptTokenCount: 10_000,
      cachedContentTokenCount: 8_000,
      candidatesTokenCount: 1_500,
      thoughtsTokenCount: 500,
    };
    const cost = computeCostUsd('gemini-4-neon', usage, SAMPLE_PRICING);
    const inputNuevo = 2_000;
    const expected =
      (inputNuevo / 1e6) * 3.0 +
      (8_000 / 1e6) * 0.15 +
      ((1_500 + 500) / 1e6) * 15.0;
    expect(cost).toBeCloseTo(expected, 6);
  });

  it('costo imagen plano configurable', () => {
    expect(computeCostUsd('gemini-4-neon', {}, SAMPLE_PRICING, 0.04)).toBe(0.04);
  });
});