import {
  estimatedFootprintM2,
  mergeProgram,
  type LoteProgram,
} from '@/lib/casa-mama/loteProgram';

export type LotBrief = {
  loteArea: number;
  zonaArea: number;
  frenteM: number;
  fondoM: number;
};

export type KickoffChip = {
  id: string;
  label: string;
  patch: Partial<LoteProgram>;
};

export type KickoffFeasibility = {
  maxHuellaM2: number;
  needHuellaM2: number;
  fitsOneFloor: boolean;
  pisosMin: number;
  garage2Fits: boolean;
  notes: string[];
  chips: KickoffChip[];
};

export function feasibility(brief: LotBrief, program: LoteProgram): KickoffFeasibility {
  const maxHuellaM2 = Math.max(20, brief.zonaArea * 0.9);
  const rooms = estimatedFootprintM2(program);
  const perFloor = program.areaConstruccionM2 / Math.max(1, program.pisos);
  const needHuellaM2 = Math.max(rooms, perFloor);
  const fitsOneFloor = needHuellaM2 <= maxHuellaM2 + 0.5;
  const pisosMin = Math.min(4, Math.max(1, Math.ceil(needHuellaM2 / Math.max(maxHuellaM2, 1))));
  const garage2Fits = brief.frenteM >= 8.2;
  const notes: string[] = [];
  if (!fitsOneFloor) {
    notes.push(
      `En 1 piso piden ~${needHuellaM2.toFixed(0)} m² y la zona admite ~${maxHuellaM2.toFixed(0)} m². Pase a ${pisosMin} piso(s) o baje recintos/m².`,
    );
  }
  if (program.garaje === '2' && !garage2Fits) {
    notes.push(
      `Frente ${brief.frenteM.toFixed(1)} m: 2 vehículos quedan justos. Mejor 1 auto o garaje abierto.`,
    );
  }
  if (program.areaConstruccionM2 > brief.loteArea * 0.8) {
    notes.push('El m² de construcción es alto frente al lote; revise COS o suba pisos.');
  }

  const chips: KickoffChip[] = [];
  if (!fitsOneFloor && program.pisos < pisosMin) {
    chips.push({
      id: `pisos-${pisosMin}`,
      label: `${pisosMin} piso(s) para que quepa`,
      patch: { pisos: pisosMin, escalera: program.escalera === 'na' ? 'recta' : program.escalera },
    });
  }
  if (program.garaje === '2' && !garage2Fits) {
    chips.push({ id: 'garaje-1', label: '1 vehículo', patch: { garaje: '1' } });
  }
  const fittedM2 = Math.round(Math.min(needHuellaM2, maxHuellaM2) * Math.max(1, program.pisos));
  if (Math.abs(fittedM2 - program.areaConstruccionM2) > 12) {
    chips.push({
      id: 'm2-lote',
      label: `Ajustar a ${fittedM2} m²`,
      patch: { areaConstruccionM2: fittedM2 },
    });
  }

  return { maxHuellaM2, needHuellaM2, fitsOneFloor, pisosMin, garage2Fits, notes, chips };
}

export function openingBrief(brief: LotBrief, program: LoteProgram): string {
  const f = feasibility(brief, program);
  const lines = [
    `Lote ${brief.loteArea.toFixed(0)} m² · frente ${brief.frenteM.toFixed(1)} m · zona edificable ${brief.zonaArea.toFixed(0)} m².`,
    `Programa actual: ${program.habitaciones} dorm., ${program.banos} baños, ${program.areaConstruccionM2} m², ${program.pisos} piso(s), garaje ${program.garaje === 'no' ? 'no' : program.garaje}.`,
    `Huella orientativa ${f.needHuellaM2.toFixed(0)} m²; tope ~${f.maxHuellaM2.toFixed(0)} m² por planta.`,
    ...f.notes,
    'Dígame dormitorios, baños, m² y garaje — o use las fichas. Iré actualizando siluetas y polígono.',
  ];
  return lines.filter(Boolean).join('\n');
}

