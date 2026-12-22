import { describe, expect, it } from 'vitest';
import { polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import { DEFAULT_PROGRAM } from '@/lib/casa-mama/loteProgram';
import {
  buildSketch,
  cardinal,
  clipHalfPlane,
  distToSegment,
  edgeSetbacks,
  edgesAdjacent,
  nearestEdge,
  signedArea,
  zonaEdificable,
} from '@/lib/casa-mama/loteSketch';

const RECT = [
  { x: 0, y: 0 },
  { x: 20, y: 0 },
  { x: 20, y: 12 },
  { x: 0, y: 12 },
];

describe('signedArea / cardinal', () => {
  it('rectángulo CCW positivo', () => {
    expect(signedArea(RECT)).toBeCloseTo(240, 5);
  });
  it('rumbo de arista sur → este', () => {
    expect(cardinal(20, 0)).toBe('E');
    expect(cardinal(0, 12)).toBe('N');
  });
});

describe('edgeSetbacks', () => {
  it('frente 0: frontal / laterales / posterior', () => {
    const s = edgeSetbacks(4, RECT, 0, null, 2, 1.5, 3);
    expect(s).toEqual([2, 1.5, 3, 1.5]);
  });
  it('esquinero frente 0 y 1', () => {
    const s = edgeSetbacks(4, RECT, 0, 1, 1.8, 1.5, 3);
    expect(s[0]).toBe(1.8);
    expect(s[1]).toBe(1.8);
    expect(s[2]).toBe(3);
  });
});

describe('zonaEdificable', () => {
  it('recorta 20×12 con retiros 2 / 1.5 / 3', () => {
    const zona = zonaEdificable(RECT, [2, 1.5, 3, 1.5]);
    expect(polygonAreaM2(zona)).toBeCloseTo(17 * 7, 1);
  });
});

describe('clipHalfPlane', () => {
  it('corta la mitad inferior', () => {
    const out = clipHalfPlane(RECT, { x: 0, y: 4 }, { x: 0, y: 1 });
    expect(Math.min(...out.map((p) => p.y))).toBeCloseTo(4, 5);
  });
});

describe('nearestEdge', () => {
  it('punto cerca del lado sur', () => {
    expect(nearestEdge(RECT, { x: 10, y: -0.2 })).toBe(0);
    expect(nearestEdge(RECT, { x: 21, y: 6 })).toBe(1);
  });
  it('distancia a segmento', () => {
    expect(distToSegment({ x: 10, y: -1 }, RECT[0], RECT[1])).toBeCloseTo(1, 5);
  });
});

describe('edgesAdjacent', () => {
  it('cierra el anillo', () => {
    expect(edgesAdjacent(4, 0, 1)).toBe(true);
    expect(edgesAdjacent(4, 0, 3)).toBe(true);
    expect(edgesAdjacent(4, 0, 2)).toBe(false);
  });
});

describe('buildSketch', () => {
  it('sin frente no implanta', () => {
    const s = buildSketch({
      xy: RECT,
      frente: null,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
      program: DEFAULT_PROGRAM,
      loteArea: 240,
    });
    expect(s.huella).toHaveLength(0);
    expect(s.zona).toHaveLength(0);
  });

  it('90 m² en 240 m² cabe y marca COS', () => {
    const s = buildSketch({
      xy: RECT,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
      program: { ...DEFAULT_PROGRAM, areaConstruccionM2: 90, pisos: 1, garaje: '1' },
      loteArea: 240,
    });
    expect(s.zonaArea).toBeGreaterThan(100);
    expect(s.huellaArea).toBeGreaterThan(50);
    expect(s.huellaArea).toBeLessThanOrEqual(s.zonaArea + 0.5);
    expect(s.cos).toBeCloseTo(s.huellaArea / 240, 5);
    expect(s.cus).toBeCloseTo(90 / 240, 5);
    expect(s.rooms.some((r) => r.id === 'garaje')).toBe(true);
    expect(s.rooms.some((r) => r.id === 'estar')).toBe(true);
    expect(s.streetBands).toHaveLength(1);
    expect(s.fits).toBe(true);
  });
});
