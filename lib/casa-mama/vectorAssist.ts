import {
  collectLinkedVertexKeys,
  clampLocalPoint,
  finalizeDragPoint,
  moveLinkedVertices,
  snapMeters,
  VECTOR_GRID_M,
  VERTEX_LINK_EPS_M,
  weldCoincidentVertices,
} from '@/lib/casa-mama/vectorGeometry';

/** Propuesta de vectorización asistida (imagen de planta → recintos confirmables). */

export type VectorConfidence = 'alta' | 'baja';

export type VectorRoom = {
  id: string;
  nombre: string;
  tipo: 'habitacion' | 'social' | 'servicio' | 'circulacion' | 'exterior';
  vertices_local_m: [number, number][];
  confidence: VectorConfidence;
};

export type VectorOption = {
  id: string;
  label: string;
  /** room_id destino, nuevo nombre, nuevo tipo, o ignore */
  action: 'label_room' | 'tipo_room' | 'ignore_zone';
  room_id?: string;
  nombre?: string;
  tipo?: VectorRoom['tipo'];
};

export type VectorQuestion = {
  id: string;
  prompt: string;
  room_ids: string[];
  options: VectorOption[];
  blocking: boolean;
};

export type VectorProgramCheck = {
  dormitorios_detectados: number;
  banos_detectados: number;
  area_cubierta_m2: number;
  coincide_programa: boolean;
  nota: string;
};

export type VectorProposal = {
  summary: string;
  ready_to_confirm: boolean;
  rooms: VectorRoom[];
  questions: VectorQuestion[];
  programa: VectorProgramCheck;
};

export type VectorAssistContext = {
  W: number;
  D: number;
  habitaciones: number;
  banos: number;
  areaConstruccionM2: number;
};

