import { describe, expect, it } from 'vitest';
import { parseCoordLine, polygonAreaM2, toLocalMeters } from '@/lib/casa-mama/geoCoords';
import { DEFAULT_PROGRAM, mergeProgram, proposalTargetArea } from '@/lib/casa-mama/loteProgram';
import { diagnoseHuella } from '@/lib/casa-mama/loteRules';
import {
  buildProposals,
  buildSketch,
  reshapeHuellaForProgram,
  cardinal,
  clipHalfPlane,
  distToSegment,
  edgeSetbacks,
  edgesAdjacent,
  garageSpec,
  lotOverlay,
  makeFrame,
  nearestEdge,
  pointInPoly,
  polyInside,
  signedArea,
  silhouetteLocal,
  toTN,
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
  it('compacta no es cuadrado; L, U y C tienen más de 4 vértices', () => {
    const c = silhouetteLocal('compacta', 12, 8);
    expect(c).toHaveLength(4);
    expect(c[1].t).not.toBeCloseTo(c[2].n, 0);
    expect(silhouetteLocal('ele', 12, 8)).toEqual(silhouetteLocal('ele_izq', 12, 8));
    expect(silhouetteLocal('ele_izq', 12, 8).length).toBeGreaterThan(4);
    expect(silhouetteLocal('ele_der', 12, 8).length).toBeGreaterThan(4);
    expect(silhouetteLocal('patio', 12, 8).length).toBeGreaterThan(4);
    expect(silhouetteLocal('ce', 12, 11).length).toBeGreaterThan(4);
    expect(silhouetteLocal('barra', 14, 6)).toHaveLength(4);
  });

  it('patio 11×8: alas ≥ 4 m y hueco ≥ 3 m', () => {
    const p = silhouetteLocal('patio', 11, 8);
    const inner = p.filter((q) => q.t > 0.2 && q.t < 10.8).map((q) => q.t);
    const wing = Math.min(...inner);
    expect(wing).toBeGreaterThanOrEqual(3.99);
    expect(11 - 2 * wing).toBeGreaterThanOrEqual(2.99);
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

  it('seis siluetas distintas caben en un lote profundo', () => {
    const deep = [
      { x: 0, y: 0 },
      { x: 22, y: 0 },
      { x: 22, y: 20 },
      { x: 0, y: 20 },
    ];
    const overlay = lotOverlay({
      xy: deep,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const props = buildProposals({
      xy: deep,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
    });
    expect(props.map((p) => p.id)).toEqual(['compacta', 'ele_izq', 'ele_der', 'patio', 'ce', 'barra']);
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

  it('módulo de garaje cubierto 3.2×5.2 m al frente, dentro de la huella', () => {
    const deep = [
      { x: 0, y: 0 },
      { x: 22, y: 0 },
      { x: 22, y: 20 },
      { x: 0, y: 20 },
    ];
    const overlay = lotOverlay({
      xy: deep,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const spec = garageSpec({ garaje: '1', garajeTipo: 'cubierto' });
    expect(spec).toEqual({ vehiculos: 1, cubierto: true, w: 3.2, d: 5.2 });
    const props = buildProposals({
      xy: deep,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
      program: { garaje: '1', garajeTipo: 'cubierto' },
    });
    const compact = props[0];
    expect(compact.garaje).toHaveLength(4);
    const gc = {
      x: compact.garaje.reduce((s, p) => s + p.x, 0) / 4,
      y: compact.garaje.reduce((s, p) => s + p.y, 0) / 4,
    };
    expect(pointInPoly(gc, compact.points)).toBe(true);
    expect(polyInside(compact.garaje, overlay.zona)).toBe(true);
    expect(compact.anchoM).toBeGreaterThanOrEqual(3.2);
  });

  it('2 vehículos exige frente ≥ 6 m y bahía al frente', () => {
    const deep = [
      { x: 0, y: 0 },
      { x: 22, y: 0 },
      { x: 22, y: 20 },
      { x: 0, y: 20 },
    ];
    const overlay = lotOverlay({
      xy: deep,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const props = buildProposals({
      xy: deep,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
      program: { garaje: '2', garajeTipo: 'cubierto' },
    });
    for (const p of props) {
      expect(p.anchoM).toBeGreaterThanOrEqual(5.95);
      expect(p.garaje.length).toBe(4);
    }
  });

  it('reshapeHuellaForProgram conserva desplazamiento al subir m²', () => {
    const overlay = lotOverlay({
      xy: RECT,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const fr = makeFrame(RECT, overlay.zona, 0);
    expect(fr).toBeTruthy();
    const base = reshapeHuellaForProgram({
      silhouette: 'compacta',
      targetArea: 80,
      frame: fr!,
      zona: overlay.zona,
      program: DEFAULT_PROGRAM,
    });
    const bigger = reshapeHuellaForProgram({
      silhouette: 'compacta',
      targetArea: 130,
      frame: fr!,
      zona: overlay.zona,
      program: DEFAULT_PROGRAM,
      previousHuella: base.points,
      previousAncho: base.anchoM,
      previousFondo: base.fondoM,
    });
    expect(bigger.anchoM * bigger.fondoM).toBeGreaterThan(base.anchoM * base.fondoM);
    const cx = (pts: typeof base.points) =>
      pts.reduce((s, p) => s + p.x, 0) / pts.length;
    expect(cx(bigger.points)).toBeCloseTo(cx(base.points), 0);
  });

  it('lote Álava (GPS) — propuestas dentro de zona con garaje abierto 2 veh.', () => {
    const raws = [
      '-1.0347667, -80.4727972',
      '-1.0348139, -80.4728944',
      '-1.0350250, -80.4727806',
      '-1.0349750, -80.4726861',
    ];
    const xy = toLocalMeters(raws.map((r) => parseCoordLine(r)!).filter(Boolean));
    const program = mergeProgram({
      habitaciones: 4,
      banos: 4,
      areaConstruccionM2: 120,
      garaje: '2',
      garajeTipo: 'abierto',
      pisos: 1,
    });
    const overlay = lotOverlay({
      xy,
      frente: 0,
      frente2: null,
      frontal: 3,
      lateral: 1,
      posterior: 2,
    });
    const target = proposalTargetArea(program);
    const props = buildProposals({
      xy,
      zona: overlay.zona,
      frente: 0,
      targetArea: target,
      program,
    });
    expect(props.length).toBe(6);
    const valid = props.filter((p) => polyInside(p.points, overlay.zona) && polyInside(p.points, xy));
    expect(
      valid.length,
      JSON.stringify(
        props.map((p) => ({
          id: p.id,
          inZona: polyInside(p.points, overlay.zona),
          inLot: polyInside(p.points, xy),
          w: +p.anchoM.toFixed(2),
          d: +p.fondoM.toFixed(2),
        })),
      ),
    ).toBeGreaterThan(0);
    for (const p of valid) {
      const sk = buildSketch({
        xy,
        frente: 0,
        frente2: null,
        frontal: 3,
        lateral: 1,
        posterior: 2,
        program,
        loteArea: polygonAreaM2(xy),
        huella: p.points,
        silhouette: p.id,
      });
      expect(sk.efectivos!.frontal).toBeLessThan(30);
      const hits = diagnoseHuella({
        xy,
        zona: overlay.zona,
        huella: p.points,
        loteArea: polygonAreaM2(xy),
        zonaArea: overlay.zonaArea,
        anchoM: p.anchoM,
        fondoM: p.fondoM,
        tipo: p.id,
        program,
        efectivos: sk.efectivos,
        minRetiros: { frontal: 3, lateral: 1, posterior: 2 },
        garaje: p.garaje,
      });
      expect(hits.errors.some((e) => e.code === 'fuera_lote')).toBe(false);
      expect(hits.errors.some((e) => e.code === 'fuera_zona')).toBe(false);
    }
  });

  it('garaje abierto queda delante de la casa (hacia la calle)', () => {
    const deep = [
      { x: 0, y: 0 },
      { x: 22, y: 0 },
      { x: 22, y: 20 },
      { x: 0, y: 20 },
    ];
    const overlay = lotOverlay({
      xy: deep,
      frente: 0,
      frente2: null,
      frontal: 1.8,
      lateral: 1.5,
      posterior: 3,
    });
    const props = buildProposals({
      xy: deep,
      zona: overlay.zona,
      frente: 0,
      targetArea: 90,
      program: { garaje: '1', garajeTipo: 'abierto' },
    });
    const compact = props[0];
    expect(compact.garaje).toHaveLength(4);
    const fr = makeFrame(deep, overlay.zona, 0);
    expect(fr).toBeTruthy();
    const houseN = compact.points.map((p) => toTN(p, fr!.origin, fr!.T, fr!.N).n);
    const bayN = compact.garaje.map((p) => toTN(p, fr!.origin, fr!.T, fr!.N).n);
    expect(Math.min(...bayN)).toBeLessThan(Math.min(...houseN) + 0.2);
  });
});
