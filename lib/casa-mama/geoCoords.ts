/** Parseo de coordenadas GPS (DMS Ecuador o decimal) → polígono local en metros. */

export type LatLon = { lat: number; lon: number };

const HEM: Record<string, 1 | -1> = {
  N: 1,
  n: 1,
  S: -1,
  s: -1,
  E: 1,
  e: 1,
  O: -1,
  o: -1,
  W: -1,
  w: -1,
};

const DMS_ONE =
  /(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NnSsEeOoWw])/g;

export function dmsToDecimal(deg: number, min: number, sec: number, hemi: string): number {
  const sign = HEM[hemi] ?? 1;
  return sign * (Math.abs(deg) + min / 60 + sec / 3600);
}

/** Extrae todos los puntos DMS de un texto (lat/lon intercalados o un par por línea). */
export function parseDmsAll(raw: string): LatLon[] {
  const hits: { value: number; hemi: string }[] = [];
  const re = new RegExp(DMS_ONE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    hits.push({
      value: dmsToDecimal(Number(m[1]), Number(m[2]), Number(m[3]), m[4]),
      hemi: m[4],
    });
  }
  const out: LatLon[] = [];
  for (let i = 0; i < hits.length - 1; i++) {
    const a = hits[i];
    const b = hits[i + 1];
    const aLat = /[NnSs]/.test(a.hemi);
    const bLon = /[EeOoWw]/.test(b.hemi);
    if (aLat && bLon) {
      out.push({ lat: a.value, lon: b.value });
      i++;
    }
  }
  return out;
}

export function parseCoordLine(raw: string): LatLon | null {
  const t = raw.trim();
  if (!t) return null;
  const dms = parseDmsAll(t);
  if (dms.length >= 1) return dms[0];

  const dec =
    /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(t) ||
    /^\s*(-?\d+(?:\.\d+)?)\s*([NnSs])\s*[,;\s]+\s*(-?\d+(?:\.\d+)?)\s*([EeOoWw])\s*$/.exec(t);
  if (dec && dec.length === 3) {
    const lat = Number(dec[1]);
    const lon = Number(dec[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  }
  if (dec && dec.length === 5) {
    return {
      lat: dmsToDecimal(Math.abs(Number(dec[1])), 0, 0, dec[2]),
      lon: dmsToDecimal(Math.abs(Number(dec[3])), 0, 0, dec[4]),
    };
  }
  return null;
}

/** Proyección local equirectangular: origen en el primer vértice, X este, Y norte (m). */
export function toLocalMeters(points: LatLon[]): { x: number; y: number }[] {
  if (!points.length) return [];
  const lat0 = (points[0].lat * Math.PI) / 180;
  const mPerDegLat = 111_132.0;
  const mPerDegLon = 111_320.0 * Math.cos(lat0);
  return points.map((p) => ({
    x: (p.lon - points[0].lon) * mPerDegLon,
    y: (p.lat - points[0].lat) * mPerDegLat,
  }));
}

export function polygonAreaM2(xy: { x: number; y: number }[]): number {
  const n = xy.length;
  if (n < 3) return 0;
  let a = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(a) / 2;
}

export function edgeLengthsM(xy: { x: number; y: number }[]): number[] {
  const n = xy.length;
  if (n < 2) return [];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push(Math.hypot(xy[j].x - xy[i].x, xy[j].y - xy[i].y));
  }
  return out;
}

export function isValidPolygon(xy: { x: number; y: number }[]): boolean {
  return xy.length >= 3 && polygonAreaM2(xy) > 5;
}