const BED_RE = /(\d+)\s*(?:dormitorios?|habitaciones?|rec[aá]maras?|dorms?|habs?)\b/i;
const BATH_RE = /(\d+)\s*(?:ba[nñ]os?|sshh|ss\.?\s*hh\.?)\b/i;
const M2_RE = /(\d{2,4})\s*(?:m²|m2|metros?\s*cuadrados?)/i;
const FLOOR_RE = /(\d+)\s*(?:pisos?|plantas?|niveles?)\b/i;
const GARAGE_N_RE = /(?:garaje|estacionamiento|parqueo)\s*(?:para\s*)?(\d)|(\d)\s*(?:veh[ií]culos?|autos?|carros?)/i;
const NO_GARAGE_RE = /sin\s+(?:garaje|estacionamiento)|no\s+(?:quiero\s+)?garaje/i;
const OPEN_GARAGE_RE = /garaje\s+abierto|estacionamiento\s+abierto/i;
const COVERED_GARAGE_RE = /garaje\s+cubierto|cochera/i;
const TWO_FLOOR_RE = /\b(dos|2)\s+pisos\b/i;
const ONE_FLOOR_RE = /\b(un|1)\s+piso\b/i;

export function parseKickoffUtterance(text: string): Partial<LoteProgram> {
  const t = text.trim();
  if (!t) return {};
  const patch: Partial<LoteProgram> = {};
  const bed = BED_RE.exec(t);
  if (bed) patch.habitaciones = clampInt(bed[1], 1, 6);
  const bath = BATH_RE.exec(t);
  if (bath) patch.banos = clampInt(bath[1], 1, 4);
  const m2 = M2_RE.exec(t);
  if (m2) patch.areaConstruccionM2 = clampInt(m2[1], 30, 800);
  const fl = FLOOR_RE.exec(t);
  if (fl) {
    patch.pisos = clampInt(fl[1], 1, 4);
  } else if (TWO_FLOOR_RE.test(t)) {
    patch.pisos = 2;
  } else if (ONE_FLOOR_RE.test(t)) {
    patch.pisos = 1;
  }
  if (patch.pisos && patch.pisos > 1) patch.escalera = 'recta';
  if (NO_GARAGE_RE.test(t)) {
    patch.garaje = 'no';
    patch.garajeTipo = 'ninguno';
  } else {
    const g = GARAGE_N_RE.exec(t);
    if (g) {
      const n = Number(g[1] || g[2]);
      patch.garaje = n >= 2 ? '2' : n <= 0 ? 'no' : '1';
      if (patch.garaje === 'no') patch.garajeTipo = 'ninguno';
    }
  }
  if (OPEN_GARAGE_RE.test(t) && patch.garaje !== 'no') patch.garajeTipo = 'abierto';
  if (COVERED_GARAGE_RE.test(t) && patch.garaje !== 'no') patch.garajeTipo = 'cubierto';
  return patch;
}

function clampInt(raw: string, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(Number(raw))));
}

export function applyKickoffPatch(program: LoteProgram, patch: Partial<LoteProgram>): LoteProgram {
  return mergeProgram({ ...program, ...patch });
}

const GARAGE: LoteProgram['garaje'][] = ['no', '1', '2'];
const GARAGE_TIPO: LoteProgram['garajeTipo'][] = ['cubierto', 'abierto', 'ninguno'];
const ESTRUCTURA: LoteProgram['estructura'][] = ['hormigon', 'metalica'];
const CUBIERTA: LoteProgram['cubierta'][] = ['metalica', 'teja', 'losa'];
const ACCESO: LoteProgram['acceso'][] = ['una_calle', 'esquinero'];
const ESTILO: LoteProgram['estilo'][] = ['contemporaneo', 'costa', 'minimalista'];
const COCINA: LoteProgram['cocina'][] = ['abierta', 'cerrada'];

function asEnum<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

