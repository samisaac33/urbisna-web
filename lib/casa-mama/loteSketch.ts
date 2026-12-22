import { polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';

export type Pt = { x: number; y: number };

export type SketchRoom = {
  id: string;
  label: string;
  points: Pt[];
  fill: string;
};

export type LoteSketch = {
  zona: Pt[];
  huella: Pt[];
  rooms: SketchRoom[];
  streetBands: Pt[][];
  fits: boolean;
  zonaArea: number;
  huellaArea: number;
  cos: number;
  cus: number;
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

/** Normal unitario hacia el interior del polígono. */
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

/** Retiro por arista: frente, opuesto = posterior, resto = lateral. */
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

function rectCorners(origin: Pt, T: Pt, N: Pt, t0: number, n0: number, w: number, d: number): Pt[] {
  return [
    fromTN(t0, n0, origin, T, N),
    fromTN(t0 + w, n0, origin, T, N),
    fromTN(t0 + w, n0 + d, origin, T, N),
    fromTN(t0, n0 + d, origin, T, N),
  ];
}

function fromTN(t: number, n: number, origin: Pt, T: Pt, N: Pt): Pt {
  return { x: origin.x + t * T.x + n * N.x, y: origin.y + t * T.y + n * N.y };
}

function toTN(p: Pt, origin: Pt, T: Pt, N: Pt): { t: number; n: number } {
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

function placeHuella(zona: Pt[], xy: Pt[], frente: number, targetArea: number): { huella: Pt[]; fits: boolean } {
  if (zona.length < 3) return { huella: [], fits: false };
  const a = xy[frente];
  const b = xy[(frente + 1) % xy.length];
  const T = unit(a, b);
  const N = inwardNormal(a, b, isCcw(xy));
  const origin = a;
  const tn = zona.map((p) => toTN(p, origin, T, N));
  const tMin = Math.min(...tn.map((p) => p.t));
  const tMax = Math.max(...tn.map((p) => p.t));
  const nMin = Math.min(...tn.map((p) => p.n));
  const nMax = Math.max(...tn.map((p) => p.n));
  const wAvail = Math.max(tMax - tMin, 0.5);
  const dAvail = Math.max(nMax - nMin, 0.5);
  const zonaA = polygonAreaM2(zona);
  let area = Math.min(targetArea, zonaA * 0.92);
  if (area < 8) return { huella: [], fits: false };

  let width = Math.min(wAvail * 0.9, Math.max(6, Math.sqrt(area * 1.5)));
  let depth = area / width;
  if (depth > dAvail * 0.9) {
    depth = dAvail * 0.9;
    width = Math.min(area / depth, wAvail * 0.9);
  }
  if (width > wAvail * 0.9) {
    width = wAvail * 0.9;
    depth = Math.min(area / width, dAvail * 0.9);
  }

  const t0 = (tMin + tMax) / 2 - width / 2;
  const n0 = nMin + Math.min(0.25, dAvail * 0.04);

  const tryRect = (w: number, d: number, tt: number, nn: number) =>
    rectCorners(origin, T, N, tt, nn, w, d);

  let huella = tryRect(width, depth, t0, n0);
  const cornersOk = (pts: Pt[]) => pts.every((p) => pointInPoly(p, zona));
  if (!cornersOk(huella)) {
    for (const scale of [0.92, 0.84, 0.75, 0.65, 0.55]) {
      const w = width * scale;
      const d = depth * scale;
      const tt = (tMin + tMax) / 2 - w / 2;
      const cand = tryRect(w, d, tt, n0);
      if (cornersOk(cand)) {
        huella = cand;
        break;
      }
    }
  }
  const fits = cornersOk(huella) && polygonAreaM2(huella) >= Math.min(targetArea, zonaA) * 0.85;
  return { huella, fits };
}

type Band = { id: string; label: string; fill: string; weight: number };

function roomBands(program: LoteProgram): Band[] {
  const beds: Band[] = [];
  for (let i = 0; i < program.habitaciones; i++) {
    beds.push({
      id: `d${i + 1}`,
      label: i === 0 && program.dormPrincipalEnsuite ? 'Dorm. princ.' : `Dorm. ${i + 1}`,
      fill: 'rgba(99,102,241,0.45)',
      weight: i === 0 ? 1.3 : 1,
    });
  }
  const baths: Band[] = [];
  for (let i = 0; i < program.banos; i++) {
    baths.push({
      id: `b${i + 1}`,
      label: i === 0 && program.dormPrincipalEnsuite ? 'Baño princ.' : `Baño ${i + 1}`,
      fill: 'rgba(45,212,191,0.4)',
      weight: 0.45,
    });
  }
  const social: Band[] = [
    {
      id: 'estar',
      label: program.salaComedorUnidos ? 'Estar-comedor' : 'Estar',
      fill: 'rgba(34,211,238,0.38)',
      weight: 1.6,
    },
  ];
  if (!program.salaComedorUnidos) {
    social.push({ id: 'comedor', label: 'Comedor', fill: 'rgba(56,189,248,0.35)', weight: 0.9 });
  }
  social.push({
    id: 'cocina',
    label: program.cocina === 'abierta' ? 'Cocina abi.' : 'Cocina',
    fill: 'rgba(251,191,36,0.4)',
    weight: 0.9,
  });
  if (program.estudio) {
    social.push({ id: 'estudio', label: 'Estudio', fill: 'rgba(167,139,250,0.4)', weight: 0.7 });
  }
  if (program.lavanderia) {
    social.push({ id: 'lav', label: 'Lavand.', fill: 'rgba(148,163,184,0.4)', weight: 0.35 });
  }
  return [...social, ...beds, ...baths];
}

function splitRect(
  origin: Pt,
  T: Pt,
  N: Pt,
  t0: number,
  n0: number,
  w: number,
  d: number,
  items: Band[],
  vertical: boolean,
): SketchRoom[] {
  const total = items.reduce((s, it) => s + it.weight, 0) || 1;
  let acc = 0;
  return items.map((it) => {
    const frac = it.weight / total;
    const points = vertical
      ? rectCorners(origin, T, N, t0 + w * acc, n0, w * frac, d)
      : rectCorners(origin, T, N, t0, n0 + d * acc, w, d * frac);
    acc += frac;
    return { id: it.id, label: it.label, points, fill: it.fill };
  });
}

function layoutRooms(huella: Pt[], xy: Pt[], frente: number, program: LoteProgram): SketchRoom[] {
  if (huella.length < 4) return [];
  const a = xy[frente];
  const b = xy[(frente + 1) % xy.length];
  const T = unit(a, b);
  const N = inwardNormal(a, b, isCcw(xy));
  const tn = huella.map((p) => toTN(p, a, T, N));
  const tMin = Math.min(...tn.map((p) => p.t));
  const tMax = Math.max(...tn.map((p) => p.t));
  const nMin = Math.min(...tn.map((p) => p.n));
  const nMax = Math.max(...tn.map((p) => p.n));
  const w = tMax - tMin;
  const depth = nMax - nMin;
  if (w < 1 || depth < 1) return [];

  const rooms: SketchRoom[] = [];
  let tLive = tMin;
  let wLive = w;
  let nLive = nMin;
  let dLive = depth;

  if (program.garaje !== 'no') {
    const gw = Math.min(program.garaje === '2' ? 6 : 3.2, w * 0.42);
    const gd = Math.min(5.5, depth * 0.48);
    rooms.push({
      id: 'garaje',
      label: program.garajeTipo === 'abierto' ? 'Estac.' : 'Garaje',
      points: rectCorners(a, T, N, tMin, nMin, gw, gd),
      fill: 'rgba(71,85,105,0.55)',
    });
    tLive = tMin + gw;
    wLive = w - gw;
  }

  const bands = roomBands(program);
  const socialIds = new Set(['estar', 'comedor', 'cocina', 'estudio', 'lav']);
  const social = bands.filter((b) => socialIds.has(b.id));
  const privateR = bands.filter((b) => !socialIds.has(b.id));

  const frontDepth = Math.min(dLive * 0.42, Math.max(3.2, dLive * 0.35));
  rooms.push(...splitRect(a, T, N, tLive, nLive, wLive, frontDepth, social, true));
  rooms.push(
    ...splitRect(a, T, N, tMin, nLive + frontDepth, w, dLive - frontDepth, privateR, true),
  );
  return rooms;
}

function streetBand(xy: Pt[], i: number, widthM: number): Pt[] {
  const a = xy[i];
  const b = xy[(i + 1) % xy.length];
  const n = inwardNormal(a, b, isCcw(xy));
  const ox = -n.x * widthM;
  const oy = -n.y * widthM;
  return [a, b, { x: b.x + ox, y: b.y + oy }, { x: a.x + ox, y: a.y + oy }];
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
}): LoteSketch {
  const empty: LoteSketch = {
    zona: [],
    huella: [],
    rooms: [],
    streetBands: [],
    fits: false,
    zonaArea: 0,
    huellaArea: 0,
    cos: 0,
    cus: 0,
  };
  const { xy, frente, program, loteArea } = params;
  if (xy.length < 3) return empty;

  const setbacks = edgeSetbacks(
    xy.length,
    xy,
    frente,
    params.frente2,
    params.frontal,
    params.lateral,
    params.posterior,
  );
  const zona = frente == null ? [] : zonaEdificable(xy, setbacks);
  const zonaArea = polygonAreaM2(zona);
  const streets: Pt[][] = [];
  const span = Math.max(...xy.map((p) => p.x), 1) - Math.min(...xy.map((p) => p.x), 0);
  const bandW = Math.max(2.2, span * 0.06);
  if (frente != null) streets.push(streetBand(xy, frente, bandW));
  if (params.frente2 != null) streets.push(streetBand(xy, params.frente2, bandW));

  const targetFoot = program.areaConstruccionM2 / Math.max(1, program.pisos);
  let huella: Pt[] = [];
  let rooms: SketchRoom[] = [];
  let fits = false;
  if (frente != null && zona.length >= 3) {
    const placed = placeHuella(zona, xy, frente, targetFoot);
    huella = placed.huella;
    fits = placed.fits;
    rooms = layoutRooms(huella, xy, frente, program);
  }
  const huellaArea = polygonAreaM2(huella);
  const cos = loteArea > 0 ? huellaArea / loteArea : 0;
  const cus = loteArea > 0 ? program.areaConstruccionM2 / loteArea : 0;
  return { zona, huella, rooms, streetBands: streets, fits, zonaArea, huellaArea, cos, cus };
}

export function polyPath(pts: Pt[], flipY = true): string {
  if (!pts.length) return '';
  const y = (v: number) => (flipY ? -v : v);
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${y(p.y)}`).join(' ') + ' Z';
}
