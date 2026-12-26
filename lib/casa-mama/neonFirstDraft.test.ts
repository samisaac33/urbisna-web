import { describe, expect, it } from 'vitest';
import { firstDraftInstruction, neonLayoutAccepted } from '@/lib/casa-mama/neonFirstDraft';

const FOOTPRINT = 52;

function planta2hab(): object {
  return {
    ambientes: [
      { id: 'sala_comedor', area_m2: 16 },
      { id: 'cocina', area_m2: 7 },
      { id: 'pasillo', area_m2: 3.5 },
      { id: 'dormitorio_master', area_m2: 12 },
      { id: 'dormitorio_2', area_m2: 9 },
      { id: 'bano_social', area_m2: 2.7 },
      { id: 'bano_master', area_m2: 3.2 },
    ],
    kickoff_programa: { habitaciones: 2, banos: 2 },
    marco_local: { W: 8, D: 6.5 },
  };
}

describe('firstDraftInstruction', () => {
  it('incluye recuento del programa', () => {
    const t = firstDraftInstruction(
      JSON.stringify({ kickoff_programa: { habitaciones: 3, banos: 3 } }),
    );
    expect(t).toContain('3 dormitorios');
    expect(t).toContain('dormitorio_3');
    expect(t).toContain('primer_borrador');
    expect(t).toContain('PLANTA BASE');
    expect(t).toContain('COORDINACIÓN');
    expect(t).toContain('5 m');
  });

  it('menciona tipología no compacta', () => {
    const t = firstDraftInstruction(
      JSON.stringify({
        kickoff_programa: { habitaciones: 2, banos: 2 },
        edificacion: { huella_tipologia: 'ele_der' },
      }),
    );
    expect(t).toContain('L derecha');
    expect(t).toContain('contorno exterior');
  });
});

describe('neonLayoutAccepted', () => {
  it('rechaza silueta vacía', () => {
    expect(
      neonLayoutAccepted(
        JSON.stringify({
          ambientes: [{ id: 'volumen_silueta' }],
          kickoff_programa: { habitaciones: 3 },
        }),
      ),
    ).toBe(false);
  });

  it('rechaza sin pasillo o baños insuficientes', () => {
    const base = planta2hab() as { ambientes: Array<{ id: string; area_m2: number }> };
    const sinPasillo = {
      ...base,
      ambientes: base.ambientes.filter((a) => a.id !== 'pasillo'),
    };
    expect(neonLayoutAccepted(JSON.stringify(sinPasillo))).toBe(false);

    const unBano = {
      ...base,
      ambientes: base.ambientes.filter((a) => a.id !== 'bano_master'),
    };
    expect(neonLayoutAccepted(JSON.stringify(unBano))).toBe(false);
  });

  it('rechaza 1 dormitorio si el programa pide 4', () => {
    const uno = {
      kickoff_programa: { habitaciones: 4, banos: 4 },
      marco_local: { W: 8.8, D: 15.2 },
      ambientes: [
        { id: 'sala_comedor', area_m2: 28 },
        { id: 'cocina', area_m2: 10 },
        { id: 'pasillo', area_m2: 3 },
        { id: 'dormitorio_master', area_m2: 12 },
        { id: 'bano_social', area_m2: 3 },
      ],
    };
    expect(neonLayoutAccepted(JSON.stringify(uno))).toBe(false);
  });

  it('rechaza huella poco llenada aunque area_cubierta coincida con recintos', () => {
    const sparse = {
      kickoff_programa: { habitaciones: 2, banos: 2 },
      edificacion: { area_cubierta_m2: 29 },
      marco_local: { W: 8, D: 6.5 },
      ambientes: [
        { id: 'sala_comedor', area_m2: 8 },
        { id: 'cocina', area_m2: 4 },
        { id: 'pasillo', area_m2: 2 },
        { id: 'dormitorio_master', area_m2: 8 },
        { id: 'dormitorio_2', area_m2: 8 },
        { id: 'bano_social', area_m2: 2.5 },
        { id: 'bano_master', area_m2: 2.5 },
      ],
    };
    expect(neonLayoutAccepted(JSON.stringify(sparse))).toBe(false);
  });

  it('acepta planta completa 2 hab', () => {
    expect(neonLayoutAccepted(JSON.stringify(planta2hab()))).toBe(true);
    expect(FOOTPRINT).toBe(52);
  });
});
