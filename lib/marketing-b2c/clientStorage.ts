'use client';

import type { ProgramSlotWithOutput } from '@/lib/marketing-b2c/types';

const KEY = 'urbisna-marketing-b2c-v1';

export type MarketingClientState = {
  programStartIso: string;
  slots: ProgramSlotWithOutput[];
};

export function loadMarketingState(): MarketingClientState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MarketingClientState;
  } catch {
    return null;
  }
}

export function saveMarketingState(state: MarketingClientState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(state));
}