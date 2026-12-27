/** Geometría cliente para vectorización asistida (snap, vínculos, validación, calibración). */

import type { VectorProposal, VectorRoom } from '@/lib/casa-mama/vectorAssist';

export const VECTOR_GRID_M = 0.05;
export const VERTEX_LINK_EPS_M = 0.08;
export const COVERAGE_TARGET = 0.88;
export const VALIDATION_CELL_M = 0.2;

export type VectorFrameCalibration = {
  /** Puntos en imagen normalizada (0–1), origen arriba-izquierda. */
  imageA: [number, number];
  localA: [number, number];
  imageB: [number, number];
  localB: [number, number];
};

export type VectorValidationIssue = {
  nivel: 'error' | 'warn';
  code: string;
  message: string;
};

export type VectorValidationResult = {
  ok: boolean;
  issues: VectorValidationIssue[];
  stats: {
    coverage: number;
    overlapM2: number;
    gapM2: number;
    frameM2: number;
  };
};

export function snapMeters(v: number, gridM = VECTOR_GRID_M): number {
  if (gridM <= 0) return Math.round(v * 1000) / 1000;
  return Math.round(v / gridM) * gridM;
}

export function clampLocalPoint(
  x: number,
  y: number,
  W: number,
  D: number,
): [number, number] {
  return [
    Math.max(0, Math.min(W, Math.round(x * 1000) / 1000)),
    Math.max(0, Math.min(D, Math.round(y * 1000) / 1000)),
  ];
}

export function finalizeDragPoint(
  x: number,
  y: number,
  W: number,
  D: number,
  gridM = VECTOR_GRID_M,
): [number, number] {
  const sx = snapMeters(x, gridM);
  const sy = snapMeters(y, gridM);
  return clampLocalPoint(sx, sy, W, D);
}

/** Similaridad: coordenadas de imagen normalizadas → marco local (y hacia arriba). */
export function imageNormToLocal(
  u: number,
  v: number,
  cal: VectorFrameCalibration,
): [number, number] {
  const [u0, v0] = cal.imageA;
  const [u1, v1] = cal.imageB;
  const [x0, y0] = cal.localA;
  const [x1, y1] = cal.localB;
  const di = Math.hypot(u1 - u0, v1 - v0);
  const dl = Math.hypot(x1 - x0, y1 - y0);
  if (di < 1e-6 || dl < 1e-6) return [u * dl, (1 - v) * dl];
  const scale = dl / di;
  const ai = Math.atan2(v1 - v0, u1 - u0);
  const al = Math.atan2(y1 - y0, x1 - x0);
  const rot = al - ai;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const du = u - u0;
  const dv = v - v0;
  const rx = scale * (du * cos - dv * sin);
  const ry = scale * (du * sin + dv * cos);
  return [x0 + rx, y0 + ry];
}

export function applyCalibrationToProposal(
  proposal: VectorProposal,
  cal: VectorFrameCalibration,
  W: number,
  D: number,
): VectorProposal {
  const rooms = proposal.rooms.map((r) => {
    const verts = r.vertices_local_m.map(([x, y]) => {
      const u = x / W;
      const v = 1 - y / D;
      return imageNormToLocal(u, v, cal);
    });
    return { ...r, vertices_local_m: verts.map(([x, y]) => clampLocalPoint(x, y, W, D)) };
  });
  return { ...proposal, rooms };
}

export function collectLinkedVertexKeys(
  proposal: VectorProposal,
  roomId: string,
  vertexIndex: number,
  eps = VERTEX_LINK_EPS_M,
): string[] {
  const room = proposal.rooms.find((r) => r.id === roomId);
  if (!room || vertexIndex < 0 || vertexIndex >= room.vertices_local_m.length) return [];
  const [ax, ay] = room.vertices_local_m[vertexIndex];
  const keys: string[] = [];
  for (const r of proposal.rooms) {
    for (let i = 0; i < r.vertices_local_m.length; i++) {
      const [x, y] = r.vertices_local_m[i];
      if (Math.hypot(x - ax, y - ay) <= eps) keys.push(`${r.id}\0${i}`);
    }
  }
  return keys;
}

export function moveLinkedVertices(
  proposal: VectorProposal,
  linkKeys: string[],
  targetX: number,
  targetY: number,
  anchorX: number,
  anchorY: number,
  W: number,
  D: number,
  gridM = VECTOR_GRID_M,
  snap = true,
): VectorProposal {
  const [nx, ny] = snap
    ? finalizeDragPoint(targetX, targetY, W, D, gridM)
    : clampLocalPoint(targetX, targetY, W, D);
  const dx = nx - anchorX;
  const dy = ny - anchorY;
  const touched = new Set(linkKeys);
  const rooms = proposal.rooms.map((r) => {
    const verts = r.vertices_local_m.map((p, i) => {
      const key = `${r.id}\0${i}`;
      if (!touched.has(key)) return p;
      return clampLocalPoint(p[0] + dx, p[1] + dy, W, D);
    });
    return { ...r, vertices_local_m: verts, confidence: 'alta' as const };
  });
  return { ...proposal, rooms };
}

function pointInRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function ringArea(ring: [number, number][]): number {
  if (ring.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function ringSelfIntersects(ring: [number, number][]): boolean {
  const n = ring.length;
  if (n < 4) return false;
  const segIntersect = (
    a: [number, number],
    b: [number, number],
    c: [number, number],
    d: [number, number],
  ) => {
    const cross = (p: [number, number], q: [number, number], r: [number, number]) =>
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const o1 = cross(a, b, c);
    const o2 = cross(a, b, d);
    const o3 = cross(c, d, a);
    const o4 = cross(c, d, b);
    if (o1 === 0 && o2 === 0 && o3 === 0 && o4 === 0) return false;
    return o1 * o2 < 0 && o3 * o4 < 0;
  };
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (j === n - 1 && i === 0) continue;
      const c = ring[j];
      const d = ring[(j + 1) % n];
      if (segIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function validateVectorProposal(
  proposal: VectorProposal,
  W: number,
  D: number,
): VectorValidationResult {
  const issues: VectorValidationIssue[] = [];
  const frameM2 = W * D;
  const rooms = proposal.rooms.filter((r) => r.vertices_local_m.length >= 3);

  if (rooms.length < 3) {
    issues.push({
      nivel: 'error',
      code: 'pocos_recintos',
      message: 'Se necesitan al menos 3 recintos con polígono válido.',
    });
  }

  for (const r of rooms) {
    if (ringArea(r.vertices_local_m) < 0.5) {
      issues.push({
        nivel: 'error',
        code: 'area_minima',
        message: `«${r.nombre}» tiene área demasiado pequeña.`,
      });
    }
    if (ringSelfIntersects(r.vertices_local_m)) {
      issues.push({
        nivel: 'error',
        code: 'auto_interseccion',
        message: `«${r.nombre}» se auto-cruza; corrija vértices.`,
      });
    }
    for (const [x, y] of r.vertices_local_m) {
      if (x < -0.02 || x > W + 0.02 || y < -0.02 || y > D + 0.02) {
        issues.push({
          nivel: 'warn',
          code: 'fuera_marco',
          message: `«${r.nombre}» tiene vértices fuera del marco W×D.`,
        });
        break;
      }
    }
  }

  const cell = VALIDATION_CELL_M;
  const cols = Math.max(1, Math.ceil(W / cell));
  const rows = Math.max(1, Math.ceil(D / cell));
  let covered = 0;
  let overlapCells = 0;
  const totalCells = cols * rows;

  for (let ci = 0; ci < cols; ci++) {
    for (let ri = 0; ri < rows; ri++) {
      const x = (ci + 0.5) * cell;
      const y = (ri + 0.5) * cell;
      if (x > W || y > D) continue;
      let hits = 0;
      for (const r of rooms) {
        if (pointInRing(x, y, r.vertices_local_m)) hits++;
      }
      if (hits > 0) covered++;
      if (hits > 1) overlapCells++;
    }
  }

  const cellM2 = cell * cell;
  const coverage = totalCells > 0 ? covered / totalCells : 0;
  const overlapM2 = overlapCells * cellM2;
  const gapM2 = Math.max(0, frameM2 * coverage - covered * cellM2);
  const gapM2Frame = Math.max(0, frameM2 - covered * cellM2);

  if (overlapM2 > 0.4) {
    issues.push({
      nivel: 'error',
      code: 'solapes',
      message: `Solapes estimados ~${overlapM2.toFixed(1)} m² entre recintos.`,
    });
  } else if (overlapM2 > 0.15) {
    issues.push({
      nivel: 'warn',
      code: 'solapes_leves',
      message: `Posibles solapes ~${overlapM2.toFixed(1)} m²; revise esquinas compartidas.`,
    });
  }

  if (coverage < COVERAGE_TARGET) {
    issues.push({
      nivel: 'error',
      code: 'huecos',
      message: `Cobertura ~${Math.round(coverage * 100)} % del marco (objetivo ≥${Math.round(COVERAGE_TARGET * 100)} %). Hueco ~${gapM2Frame.toFixed(1)} m².`,
    });
  } else if (coverage < 0.95) {
    issues.push({
      nivel: 'warn',
      code: 'huecos_leves',
      message: `Queda hueco ~${gapM2Frame.toFixed(1)} m² sin recintos.`,
    });
  }

  const blocking = issues.some((i) => i.nivel === 'error');
  return {
    ok: !blocking,
    issues,
    stats: {
      coverage,
      overlapM2,
      gapM2: gapM2Frame,
      frameM2,
    },
  };
}

export function weldCoincidentVertices(
  proposal: VectorProposal,
  eps = VERTEX_LINK_EPS_M,
): VectorProposal {
  type Ref = { roomId: string; vi: number };
  const buckets: { cx: number; cy: number; refs: Ref[] }[] = [];

  const findBucket = (x: number, y: number) =>
    buckets.find((b) => Math.hypot(b.cx - x, b.cy - y) <= eps);

  for (const r of proposal.rooms) {
    r.vertices_local_m.forEach(([x, y], vi) => {
      const b = findBucket(x, y);
      if (b) {
        b.refs.push({ roomId: r.id, vi });
        const n = b.refs.length;
        b.cx = (b.cx * (n - 1) + x) / n;
        b.cy = (b.cy * (n - 1) + y) / n;
      } else {
        buckets.push({ cx: x, cy: y, refs: [{ roomId: r.id, vi }] });
      }
    });
  }

  const rooms: VectorRoom[] = proposal.rooms.map((r) => ({
    ...r,
    vertices_local_m: r.vertices_local_m.map((p) => [...p] as [number, number]),
  }));

  for (const b of buckets) {
    if (b.refs.length < 2) continue;
    const wx = Math.round(b.cx * 1000) / 1000;
    const wy = Math.round(b.cy * 1000) / 1000;
    for (const { roomId, vi } of b.refs) {
      const room = rooms.find((x) => x.id === roomId);
      if (room) room.vertices_local_m[vi] = [wx, wy];
    }
  }

  return { ...proposal, rooms };
}