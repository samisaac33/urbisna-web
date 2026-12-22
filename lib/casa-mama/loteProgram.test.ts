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

  it('exige implantar la huella elegida', () => {
    const t = compileKickoffInstruction({
      name: 'Lote A',
      areaM2: 660,
      n: 4,
      program: DEFAULT_PROGRAM,
      retiros: { frontal_m: 1.8, lateral_m: 1.5, posterior_m: 3 },
      huella: {
        tipo: 'ele',
        vertices: [
          { x: 0, y: 0 },
          { x: 12, y: 0 },
          { x: 12, y: 4 },
          { x: 5, y: 4 },
          { x: 5, y: 10 },
          { x: 0, y: 10 },
        ],
        ancho_m: 12,
        fondo_m: 10,
        area_m2: 78,
      },
    });
    expect(t).toMatch(/tipo «ele»/);
    expect(t).toMatch(/IMPLANTA exactamente este polígono/);
  });

  it('incluye el polígono del módulo de garaje', () => {
    const t = compileKickoffInstruction({
      name: 'Lote A',
      areaM2: 660,
      n: 4,
      program: DEFAULT_PROGRAM,
      retiros: { frontal_m: 1.8, lateral_m: 1.5, posterior_m: 3 },
      huella: {
        tipo: 'compacta',
        vertices: [
          { x: 2, y: 2 },
          { x: 14, y: 2 },
          { x: 14, y: 10 },
          { x: 2, y: 10 },
        ],
        ancho_m: 12,
        fondo_m: 8,
        area_m2: 96,
        garaje: {
          cubierto: true,
          vehiculos: 1,
          vertices: [
            { x: 10.8, y: 2 },
            { x: 14, y: 2 },
            { x: 14, y: 7.2 },
            { x: 10.8, y: 7.2 },
          ],
          ancho_m: 3.2,
          fondo_m: 5.2,
        },
      },
    });
    expect(t).toMatch(/Garaje CUBIERTO/);
    expect(t).toMatch(/3\.20 × 5\.20/);
    expect(t).toMatch(/acceso vehicular/);
  });
});