function asInt(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function asBool(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (v === 'si' || v === 'true') return true;
  if (v === 'no' || v === 'false') return false;
  return undefined;
}

/** Recorta un parche del LLM a campos de LoteProgram válidos. */
export function sanitizeKickoffPatch(raw: Record<string, unknown> | null | undefined): Partial<LoteProgram> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<LoteProgram> = {};
  const pisos = asInt(raw.pisos, 1, 4);
  if (pisos != null) out.pisos = pisos;
  const hab = asInt(raw.habitaciones, 1, 6);
  if (hab != null) out.habitaciones = hab;
  const banos = asInt(raw.banos, 1, 4);
  if (banos != null) out.banos = banos;
  const m2 = asInt(raw.areaConstruccionM2, 30, 800);
  if (m2 != null) out.areaConstruccionM2 = m2;
  const g = asEnum(raw.garaje, GARAGE);
  if (g) out.garaje = g;
  const gt = asEnum(raw.garajeTipo, GARAGE_TIPO);
  if (gt) out.garajeTipo = gt;
  const es = asEnum(raw.estructura, ESTRUCTURA);
  if (es) out.estructura = es;
  const cu = asEnum(raw.cubierta, CUBIERTA);
  if (cu) out.cubierta = cu;
  const ac = asEnum(raw.acceso, ACCESO);
  if (ac) out.acceso = ac;
  const st = asEnum(raw.estilo, ESTILO);
  if (st) out.estilo = st;
  const co = asEnum(raw.cocina, COCINA);
  if (co) out.cocina = co;
  const est = asBool(raw.estudio);
  if (est != null) out.estudio = est;
  const lav = asBool(raw.lavanderia);
  if (lav != null) out.lavanderia = lav;
  if (typeof raw.notas === 'string' && raw.notas.trim()) out.notas = raw.notas.trim().slice(0, 500);
  if (out.pisos && out.pisos > 1 && !out.escalera) out.escalera = 'recta';
  if (out.garaje === 'no') out.garajeTipo = 'ninguno';
  return out;
}

export function parseChipPatchJson(raw: string | undefined): Partial<LoteProgram> {
  if (!raw?.trim()) return {};
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    return sanitizeKickoffPatch(j);
  } catch {
    return {};
  }
}

export function defaultKickoffChips(brief: LotBrief, program: LoteProgram): KickoffChip[] {
  const f = feasibility(brief, program);
  const base: KickoffChip[] = [
    { id: 'd2', label: '2 dorm.', patch: { habitaciones: 2 } },
    { id: 'd3', label: '3 dorm.', patch: { habitaciones: 3 } },
    { id: 'd4', label: '4 dorm.', patch: { habitaciones: 4 } },
    { id: 'p1', label: '1 piso', patch: { pisos: 1, escalera: 'na' } },
    { id: 'p2', label: '2 pisos', patch: { pisos: 2, escalera: 'recta' } },
    { id: 'g0', label: 'Sin garaje', patch: { garaje: 'no', garajeTipo: 'ninguno' } },
    { id: 'g1', label: '1 auto', patch: { garaje: '1', garajeTipo: program.garajeTipo === 'ninguno' ? 'cubierto' : program.garajeTipo } },
  ];
  if (f.garage2Fits) {
    base.push({
      id: 'g2',
      label: '2 autos',
      patch: { garaje: '2', garajeTipo: program.garajeTipo === 'ninguno' ? 'abierto' : program.garajeTipo },
    });
  }
  return [...f.chips, ...base].filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);
}

export type KickoffAssistTurn = {
  reply: string;
  program_patch: Partial<LoteProgram>;
  chips: KickoffChip[];
  notes: string[];
};

/** Respuesta local (sin LLM) a partir del texto + lote. */
export function localAssistTurn(params: {
  message: string;
  program: LoteProgram;
  brief: LotBrief;
}): KickoffAssistTurn {
  const patch = parseKickoffUtterance(params.message);
  const next = applyKickoffPatch(params.program, patch);
  const f = feasibility(params.brief, next);
  const changed = Object.keys(patch).length > 0;
  const reply = [
    changed
      ? `Quedó: ${next.habitaciones} dorm., ${next.banos} baños, ${next.areaConstruccionM2} m², ${next.pisos} piso(s), garaje ${next.garaje}.`
      : 'Indique dormitorios, baños, m² construidos, pisos o garaje (o pulse una ficha).',
    ...f.notes,
  ].join('\n');
  return {
    reply,
    program_patch: patch,
    chips: defaultKickoffChips(params.brief, next),
    notes: f.notes,
  };
}
