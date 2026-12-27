import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRAM } from '@/lib/casa-mama/loteProgram';
import { decorateProposalHits, diagnoseHuella, minNonAdjacentGap } from '@/lib/casa-mama/loteRules';
import {
  lotOverlay,
  silhouetteLocal,
  fromTN,
  makeFrame,
  type Pt,
  type SilhouetteId,
} from '@/lib/casa-mama/loteSketch';

const DEEP: Pt[] = [
  { x: 0, y: 0 },
  { x: 22, y: 0 },
  { x: 22, y: 20 },
  { x: 0, y: 20 },
];

function worldHuella(id: SilhouetteId, w: number, d: number, xy: Pt[] = DEEP): Pt[] {
  const overlay = lotOverlay({
    xy,
    frente: 0,
    frente2: null,
    frontal: 1.8,
    lateral: 1.5,
    posterior: 3,
  });
  const frame = makeFrame(xy, overlay.zona, 0);
  if (!frame) throw new Error('frame');
  const local = silhouetteLocal(id, w, d);
  const t0 = (frame.tMin + frame.tMax) / 2 - w / 2;
  const n0 = frame.nMin + 0.2;
  return local.map((p) => fromTN(t0 + p.t, n0 + p.n, frame.origin, frame.T, frame.N));
}

describe('minNonAdjacentGap', () => {
  it('patio 11×8 tiene hueco ≥ 3 m', () => {
    const local = silhouetteLocal('patio', 11, 8);
    const poly = local.map((p) => ({ x: p.t, y: p.n }));
    expect(minNonAdjacentGap(poly)).toBeGreaterThanOrEqual(2.99);
  });

  it('U con patio de 2 m tiene hueco < 3 m', () => {
    const poly: Pt[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 8 },
      { x: 6, y: 8 },
      { x: 6, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 8 },
      { x: 0, y: 8 },
    ];
    expect(minNonAdjacentGap(poly)).toBeCloseTo(2, 5);
  });
});

describe('diagnoseHuella', () => {
  it('compacta válida no tiene errores', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('compacta', 12, 8);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 12,
      fondoM: 8,
      tipo: 'compacta',
      program: DEFAULT_PROGRAM,
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors).toEqual([]);
  });

  it('huella mayor que el lote es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('compacta', 12, 8);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 50,
      zonaArea: overlay.zonaArea,
      anchoM: 12,
      fondoM: 8,
      tipo: 'compacta',
      program: DEFAULT_PROGRAM,
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'gt_lote')).toBe(true);
  });

  it('crujía > 12 m en compacta es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('compacta', 10, 13);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 10,
      fondoM: 13,
      tipo: 'compacta',
      program: { ...DEFAULT_PROGRAM, garaje: 'no' },
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'crujia')).toBe(true);
  });

  it('frente < 3.2 m con 1 vehículo es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('compacta', 3, 8);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 3,
      fondoM: 8,
      tipo: 'compacta',
      program: { ...DEFAULT_PROGRAM, garaje: '1' },
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'garaje1')).toBe(true);
  });

  it('paredes de patio a 2 m es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella: Pt[] = [
      { x: 4, y: 3 },
      { x: 14, y: 3 },
      { x: 14, y: 11 },
      { x: 10, y: 11 },
      { x: 10, y: 7 },
      { x: 8, y: 7 },
      { x: 8, y: 11 },
      { x: 4, y: 11 },
    ];
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 10,
      fondoM: 8,
      tipo: 'patio',
      program: { ...DEFAULT_PROGRAM, garaje: 'no' },
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'patio_estrecho')).toBe(true);
  });

  it('proporción > 1:2.5 es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('barra', 16, 5);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 16,
      fondoM: 5,
      tipo: 'barra',
      program: { ...DEFAULT_PROGRAM, garaje: 'no' },
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'aspecto')).toBe(true);
  });

  it('m² objetivo lejos de huella × pisos es error', () => {
    const overlay = lotOverlay({
      xy: DEEP,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const huella = worldHuella('compacta', 8.8, 11);
    const { errors } = diagnoseHuella({
      xy: DEEP,
      zona: overlay.zona,
      huella,
      loteArea: 440,
      zonaArea: overlay.zonaArea,
      anchoM: 8.8,
      fondoM: 11,
      tipo: 'compacta',
      program: { ...DEFAULT_PROGRAM, areaConstruccionM2: 200, pisos: 1, garaje: 'no' },
      efectivos: null,
      minRetiros: { frontal: 1.8, lateral: 1.5, posterior: 3 },
    });
    expect(errors.some((e) => e.code === 'm2_desvio')).toBe(true);
    const asProposal = decorateProposalHits([{ errors, warnings: [] }]);
    expect(asProposal[0].selectable).toBe(true);
  });
});
