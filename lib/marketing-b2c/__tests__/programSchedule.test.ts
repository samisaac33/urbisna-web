import { describe, expect, it } from 'vitest';
import { THIRTY_DAY_THEME_SCHEDULE, resolveProgramThemeForDay } from '@/lib/marketing-b2c/editorialThemes';
import { buildProgramSlots } from '@/lib/marketing-b2c/programSchedule';
import { aggregateDayStatus } from '@/lib/marketing-b2c/dayStatus';

describe('resolveProgramThemeForDay', () => {
  it('usa el array fijo de 30 días', () => {
    expect(THIRTY_DAY_THEME_SCHEDULE).toHaveLength(30);
    expect(resolveProgramThemeForDay(0).id).toBe(THIRTY_DAY_THEME_SCHEDULE[0]);
    expect(resolveProgramThemeForDay(29).id).toBe(THIRTY_DAY_THEME_SCHEDULE[29]);
  });

  it('rota fallback después del día 29', () => {
    const t30 = resolveProgramThemeForDay(30);
    const t31 = resolveProgramThemeForDay(31);
    expect(t30.id).not.toBe(t31.id);
  });
});

describe('buildProgramSlots', () => {
  it('genera 5 piezas por día durante 30 días', () => {
    const slots = buildProgramSlots({ programStartIso: '2026-01-01', days: 30 });
    expect(slots).toHaveLength(150);
    const day0 = slots.filter((s) => s.dayIndex === 0);
    expect(day0).toHaveLength(5);
    expect(day0.filter((s) => s.kind === 'feed')).toHaveLength(3);
    const feeds = day0.filter((s) => s.kind === 'feed');
    const styles = new Set(feeds.map((f) => f.feedDesignStyle));
    expect(styles.size).toBe(3);
    expect(day0.every((s) => s.highlightTarget.startsWith('theme:') || s.highlightTarget.startsWith('property:'))).toBe(
      true,
    );
  });

  it('un solo highlight por día en los tres feeds', () => {
    const slots = buildProgramSlots({
      programStartIso: '2026-01-01',
      days: 5,
      propertyIds: [10, 20],
    });
    for (let d = 0; d < 5; d++) {
      const daySlots = slots.filter((s) => s.dayIndex === d);
      const targets = new Set(daySlots.map((s) => s.highlightTarget));
      expect(targets.size).toBe(1);
    }
  });
});

describe('aggregateDayStatus', () => {
  it('marca partial cuando falta generación', () => {
    const base = buildProgramSlots({ programStartIso: '2026-01-01', days: 1 });
    const withOne = base.map((s, i) =>
      i === 0
        ? {
            ...s,
            generated: {
              brief: 'b',
              headline: 'h',
              captionInstagram: 'c',
              aspectRatio: s.aspectRatio,
              imageBase64: 'x',
            },
          }
        : { ...s },
    );
    expect(aggregateDayStatus(withOne)).toBe('partial');
  });
});