function clampRing(verts: [number, number][], W: number, D: number): [number, number][] {
  return verts
    .map(([x, y]) => [
      Math.max(0, Math.min(W, Math.round(x * 1000) / 1000)),
      Math.max(0, Math.min(D, Math.round(y * 1000) / 1000)),
    ] as [number, number])
    .filter((p, i, arr) => {
      if (arr.length < 2) return true;
      const q = arr[(i + 1) % arr.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05;
    });
}

export function sanitizeVectorProposal(raw: unknown, ctx: VectorAssistContext): VectorProposal {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const roomsIn = Array.isArray(o.rooms) ? o.rooms : [];
  const rooms: VectorRoom[] = [];
  const seen = new Set<string>();
  for (const r of roomsIn) {
    if (!r || typeof r !== 'object') continue;
    const rec = r as Record<string, unknown>;
    const id = String(rec.id ?? `amb_${rooms.length + 1}`).slice(0, 32);
    if (seen.has(id)) continue;
    seen.add(id);
    const vertsRaw = rec.vertices_local_m;
    if (!Array.isArray(vertsRaw) || vertsRaw.length < 3) continue;
    const verts: [number, number][] = [];
    for (const p of vertsRaw) {
      if (!Array.isArray(p) || p.length < 2) continue;
      const x = Number(p[0]);
      const y = Number(p[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      verts.push([x, y]);
    }
    if (verts.length < 3) continue;
    const tipo = String(rec.tipo ?? 'habitacion');
    const tipoOk: VectorRoom['tipo'] =
      tipo === 'social' || tipo === 'servicio' || tipo === 'circulacion' || tipo === 'exterior'
        ? tipo
        : 'habitacion';
    rooms.push({
      id,
      nombre: String(rec.nombre ?? id).slice(0, 48),
      tipo: tipoOk,
      vertices_local_m: clampRing(verts, ctx.W, ctx.D),
      confidence: String(rec.confidence) === 'baja' ? 'baja' : 'alta',
    });
  }

  const questionsIn = Array.isArray(o.questions) ? o.questions : [];
  const questions: VectorQuestion[] = [];
  for (const q of questionsIn) {
    if (!q || typeof q !== 'object') continue;
    const rec = q as Record<string, unknown>;
    const optsIn = Array.isArray(rec.options) ? rec.options : [];
    const options: VectorOption[] = [];
    for (const op of optsIn) {
      if (!op || typeof op !== 'object') continue;
      const or = op as Record<string, unknown>;
      const action = String(or.action ?? 'label_room');
      if (action !== 'label_room' && action !== 'tipo_room' && action !== 'ignore_zone') continue;
      options.push({
        id: String(or.id ?? `opt_${options.length}`).slice(0, 40),
        label: String(or.label ?? '').slice(0, 64),
        action: action as VectorOption['action'],
        room_id: or.room_id != null ? String(or.room_id) : undefined,
        nombre: or.nombre != null ? String(or.nombre).slice(0, 48) : undefined,
        tipo:
          or.tipo === 'social' ||
          or.tipo === 'servicio' ||
          or.tipo === 'circulacion' ||
          or.tipo === 'exterior' ||
          or.tipo === 'habitacion'
            ? (or.tipo as VectorRoom['tipo'])
            : undefined,
      });
    }
    if (!options.length) continue;
    questions.push({
      id: String(rec.id ?? `q_${questions.length}`).slice(0, 40),
      prompt: String(rec.prompt ?? '').slice(0, 280),
      room_ids: Array.isArray(rec.room_ids) ? rec.room_ids.map((x) => String(x)) : [],
      options,
      blocking: rec.blocking !== false,
    });
  }

  const progRaw =
    o.programa && typeof o.programa === 'object' ? (o.programa as Record<string, unknown>) : {};
  const dorm = Math.max(0, Math.round(Number(progRaw.dormitorios_detectados) || 0));
  const ban = Math.max(0, Math.round(Number(progRaw.banos_detectados) || 0));
  const area = Math.max(0, Number(progRaw.area_cubierta_m2) || 0);
  const programa: VectorProgramCheck = {
    dormitorios_detectados: dorm,
    banos_detectados: ban,
    area_cubierta_m2: Math.round(area * 10) / 10,
    coincide_programa:
      dorm === ctx.habitaciones &&
      ban === ctx.banos &&
      (ctx.areaConstruccionM2 <= 0 ||
        Math.abs(area - ctx.areaConstruccionM2) / Math.max(ctx.areaConstruccionM2, 1) < 0.15),
    nota: String(progRaw.nota ?? '').slice(0, 240),
  };

  let ready = Boolean(o.ready_to_confirm);
  const blockingOpen = questions.some((q) => q.blocking);
  if (blockingOpen || rooms.some((r) => r.confidence === 'baja' && /sin etiquetar|dudoso/i.test(r.nombre))) {
    ready = false;
  }
  if (!rooms.length) ready = false;

  return {
    summary: String(o.summary ?? 'Propuesta de planta a partir de la imagen.').slice(0, 600),
    ready_to_confirm: ready,
    rooms,
    questions,
    programa,
  };
}

export function applyVectorAnswer(proposal: VectorProposal, questionId: string, optionId: string): VectorProposal {
  const q = proposal.questions.find((x) => x.id === questionId);
  const op = q?.options.find((x) => x.id === optionId);
  if (!q || !op) return proposal;

  let rooms = [...proposal.rooms];
  if (op.action === 'ignore_zone') {
    const drop = new Set(q.room_ids);
    rooms = rooms.filter((r) => !drop.has(r.id));
  } else if (op.action === 'label_room' && op.room_id && op.nombre) {
    rooms = rooms.map((r) => (r.id === op.room_id ? { ...r, nombre: op.nombre!, confidence: 'alta' } : r));
  } else if (op.action === 'tipo_room' && op.room_id && op.tipo) {
    rooms = rooms.map((r) =>
      r.id === op.room_id ? { ...r, tipo: op.tipo!, confidence: 'alta' } : r,
    );
  }

  const questions = proposal.questions.filter((x) => x.id !== questionId);
  const next: VectorProposal = { ...proposal, rooms, questions };
  return {
    ...next,
    ready_to_confirm: questions.filter((x) => x.blocking).length === 0 && rooms.length > 0,
  };
}

export function confirmationSummary(proposal: VectorProposal, ctx: VectorAssistContext): string {
  const lines = [
    proposal.summary,
    `Recintos confirmados: ${proposal.rooms.length}.`,
    `Programa imagen: ${proposal.programa.dormitorios_detectados} dorm., ${proposal.programa.banos_detectados} baños (~${proposal.programa.area_cubierta_m2} m²).`,
    `Programa kickoff: ${ctx.habitaciones} dorm., ${ctx.banos} baños (~${ctx.areaConstruccionM2} m²).`,
  ];
  if (!proposal.programa.coincide_programa) {
    lines.push('Hay diferencias con el programa del kickoff; confirme si desea materializar igual.');
  }
  if (proposal.questions.length) {
    lines.push(`Quedan ${proposal.questions.length} punto(s) sin resolver.`);
  }
  return lines.join(' ');
}

export function vectorRoomAreaM2(room: VectorRoom): number {
  const v = room.vertices_local_m;
  if (v.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < v.length; i++) {
    const [x1, y1] = v[i];
    const [x2, y2] = v[(i + 1) % v.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.round((Math.abs(a) / 2) * 10) / 10;
}

export function moveVectorVertex(
  proposal: VectorProposal,
  roomId: string,
  vertexIndex: number,
  x: number,
  y: number,
  W: number,
  D: number,
  options?: { snap?: boolean },
): VectorProposal {
  const snap = options?.snap !== false;
  const room = proposal.rooms.find((r) => r.id === roomId);
  if (!room || vertexIndex < 0 || vertexIndex >= room.vertices_local_m.length) {
    return proposal;
  }
  const [ax, ay] = room.vertices_local_m[vertexIndex];
  const keys = collectLinkedVertexKeys(proposal, roomId, vertexIndex, VERTEX_LINK_EPS_M);
  const [nx, ny] = snap ? finalizeDragPoint(x, y, W, D) : clampLocalPoint(x, y, W, D);
  return moveLinkedVertices(proposal, keys, nx, ny, ax, ay, W, D, VECTOR_GRID_M, snap);
}

export function snapVectorProposal(
  proposal: VectorProposal,
  W: number,
  D: number,
): VectorProposal {
  const rooms = proposal.rooms.map((r) => ({
    ...r,
    vertices_local_m: r.vertices_local_m.map(([x, y]) =>
      clampLocalPoint(snapMeters(x, VECTOR_GRID_M), snapMeters(y, VECTOR_GRID_M), W, D),
    ),
  }));
  return weldCoincidentVertices({ ...proposal, rooms });
}

export function updateVectorRoom(
  proposal: VectorProposal,
  roomId: string,
  patch: { nombre?: string; tipo?: VectorRoom['tipo'] },
): VectorProposal {
  const rooms = proposal.rooms.map((r) =>
    r.id === roomId
      ? {
          ...r,
          ...(patch.nombre ? { nombre: patch.nombre.slice(0, 48), confidence: 'alta' as const } : {}),
          ...(patch.tipo ? { tipo: patch.tipo, confidence: 'alta' as const } : {}),
        }
      : r,
  );
  return { ...proposal, rooms };
}

export function removeVectorRoom(proposal: VectorProposal, roomId: string): VectorProposal {
  const rooms = proposal.rooms.filter((r) => r.id !== roomId);
  const questions = proposal.questions.filter((q) => !q.room_ids.includes(roomId));
  return {
    ...proposal,
    rooms,
    questions,
    ready_to_confirm: questions.filter((q) => q.blocking).length === 0 && rooms.length > 0,
  };
}

export function proposalToArchitecturalPayload(proposal: VectorProposal): Record<string, unknown> {
  return {
    accion: 'vector_assist_confirmado',
    ambientes: proposal.rooms.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      tipo:
        r.tipo === 'circulacion'
          ? 'servicio'
          : r.tipo === 'exterior'
            ? 'exterior'
            : r.tipo === 'social'
              ? 'social'
              : r.tipo === 'servicio'
                ? 'servicio'
                : 'habitacion',
      vertices_local_m: r.vertices_local_m.map(([x, y]) => [x, y]),
    })),
    vanos: [],
    notas: `Vectorización asistida confirmada. ${proposal.summary.slice(0, 200)}`,
    operaciones: [{ tipo: 'redistribuir_planta' }],
  };
}