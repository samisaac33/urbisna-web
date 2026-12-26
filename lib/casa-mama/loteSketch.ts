import { polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';

export type Pt = { x: number; y: number };

export type SilhouetteId = 'compacta' | 'ele' | 'ele_izq' | 'ele_der' | 'patio' | 'ce' | 'barra';

export const SILHOUETTE_IDS: SilhouetteId[] = [
  'compacta',
  'ele_izq',
  'ele_der',
  'patio',
  'ce',
  'barra',
];

export function canonicalSilhouette(id: SilhouetteId | string | null | undefined): SilhouetteId | null {
  if (!id) return null;
  if (id === 'ele') return 'ele_izq';
  if (SILHOUETTE_IDS.includes(id as SilhouetteId)) return id as SilhouetteId;
  return null;
}

export const SILHOUETTE_LABEL: Record<SilhouetteId, string> = {
  compacta: 'Compacta',
  ele: 'L izquierda',
  ele_izq: 'L izquierda',
  ele_der: 'L derecha',
  patio: 'Patio / U',
  ce: 'En C',
  barra: 'Barra',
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
  garaje: Pt[];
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
  garaje: Pt[];
};

export const GARAGE_STALL = { w1: 3.2, w2: 6, d: 5.2 } as const;

export type GarageSpec = {
  vehiculos: 1 | 2;
  cubierto: boolean;
  w: number;
  d: number;
};

export function garageSpec(program: Pick<LoteProgram, 'garaje' | 'garajeTipo'> | null | undefined): GarageSpec | null {
  if (!program || program.garaje === 'no' || program.garajeTipo === 'ninguno') return null;
  const vehiculos: 1 | 2 = program.garaje === '2' ? 2 : 1;
  return {
    vehiculos,
    cubierto: program.garajeTipo !== 'abierto',
    w: vehiculos === 2 ? GARAGE_STALL.w2 : GARAGE_STALL.w1,
    d: GARAGE_STALL.d,
  };
}

export function garageSide(id: SilhouetteId | null | undefined): 'izq' | 'der' {
  const t = canonicalSilhouette(id ?? null);
  if (t === 'ele_izq' || t === 'patio') return 'izq';
  return 'der';
}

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

function onPolyBoundary(p: Pt, poly: Pt[], tol = 0.12): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    if (distToSegment(p, poly[i], poly[(i + 1) % n]) <= tol) return true;
  }
  return false;
}

export function pointInsideOrOnEdge(p: Pt, poly: Pt[]): boolean {
  return pointInPoly(p, poly) || onPolyBoundary(p, poly);
}

