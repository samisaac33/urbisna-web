import { describe, expect, it } from 'vitest';
import { compileKickoffInstruction, DEFAULT_PROGRAM, mergeProgram } from '@/lib/casa-mama/loteProgram';

describe('mergeProgram', () => {
  it('completa campos avanzados ausentes', () => {
    const p = mergeProgram({ habitaciones: 3 });
    expect(p.habitaciones).toBe(3);
    expect(p.cocina).toBe('abierta');
    expect(p.cisterna).toBe(true);
  });
});

describe('compileKickoffInstruction', () => {
  it('incluye arista de frente y programa avanzado', () => {
    const t = compileKickoffInstruction({
      name: 'Lote A',
      areaM2: 660,
      n: 4,
      program: DEFAULT_PROGRAM,
      retiros: { frontal_m: 1.8, lateral_m: 1.5, posterior_m: 3 },
      frente: { desde: 1, hasta: 2, rumbo: 'NE' },
      cos: 0.14,
      cus: 0.14,
    });
    expect(t).toMatch(/arista 1→2/);
    expect(t).toMatch(/rumbo NE/);
    expect(t).toMatch(/Programa avanzado/);
    expect(t).toMatch(/No copies la distribución de Casa Mamá/);
  });
});
