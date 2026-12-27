import type {
  DayAggregateStatus,
  ProgramSlotWithOutput,
} from '@/lib/marketing-b2c/types';

export function aggregateDayStatus(slots: ProgramSlotWithOutput[]): DayAggregateStatus {
  if (slots.length === 0) return 'empty';
  const hasOutput = (s: ProgramSlotWithOutput) => Boolean(s.generated?.imageBase64);
  const generatedCount = slots.filter(hasOutput).length;
  if (generatedCount === 0) return 'empty';
  if (generatedCount < slots.length) return 'partial';

  const statuses = slots.map((s) => s.status);
  if (statuses.every((s) => s === 'published')) return 'published';
  if (statuses.some((s) => s === 'scheduled')) return 'scheduled';
  return 'generated';
}

export function slotsInGenerateScope(
  slots: ProgramSlotWithOutput[],
  dayIndex: number,
  scope: 'feeds' | 'vertical' | 'full',
): ProgramSlotWithOutput[] {
  const day = slots.filter((s) => s.dayIndex === dayIndex);
  if (scope === 'full') return day;
  if (scope === 'feeds') return day.filter((s) => s.kind === 'feed');
  return day.filter((s) => s.kind === 'story' || s.kind === 'reel');
}