export function polyInside(pts: Pt[], zona: Pt[]): boolean {
  return pts.length >= 3 && pts.every((p) => pointInsideOrOnEdge(p, zona));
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

const MIN_WING = 4;
const MIN_COURT = 3;

/** Parte (ala/barra) ≥ mín. si cabe; si no, se encoge y las reglas lo marcan. */
function sizedPart(total: number, prefer: number, minPart: number, minRemain: number, parts: number): number {
  const maxPart = Math.max(0.8, (total - minRemain) / parts);
  return Math.min(Math.max(minPart, prefer), maxPart);
}

export function minFootprint(id: SilhouetteId, garage: GarageSpec | null = null): { w: number; d: number } {
  const t = canonicalSilhouette(id) ?? id;
  let w = MIN_WING;
  let d = MIN_WING;
  if (t === 'patio') {
    w = MIN_WING * 2 + MIN_COURT;
    d = MIN_WING + MIN_COURT;
  } else if (t === 'ce') {
    w = MIN_WING + MIN_COURT;
    d = MIN_WING * 2 + MIN_COURT;
  } else if (t === 'ele_izq' || t === 'ele_der') {
    w = MIN_WING * 2;
    d = MIN_WING * 2;
  }
  if (garage) {
    w = Math.max(w, garage.w);
    if (garage.cubierto) {
      if (t === 'ele_izq' || t === 'ele_der') d = Math.max(d, garage.d + MIN_WING);
      else if (t === 'patio' || t === 'ce') d = Math.max(d, garage.d + MIN_COURT);
      else d = Math.max(d, garage.d);
    }
  }
  return { w, d };
}

/** Contorno local (t,n) en [0,w]×[0,d]. Alas ≥ 4 m y huecos ≥ 3 m cuando el tamaño lo permite. */
export function silhouetteLocal(
  id: SilhouetteId,
  w: number,
  d: number,
  garage: GarageSpec | null = null,
): { t: number; n: number }[] {
  const W = Math.max(w, 2);
  const D = Math.max(d, 2);
  const t = canonicalSilhouette(id) ?? id;
  const barMin = garage?.cubierto ? garage.d : MIN_WING;

  if (t === 'compacta' || t === 'barra') {
    return [
      { t: 0, n: 0 },
      { t: W, n: 0 },
      { t: W, n: D },
      { t: 0, n: D },
    ];
  }

  if (t === 'ele_izq' || t === 'ele_der') {
    const stem = sizedPart(W, W * 0.38, MIN_WING, MIN_WING, 1);
    const bar = sizedPart(D, Math.max(barMin, D * 0.4), barMin, MIN_WING, 1);
    if (t === 'ele_der') {
      return [
        { t: 0, n: 0 },
        { t: W, n: 0 },
        { t: W, n: D },
        { t: W - stem, n: D },
        { t: W - stem, n: bar },
        { t: 0, n: bar },
      ];
    }
    return [
      { t: 0, n: 0 },
      { t: W, n: 0 },
      { t: W, n: bar },
      { t: stem, n: bar },
      { t: stem, n: D },
      { t: 0, n: D },
    ];
  }

  if (t === 'ce') {
    const stem = sizedPart(W, MIN_WING, MIN_WING, MIN_COURT, 1);
    const bar = sizedPart(D, barMin, barMin, MIN_COURT, 2);
    return [
      { t: 0, n: 0 },
      { t: W, n: 0 },
      { t: W, n: bar },
      { t: stem, n: bar },
      { t: stem, n: D - bar },
      { t: W, n: D - bar },
      { t: W, n: D },
      { t: 0, n: D },
    ];
  }

  const wing = sizedPart(W, Math.max(MIN_WING, W * 0.28), MIN_WING, MIN_COURT, 2);
  const bar = sizedPart(D, Math.max(barMin, D * 0.38), barMin, MIN_COURT, 1);
  return [
    { t: 0, n: 0 },
    { t: W, n: 0 },
    { t: W, n: D },
    { t: W - wing, n: D },
    { t: W - wing, n: bar },
    { t: wing, n: bar },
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

function fillOf(id: SilhouetteId): number {
  const t = canonicalSilhouette(id) ?? id;
  if (t === 'compacta' || t === 'barra') return 1;
  if (t === 'ele_izq' || t === 'ele_der') return 0.64;
  if (t === 'ce') return 0.72;
  return 0.78;
}

function defaultSize(
  id: SilhouetteId,
  targetArea: number,
  frame: Frame,
  garage: GarageSpec | null = null,
): { w: number; d: number } {
  const t = canonicalSilhouette(id) ?? id;
  const min = minFootprint(t, garage);
  const wAvail = Math.max(frame.tMax - frame.tMin, min.w);
  const dAvail = Math.max(frame.nMax - frame.nMin, min.d);
  const fill = fillOf(t);
  const area = Math.min(targetArea, Math.max(min.w * min.d * fill, wAvail * 0.92 * dAvail * 0.92 * fill));
  const aspect = t === 'barra' ? 2.1 : t === 'compacta' ? 1.55 : t === 'ce' ? 1.35 : 1.55;
  let w = Math.min(wAvail - 0.12, Math.max(min.w, Math.sqrt((area / fill) * aspect)));
  let d = area / fill / w;
  if (t === 'barra') d = Math.min(8, Math.max(min.d, Math.min(d, 12)));
  if (t === 'compacta') d = Math.min(d, 12);
  w = Math.max(min.w, area / fill / d);
  if (d > dAvail - 0.12) {
    d = Math.max(min.d, dAvail - 0.12);
    w = Math.min(area / fill / d, wAvail - 0.12);
  }
  if (w > wAvail - 0.12) {
    w = Math.max(min.w, wAvail - 0.12);
    d = Math.min(area / fill / w, dAvail - 0.12);
  }
  w = Math.max(2, Math.min(w, wAvail - 0.08));
  d = Math.max(2, Math.min(d, dAvail - 0.08));
  if (t !== 'barra' && t !== 'ce' && Math.abs(w - d) < 0.8) w = Math.min(d * aspect, wAvail - 0.08);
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
  const off = { dt: box.t0 - defaultT0, dn: box.n0 - defaultN0 };
  const spanT = Math.max(frame.tMax - frame.tMin, 1);
  const spanN = Math.max(frame.nMax - frame.nMin, 1);
  if (Math.abs(off.dt) > spanT * 1.05 || Math.abs(off.dn) > spanN * 1.05) {
    return { dt: 0, dn: 0 };
  }
  return off;
}

export function reshapeHuellaForProgram(params: {
  silhouette: SilhouetteId;
  targetArea: number;
  frame: Frame;
  zona: Pt[];
  program: Pick<LoteProgram, 'garaje' | 'garajeTipo'>;
  previousHuella?: Pt[];
  previousAncho?: number;
  previousFondo?: number;
}): { points: Pt[]; anchoM: number; fondoM: number } {
  const spec = garageSpec(params.program);
  const keepPrev =
    params.previousHuella &&
    params.previousHuella.length >= 3 &&
    polyInside(params.previousHuella, params.zona);
  const off = keepPrev
    ? offsetFromHuella(
        params.previousHuella!,
        params.frame,
        params.previousAncho && params.previousAncho > 0 ? params.previousAncho : 1,
        params.previousFondo && params.previousFondo > 0 ? params.previousFondo : 1,
      )
    : { dt: 0, dn: 0 };
  const { w, d } = defaultSize(params.silhouette, params.targetArea, params.frame, spec);
  const points = placeSilhouette(
    params.silhouette,
    w,
    d,
    params.frame,
    params.zona,
    off,
    spec,
  );
  const box = bboxOf(points, params.frame);
  return { points, anchoM: box.w, fondoM: box.d };
}

export function placeSilhouette(
  id: SilhouetteId,
  w: number,
  d: number,
  frame: Frame,
  zona: Pt[],
  offset: { dt: number; dn: number } = { dt: 0, dn: 0 },
  garage: GarageSpec | null = null,
): Pt[] {
  const local = silhouetteLocal(id, w, d, garage);
  const placeAt = (pw: number, pd: number, off: { dt: number; dn: number }): Pt[] => {
    const loc = silhouetteLocal(id, pw, pd, garage);
    const t0 = (frame.tMin + frame.tMax) / 2 - pw / 2 + off.dt;
    const nInset = Math.min(0.35, (frame.nMax - frame.nMin) * 0.04);
    let n0 = frame.nMin + nInset + off.dn;
    if (garage && !garage.cubierto) {
      n0 = Math.max(n0, frame.nMin + garage.d + off.dn);
    }
    return localToWorld(loc, frame, t0, n0);
  };

  const tryOffsets = (
    off: { dt: number; dn: number },
    pw: number,
    pd: number,
  ): Pt[] | null => {
    const direct = placeAt(pw, pd, off);
    if (polyInside(direct, zona)) return direct;
    const min = minFootprint(id, garage);
    const minS = Math.min(1, Math.max(min.w / pw, min.d / pd, 0.55));
    for (const s of [0.96, 0.9, 0.82, 0.74, minS]) {
      if (s < minS - 1e-6) continue;
      const shrink = placeAt(pw * s, pd * s, {
        dt: off.dt + (pw * (1 - s)) / 2,
        dn: off.dn,
      });
      if (polyInside(shrink, zona)) return shrink;
    }
    const spanN = Math.max(0, frame.nMax - frame.nMin - pd);
    const spanT = Math.max(0, frame.tMax - frame.tMin - pw);
    for (let step = 0; step <= spanN; step += 0.6) {
      const cand = placeAt(pw, pd, { dt: off.dt, dn: off.dn + step });
      if (polyInside(cand, zona)) return cand;
    }
    for (let st = 0; st <= spanT; st += 0.6) {
      const cand = placeAt(pw, pd, { dt: off.dt + st - spanT / 2, dn: off.dn });
      if (polyInside(cand, zona)) return cand;
    }
    return null;
  };

  for (const off of [offset, { dt: 0, dn: 0 }]) {
    const placed = tryOffsets(off, w, d);
    if (placed) return placed;
  }

  const min = minFootprint(id, garage);
  for (let scale = 1; scale >= 0.52; scale -= 0.04) {
    const pw = w * scale;
    const pd = d * scale;
    if (pw < min.w - 0.05 || pd < min.d - 0.05) break;
    const loc = silhouetteLocal(id, pw, pd, garage);
  const padT = 0.15;
  const padN = garage && !garage.cubierto ? garage.d : 0.15;
    const tStart = frame.tMin + padT;
    const tEnd = Math.max(tStart, frame.tMax - pw - padT);
    const nStart = frame.nMin + padN;
    const nEnd = Math.max(nStart, frame.nMax - pd - 0.15);
    for (let t0 = tStart; t0 <= tEnd + 1e-6; t0 += 0.55) {
      for (let n0 = nStart; n0 <= nEnd + 1e-6; n0 += 0.55) {
        const pts = localToWorld(loc, frame, t0, n0);
        if (polyInside(pts, zona)) return pts;
      }
    }
  }

  return placeAt(w, d, { dt: 0, dn: 0 });
}

export function garagePolygon(params: {
  huella: Pt[];
  frame: Frame;
  spec: GarageSpec;
  tipo: SilhouetteId | null;
}): Pt[] {
  const box = bboxOf(params.huella, params.frame);
  const gw = Math.min(params.spec.w, Math.max(box.w, params.spec.w));
  const gd = params.spec.d;
  const side = garageSide(params.tipo);
  const t0 = side === 'izq' ? box.t0 : box.t0 + Math.max(0, box.w - gw);
  const n0 = params.spec.cubierto ? box.n0 : Math.max(0, box.n0 - gd);
  const rect = [
    { t: 0, n: 0 },
    { t: gw, n: 0 },
    { t: gw, n: gd },
    { t: 0, n: gd },
  ];
  return localToWorld(rect, params.frame, t0, n0);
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
  program?: Pick<LoteProgram, 'garaje' | 'garajeTipo'> | null;
}): SilhouetteProposal[] {
  const frame = makeFrame(params.xy, params.zona, params.frente);
  if (!frame) return [];
  const spec = garageSpec(params.program);
  return SILHOUETTE_IDS.map((id) => {
    const { w, d } = defaultSize(id, params.targetArea, frame, spec);
    const points = placeSilhouette(id, w, d, frame, params.zona, { dt: 0, dn: 0 }, spec);
    const box = bboxOf(points, frame);
    const garaje = spec ? garagePolygon({ huella: points, frame, spec, tipo: id }) : [];
    return {
      id,
      label: SILHOUETTE_LABEL[id],
      points,
      area: polygonAreaM2(points),
      anchoM: box.w,
      fondoM: box.d,
      garaje,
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
  silhouette?: SilhouetteId | null;
}): LoteSketch {
  const empty: LoteSketch = {
    zona: [],
    huella: [],
    garaje: [],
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
  const spec = garageSpec(params.program);
  const garaje =
    spec && frame && huella.length >= 3
      ? garagePolygon({
          huella,
          frame,
          spec,
          tipo: params.silhouette ?? null,
        })
      : [];
  return {
    zona: overlay.zona,
    huella,
    garaje,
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
