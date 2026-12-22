import { describe, expect, it } from 'vitest';
import { planSheetsToBuildScope } from '@/lib/casa-mama/planSheets';

describe('planSheetsToBuildScope', () => {
  it('deduplica E01 y E02', () => {
    expect(planSheetsToBuildScope(['E01', 'E02'], 'estructural')).toBe('estructural');
  });

  it('combina disciplinas distintas', () => {
    const s = planSheetsToBuildScope(['A01', 'EL01'], 'arquitectonico');
    expect(s.split(',').sort()).toEqual(['a01', 'electrico'].sort());
  });
});