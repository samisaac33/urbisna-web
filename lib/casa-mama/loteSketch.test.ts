import { describe, expect, it } from 'vitest';
import { polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import { DEFAULT_PROGRAM } from '@/lib/casa-mama/loteProgram';
import {
  buildProposals,
  buildSketch,
  cardinal,
  clipHalfPlane,
  distToSegment,
  edgeSetbacks,
  edgesAdjacent,
  lotOverlay,
  nearestEdge,
  polyInside,
  signedArea,
  silhouetteLocal,
  translateClamped,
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

describe('siluetas', () => {
  it('compacta no es cuadrado; L y patio tienen más de 4 vértices', () => {
    const c = silhouetteLocal('compacta', 12, 8);
    expect(c).toHaveLength(4);
    expect(c[1].t).not.toBeCloseTo(c[2].n, 0);
    expect(silhouetteLocal('ele', 12, 8).length).toBeGreaterThan(4);
    expect(silhouetteLocal('patio', 12, 8).length).toBeGreaterThan(4);
  });
});

describe('buildSketch / propuestas', () => {
  it('sin frente no hay zona', () => {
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

  it('tres siluetas distintas caben en la zona', () => {
    const overlay = lotOverlay({
      xy: RECT,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const props = buildProposals({
      xy: RECT,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
    });
    expect(props.map((p) => p.id)).toEqual(['compacta', 'ele', 'patio']);
    const compact = props[0];
    expect(Math.abs(compact.anchoM - compact.fondoM)).toBeGreaterThan(1);
    for (const p of props) {
      expect(p.points.length).toBeGreaterThanOrEqual(4);
      expect(polyInside(p.points, overlay.zona)).toBe(true);
      expect(p.area).toBeGreaterThan(20);
    }
  });

  it('translateClamped no sale de la zona', () => {
    const overlay = lotOverlay({
      xy: RECT,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const [compact] = buildProposals({
      xy: RECT,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
    });
    const moved = translateClamped(compact.points, 40, 0, overlay.zona);
    expect(polyInside(moved, overlay.zona)).toBe(true);
  });
});
