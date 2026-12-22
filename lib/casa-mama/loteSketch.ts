import { polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';

export type Pt = { x: number; y: number };

export type SilhouetteId = 'compacta' | 'ele' | 'patio';

export const SILHOUETTE_LABEL: Record<SilhouetteId, string> = {
  compacta: 'Compacta',
  ele: 'En L',
  patio: 'Patio / U',
};

export type Frame = {
  origin: Pt;
  T: Pt;
  N: Pt;
  tMin: number;
  tMax: number;
  nMin: number;
  nMax: number;
};

export type EffectiveRetiros = {
  frontal: number;
  lateralA: number;
  lateralB: number;
  posterior: number;
};

export type LoteSketch = {
  zona: Pt[];
  huella: Pt[];
  streetBands: Pt[][];
  fits: boolean;
  zonaArea: number;
  huellaArea: number;
  anchoM: number;
  fondoM: number;
  efectivos: EffectiveRetiros | null;
};

export type SilhouetteProposal = {
  id: SilhouetteId;
  label: string;
  points: Pt[];
  area: number;
  anchoM: number;
  fondoM: number;
};

const EPS = 1e-9;

export function signedArea(xy: Pt[]): number {
  let a = 0;
  const n = xy.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return a / 2;
}

export function isCcw(xy: Pt[]): boolean {
  return signedArea(xy) > 0;
}

export function midpoint(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function cardinal(dx: number, dy: number): string {
  const ang = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.floor((ang + 22.5) / 45) % 8];
}

export function edgeCardinal(xy: Pt[], i: number): string {
  const a = xy[i];
  const b = xy[(i + 1) % xy.length];
  return cardinal(b.x - a.x, b.y - a.y);
}

export function inwardNormal(a: Pt, b: Pt, ccw: boolean): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return ccw ? { x: nx, y: ny } : { x: -nx, y: -ny };
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < EPS) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function nearestEdge(xy: Pt[], p: Pt): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < xy.length; i++) {
    const d = distToSegment(p, xy[i], xy[(i + 1) % xy.length]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export function edgesAdjacent(n: number, a: number, b: number): boolean {
  if (n < 3 || a === b) return false;
  return (a + 1) % n === b || (b + 1) % n === a;
}

export function edgeSetbacks(
  n: number,
  xy: Pt[],
  frente: number | null,
  frente2: number | null,
  frontal: number,
  lateral: number,
  posterior: number,
): number[] {
  const out = Array.from({ length: n }, () => (frente == null ? 0 : lateral));
  if (frente == null || n < 3) return Array.from({ length: n }, () => 0);
  out[frente] = frontal;
  if (frente2 != null && frente2 >= 0 && frente2 < n) out[frente2] = frontal;

  let back = -1;
  if (n === 4) {
    back = (frente + 2) % 4;
  } else {
    const fm = midpoint(xy[frente], xy[(frente + 1) % n]);
    let bestD = -1;
    for (let i = 0; i < n; i++) {
      if (i === frente || i === frente2) continue;
      const d = dist(fm, midpoint(xy[i], xy[(i + 1) % n]));
      if (d > bestD) {
        bestD = d;
        back = i;
      }
    }
  }
  if (back >= 0 && back !== frente && back !== frente2) out[back] = posterior;
  return out;
}

function insideHalf(p: Pt, origin: Pt, keepN: Pt): boolean {
  return (p.x - origin.x) * keepN.x + (p.y - origin.y) * keepN.y >= -1e-8;
}

function intersectPlane(a: Pt, b: Pt, origin: Pt, n: Pt): Pt {
  const da = (a.x - origin.x) * n.x + (a.y - origin.y) * n.y;
  const db = (b.x - origin.x) * n.x + (b.y - origin.y) * n.y;
  const t = da / (da - db || EPS);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function clipHalfPlane(poly: Pt[], origin: Pt, keepN: Pt): Pt[] {
  if (poly.length < 3) return [];
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const cin = insideHalf(cur, origin, keepN);
    const pin = insideHalf(prev, origin, keepN);
    if (cin) {
      if (!pin) out.push(intersectPlane(prev, cur, origin, keepN));
      out.push(cur);
    } else if (pin) {
      out.push(intersectPlane(prev, cur, origin, keepN));
    }
  }
  return out;
}

export function zonaEdificable(xy: Pt[], setbacks: number[]): Pt[] {
  if (xy.length < 3) return [];
  const ccw = isCcw(xy);
  let zona = xy;
  for (let i = 0; i < xy.length; i++) {
    const d = setbacks[i] ?? 0;
    if (d <= 1e-6) continue;
    const a = xy[i];
    const b = xy[(i + 1) % xy.length];
    const n = inwardNormal(a, b, ccw);
    const origin = { x: a.x + n.x * d, y: a.y + n.y * d };
    zona = clipHalfPlane(zona, origin, n);
    if (zona.length < 3) return [];
  }
  return zona;
}

export function pointInPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const hit = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + EPS) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function polyInside(pts: Pt[], zona: Pt[]): boolean {
  return pts.length >= 3 && pts.every((p) => pointInPoly(p, zona));
}

export function fromTN(t: number, n: number, origin: Pt, T: Pt, N: Pt): Pt {
  return { x: origin.x + t * T.x + n * N.x, y: origin.y + t * T.y + n * N.y };
}

export function toTN(p: Pt, origin: Pt, T: Pt, N: Pt): { t: number; n: number } {
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { t: dx * T.x + dy * T.y, n: dx * N.x + dy * N.y };
}

function unit(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function streetBand(xy: Pt[], i: number, widthM: number): Pt[] {
  const a = xy[i];
  const b = xy[(i + 1) % xy.length];
  const n = inwardNormal(a, b, isCcw(xy));
  const ox = -n.x * widthM;
  const oy = -n.y * widthM;
  return [a, b, { x: b.x + ox, y: b.y + oy }, { x: a.x + ox, y: a.y + oy }];
}

export function makeFrame(xy: Pt[], zona: Pt[], frente: number): Frame | null {
  if (xy.length < 3 || zona.length < 3 || frente < 0) return null;
  const a = xy[frente];
  const b = xy[(frente + 1) % xy.length];
  const T = unit(a, b);
  const N = inwardNormal(a, b, isCcw(xy));
  const tn = zona.map((p) => toTN(p, a, T, N));
  return {
    origin: a,
    T,
    N,
    tMin: Math.min(...tn.map((p) => p.t)),
    tMax: Math.max(...tn.map((p) => p.t)),
    nMin: Math.min(...tn.map((p) => p.n)),
    nMax: Math.max(...tn.map((p) => p.n)),
  };
}

/** Contorno local (t,n) en [0,w]×[0,d]. No es un cuadrado. */
export function silhouetteLocal(id: SilhouetteId, w: number, d: number): { t: number; n: number }[] {
  const W = Math.max(w, 4);
  const D = Math.max(d, 4);
  if (id === 'compacta') {
    return [
      { t: 0, n: 0 },
      { t: W, n: 0 },
      { t: W, n: D },
      { t: 0, n: D },
    ];
  }
  if (id === 'ele') {
    const armW = W * 0.38;
    const barD = D * 0.4;
    return [
      { t: 0, n: 0 },
      { t: W, n: 0 },
      { t: W, n: barD },
      { t: armW, n: barD },
      { t: armW, n: D },
      { t: 0, n: D },
    ];
  }
  const wing = W * 0.28;
  const courtN = D * 0.38;
  return [
    { t: 0, n: 0 },
    { t: W, n: 0 },
    { t: W, n: D },
    { t: W - wing, n: D },
    { t: W - wing, n: courtN },
    { t: wing, n: courtN },
    { t: wing, n: D },
    { t: 0, n: D },
  ];
}

function localToWorld(
  local: { t: number; n: number }[],
  frame: Frame,
  t0: number,
  n0: number,
): Pt[] {
  return local.map((p) => fromTN(t0 + p.t, n0 + p.n, frame.origin, frame.T, frame.N));
}

export function bboxOf(pts: Pt[], frame: Frame): { w: number; d: number; t0: number; n0: number } {
  const tn = pts.map((p) => toTN(p, frame.origin, frame.T, frame.N));
  const ts = tn.map((p) => p.t);
  const ns = tn.map((p) => p.n);
  const t0 = Math.min(...ts);
  const n0 = Math.min(...ns);
  return { w: Math.max(...ts) - t0, d: Math.max(...ns) - n0, t0, n0 };
}

function defaultSize(id: SilhouetteId, targetArea: number, frame: Frame): { w: number; d: number } {
  const wAvail = Math.max(frame.tMax - frame.tMin, 6);
  const dAvail = Math.max(frame.nMax - frame.nMin, 6);
  const fill = id === 'compacta' ? 1 : id === 'ele' ? 0.64 : 0.78;
  const area = Math.min(targetArea, (wAvail * 0.9 * dAvail * 0.9) * fill);
  const aspect = id === 'compacta' ? 1.55 : id === 'ele' ? 1.7 : 1.45;
  let w = Math.min(wAvail * 0.88, Math.max(7, Math.sqrt((area / fill) * aspect)));
  let d = area / fill / w;
  if (d > dAvail * 0.88) {
    d = dAvail * 0.88;
    w = Math.min(area / fill / d, wAvail * 0.88);
  }
  if (Math.abs(w - d) < 0.8) w = d * aspect;
  return { w, d };
}

export function offsetFromHuella(
  huella: Pt[],
  frame: Frame,
  w: number,
  d: number,
): { dt: number; dn: number } {
  const box = bboxOf(huella, frame);
  const defaultT0 = (frame.tMin + frame.tMax) / 2 - w / 2;
  const defaultN0 = frame.nMin + Math.min(0.35, (frame.nMax - frame.nMin) * 0.04);
  return { dt: box.t0 - defaultT0, dn: box.n0 - defaultN0 };
}

export function placeSilhouette(
  id: SilhouetteId,
  w: number,
  d: number,
  frame: Frame,
  zona: Pt[],
  offset: { dt: number; dn: number } = { dt: 0, dn: 0 },
): Pt[] {
  const local = silhouetteLocal(id, w, d);
  const t0 = (frame.tMin + frame.tMax) / 2 - w / 2 + offset.dt;
  const n0 = frame.nMin + Math.min(0.35, (frame.nMax - frame.nMin) * 0.04) + offset.dn;
  let pts = localToWorld(local, frame, t0, n0);
  if (polyInside(pts, zona)) return pts;
  for (const s of [0.96, 0.9, 0.82, 0.74, 0.65, 0.55]) {
    const cand = localToWorld(silhouetteLocal(id, w * s, d * s), frame, t0 + (w * (1 - s)) / 2, n0);
    if (polyInside(cand, zona)) return cand;
  }
  return pts;
}

export function translateClamped(poly: Pt[], dx: number, dy: number, zona: Pt[]): Pt[] {
  if (poly.length < 3) return poly;
  const moved = poly.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  if (polyInside(moved, zona)) return moved;
  let lo = 0;
  let hi = 1;
  let best = poly;
  for (let k = 0; k < 16; k++) {
    const m = (lo + hi) / 2;
    const cand = poly.map((p) => ({ x: p.x + dx * m, y: p.y + dy * m }));
    if (polyInside(cand, zona)) {
      best = cand;
      lo = m;
    } else {
      hi = m;
    }
  }
  return best;
}

export function minDistToEdge(poly: Pt[], a: Pt, b: Pt): number {
  if (!poly.length) return 0;
  return Math.min(...poly.map((p) => distToSegment(p, a, b)));
}

export function effectiveRetiros(
  xy: Pt[],
  huella: Pt[],
  frente: number,
  frente2: number | null,
): EffectiveRetiros | null {
  if (xy.length < 3 || huella.length < 3 || frente < 0) return null;
  const n = xy.length;
  const back = n === 4 ? (frente + 2) % 4 : (() => {
    const fm = midpoint(xy[frente], xy[(frente + 1) % n]);
    let bi = 0;
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (i === frente || i === frente2) continue;
      const d = dist(fm, midpoint(xy[i], xy[(i + 1) % n]));
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    return bi;
  })();
  const sides = [...Array(n).keys()].filter((i) => i !== frente && i !== frente2 && i !== back);
  const dEdge = (i: number) => minDistToEdge(huella, xy[i], xy[(i + 1) % n]);
  return {
    frontal: dEdge(frente),
    posterior: dEdge(back),
    lateralA: sides[0] != null ? dEdge(sides[0]) : 0,
    lateralB: sides[1] != null ? dEdge(sides[1]) : sides[0] != null ? dEdge(sides[0]) : 0,
  };
}

export function buildProposals(params: {
  xy: Pt[];
  zona: Pt[];
  frente: number;
  targetArea: number;
}): SilhouetteProposal[] {
  const frame = makeFrame(params.xy, params.zona, params.frente);
  if (!frame) return [];
  return (['compacta', 'ele', 'patio'] as SilhouetteId[]).map((id) => {
    const { w, d } = defaultSize(id, params.targetArea, frame);
    const points = placeSilhouette(id, w, d, frame, params.zona);
    const box = bboxOf(points, frame);
    return {
      id,
      label: SILHOUETTE_LABEL[id],
      points,
      area: polygonAreaM2(points),
      anchoM: box.w,
      fondoM: box.d,
    };
  });
}

export function lotOverlay(params: {
  xy: Pt[];
  frente: number | null;
  frente2: number | null;
  frontal: number;
  lateral: number;
  posterior: number;
}): { zona: Pt[]; streetBands: Pt[][]; zonaArea: number; setbacks: number[] } {
  const { xy, frente } = params;
  if (xy.length < 3 || frente == null) {
    return { zona: [], streetBands: [], zonaArea: 0, setbacks: [] };
  }
  const setbacks = edgeSetbacks(
    xy.length,
    xy,
    frente,
    params.frente2,
    params.frontal,
    params.lateral,
    params.posterior,
  );
  const zona = zonaEdificable(xy, setbacks);
  const span = Math.max(...xy.map((p) => p.x), 1) - Math.min(...xy.map((p) => p.x), 0);
  const bandW = Math.max(2.2, span * 0.06);
  const streetBands: Pt[][] = [streetBand(xy, frente, bandW)];
  if (params.frente2 != null) streetBands.push(streetBand(xy, params.frente2, bandW));
  return { zona, streetBands, zonaArea: polygonAreaM2(zona), setbacks };
}

export function buildSketch(params: {
  xy: Pt[];
  frente: number | null;
  frente2: number | null;
  frontal: number;
  lateral: number;
  posterior: number;
  program: LoteProgram;
  loteArea: number;
  huella?: Pt[];
}): LoteSketch {
  const empty: LoteSketch = {
    zona: [],
    huella: [],
    streetBands: [],
    fits: false,
    zonaArea: 0,
    huellaArea: 0,
    anchoM: 0,
    fondoM: 0,
    efectivos: null,
  };
  const overlay = lotOverlay(params);
  if (!overlay.zona.length || params.frente == null) return { ...empty, streetBands: overlay.streetBands };
  const frame = makeFrame(params.xy, overlay.zona, params.frente);
  const huella = params.huella ?? [];
  const huellaArea = polygonAreaM2(huella);
  const box = frame && huella.length ? bboxOf(huella, frame) : { w: 0, d: 0, t0: 0, n0: 0 };
  return {
    zona: overlay.zona,
    huella,
    streetBands: overlay.streetBands,
    fits: huella.length ? polyInside(huella, overlay.zona) : false,
    zonaArea: overlay.zonaArea,
    huellaArea,
    anchoM: box.w,
    fondoM: box.d,
    efectivos:
      huella.length && params.frente != null
        ? effectiveRetiros(params.xy, huella, params.frente, params.frente2)
        : null,
  };
}

export function polyPath(pts: Pt[], flipY = true): string {
  if (!pts.length) return '';
  const y = (v: number) => (flipY ? -v : v);
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${y(p.y)}`).join(' ') + ' Z';
}
