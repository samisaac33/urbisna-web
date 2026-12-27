import { edgeLengthsM, polygonAreaM2 } from '@/lib/casa-mama/geoCoords';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';
import {
  distToSegment,
  garageSpec,
  polyInside,
  type EffectiveRetiros,
  type Pt,
  type SilhouetteId,
} from '@/lib/casa-mama/loteSketch';

export const RULE = {
  minWingM: 4,
  minCourtM: 3,
  minGapM: 3,
  maxAspect: 2.5,
  maxCrujiaM: 12,
  garage1M: 3.2,
  garage2M: 6,
  areaTol: 0.15,
} as const;

export type RuleField = 'ancho' | 'fondo' | 'm2' | 'retiros' | 'huella' | 'garaje';

export type RuleHit = {
  code: string;
  level: 'error' | 'warn';
  msg: string;
  fields: RuleField[];
};

const EPS = 1e-6;

function distSegSeg(a: Pt, b: Pt, c: Pt, d: Pt): number {
  return Math.min(
    distToSegment(a, c, d),
    distToSegment(b, c, d),
    distToSegment(c, a, b),
    distToSegment(d, a, b),
  );
}

/** Distancia mínima entre aristas no consecutivas (patio / recodos). */
export function minNonAdjacentGap(poly: Pt[]): number {
  const n = poly.length;
  if (n < 6) return Infinity;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let k = 2; k < n - 1; k++) {
      const j = (i + k) % n;
      const c = poly[j];
      const d = poly[(j + 1) % n];
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      best = Math.min(best, distSegSeg(a, b, c, d));
    }
  }
  return best;
}

export function diagnoseHuella(params: {
  xy: Pt[];
  zona: Pt[];
  huella: Pt[];
  loteArea: number;
  zonaArea: number;
  anchoM: number;
  fondoM: number;
  tipo: SilhouetteId | null;
  program: LoteProgram;
  efectivos: EffectiveRetiros | null;
  minRetiros: { frontal: number; lateral: number; posterior: number };
  garaje?: Pt[];
}): { errors: RuleHit[]; warnings: RuleHit[] } {
  const errors: RuleHit[] = [];
  const warnings: RuleHit[] = [];
  const { huella, xy, zona, program } = params;
  if (huella.length < 3) return { errors, warnings };

  const areaH = polygonAreaM2(huella);
  const edges = edgeLengthsM(huella);
  const minE = Math.min(...edges);
  const tipo = params.tipo === 'ele' ? 'ele_izq' : params.tipo;

  if (params.loteArea > 0 && areaH > params.loteArea + 0.5) {
    errors.push({
      code: 'gt_lote',
      level: 'error',
      msg: `La construcción (${areaH.toFixed(0)} m²) es mayor que el lote (${params.loteArea.toFixed(0)} m²).`,
      fields: ['ancho', 'fondo', 'm2', 'huella'],
    });
  }
  if (params.zonaArea > 0 && areaH > params.zonaArea + 0.5) {
    errors.push({
      code: 'gt_zona',
      level: 'error',
      msg: `La huella (${areaH.toFixed(0)} m²) no cabe en la zona edificable (${params.zonaArea.toFixed(0)} m²).`,
      fields: ['ancho', 'fondo', 'retiros', 'huella'],
    });
  }
  if (xy.length >= 3 && !polyInside(huella, xy)) {
    errors.push({
      code: 'fuera_lote',
      level: 'error',
      msg: 'La construcción sale del lote.',
      fields: ['huella', 'ancho', 'fondo'],
    });
  }
  if (zona.length >= 3 && !polyInside(huella, zona)) {
    errors.push({
      code: 'fuera_zona',
      level: 'error',
      msg: 'La construcción invade retiros mínimos.',
      fields: ['huella', 'retiros'],
    });
  }

  const ef = params.efectivos;
  const mn = params.minRetiros;
  if (ef) {
    const broken =
      ef.frontal + 1e-3 < mn.frontal ||
      ef.posterior + 1e-3 < mn.posterior ||
      Math.min(ef.lateralA, ef.lateralB) + 1e-3 < mn.lateral;
    if (broken) {
      errors.push({
        code: 'retiro_efectivo',
        level: 'error',
        msg: 'Retiros efectivos por debajo de los mínimos.',
        fields: ['retiros', 'huella'],
      });
    }
  }

  if (minE + EPS < RULE.minGapM) {
    errors.push({
      code: 'segmento_corto',
      level: 'error',
      msg: `Hay un lado de ${minE.toFixed(1)} m (< ${RULE.minGapM} m).`,
      fields: ['ancho', 'fondo', 'huella'],
    });
  }

  const needsWideWings = tipo === 'compacta' || tipo === 'barra' || tipo === 'ele_izq' || tipo === 'ele_der';
  if (needsWideWings && minE + EPS < RULE.minWingM) {
    errors.push({
      code: 'ala_estrecha',
      level: 'error',
      msg: `Ala/crujía de ${minE.toFixed(1)} m (< ${RULE.minWingM} m).`,
      fields: ['ancho', 'fondo', 'huella'],
    });
  }

  const gap = minNonAdjacentGap(huella);
  if (Number.isFinite(gap) && gap + EPS < RULE.minGapM) {
    errors.push({
      code: 'patio_estrecho',
      level: 'error',
      msg: `Paredes enfrentadas a ${gap.toFixed(1)} m (< ${RULE.minCourtM} m).`,
      fields: ['ancho', 'fondo', 'huella'],
    });
  }

  const w = params.anchoM;
  const d = params.fondoM;
  if (w > 0.5 && d > 0.5) {
    const aspect = Math.max(w / d, d / w);
    if (aspect > RULE.maxAspect + 0.05) {
      errors.push({
        code: 'aspecto',
        level: 'error',
        msg: `Proporción ${w.toFixed(1)}×${d.toFixed(1)} m demasiado alargada (máx. 1:${RULE.maxAspect}).`,
        fields: ['ancho', 'fondo'],
      });
    }
  }

  const crujiaTipos: Array<SilhouetteId | 'ele' | null> = ['compacta', 'barra'];
  if (crujiaTipos.includes(tipo) && d > RULE.maxCrujiaM + 0.05) {
    errors.push({
      code: 'crujia',
      level: 'error',
      msg: `Crujía de ${d.toFixed(1)} m sin patio (máx. ${RULE.maxCrujiaM} m).`,
      fields: ['fondo', 'huella'],
    });
  }

  const spec = garageSpec(program);
  if (spec && w + EPS < spec.w) {
    errors.push({
      code: spec.vehiculos === 2 ? 'garaje2' : 'garaje1',
      level: 'error',
      msg: `Frente de ${w.toFixed(1)} m insuficiente para ${spec.vehiculos} vehículo(s) (mín. ${spec.w} m).`,
      fields: ['ancho', 'garaje'],
    });
  }
  const bay = params.garaje ?? [];
  if (spec && bay.length >= 3) {
    const bayEdges = edgeLengthsM(bay);
    const bayW = Math.max(...bayEdges, 0);
    if (bayW + EPS < spec.w) {
      errors.push({
        code: 'garaje_modulo',
        level: 'error',
        msg: `Módulo de garaje ${bayW.toFixed(1)} m < ${spec.w} m (${spec.vehiculos} vehículo${spec.vehiculos === 2 ? 's' : ''}).`,
        fields: ['garaje', 'ancho'],
      });
    }
    if (xy.length >= 3 && !polyInside(bay, xy)) {
      errors.push({
        code: 'garaje_lote',
        level: 'error',
        msg: 'El garaje sale del lote.',
        fields: ['garaje', 'huella'],
      });
    }
    if (spec.cubierto && zona.length >= 3 && !polyInside(bay, zona)) {
      errors.push({
        code: 'garaje_zona',
        level: 'error',
        msg: 'Garaje cubierto invade retiros. Cámbielo a abierto o mueva la huella.',
        fields: ['garaje', 'retiros'],
      });
    }
  } else if (spec) {
    warnings.push({
      code: 'garaje_sin_modulo',
      level: 'warn',
      msg: 'Hay programa de garaje pero no hay módulo implantado en la silueta.',
      fields: ['garaje'],
    });
  }

  if (program.cosMaxPct != null && program.cosMaxPct > 0 && params.loteArea > 0) {
    const cos = (areaH / params.loteArea) * 100;
    if (cos > program.cosMaxPct + 0.3) {
      errors.push({
        code: 'cos',
        level: 'error',
        msg: `COS ${cos.toFixed(0)}% supera el máximo municipal (${program.cosMaxPct}%).`,
        fields: ['ancho', 'fondo', 'm2'],
      });
    }
  }

  const built = areaH * Math.max(1, program.pisos);
  const target = program.areaConstruccionM2;
  if (target > 0 && Math.abs(built - target) / target > RULE.areaTol) {
    errors.push({
      code: 'm2_desvio',
      level: 'error',
      msg: `Huella × pisos ≈ ${built.toFixed(0)} m² vs objetivo ${target} m². Ajuste m², huella o pisos (tolerancia ${Math.round(RULE.areaTol * 100)}%).`,
      fields: ['m2', 'ancho', 'fondo'],
    });
  }

  if (program.cusMax != null && program.cusMax > 0 && params.loteArea > 0) {
    const cus = target / params.loteArea;
    if (cus > program.cusMax + 0.02) {
      warnings.push({
        code: 'cus',
        level: 'warn',
        msg: `CUS ${cus.toFixed(2)} supera el máximo (${program.cusMax}).`,
        fields: ['m2'],
      });
    }
  }

  return { errors, warnings };
}

export function fieldHasError(hits: RuleHit[], field: RuleField): boolean {
  return hits.some((h) => h.level === 'error' && h.fields.includes(field));
}

export function fieldHasWarn(hits: RuleHit[], field: RuleField): boolean {
  return hits.some((h) => h.level === 'warn' && h.fields.includes(field));
}

/** Solo estos códigos impiden *elegir* una silueta; el resto es aviso. */
export const SELECT_BLOCK_CODES = new Set(['fuera_lote', 'gt_lote']);

export type ProposalDiagnosis = {
  errors: RuleHit[];
  warnings: RuleHit[];
  selectable: boolean;
};

/** Para las 6 miniaturas: el usuario debe poder elegir; generate sigue usando diagnoseHuella. */
export function hitsForProposal(full: { errors: RuleHit[]; warnings: RuleHit[] }): ProposalDiagnosis {
  const hard = full.errors.filter((e) => SELECT_BLOCK_CODES.has(e.code));
  const soft = full.errors
    .filter((e) => !SELECT_BLOCK_CODES.has(e.code))
    .map((e) => ({ ...e, level: 'warn' as const }));
  return {
    errors: hard,
    warnings: [...soft, ...full.warnings],
    selectable: hard.length === 0,
  };
}

/** Garantiza al menos una silueta clicable (la de menos errores originales). */
export function decorateProposalHits(
  hits: Array<{ errors: RuleHit[]; warnings: RuleHit[] }>,
): ProposalDiagnosis[] {
  const mapped = hits.map((h) => hitsForProposal(h));
  if (mapped.some((m) => m.selectable)) return mapped;
  let best = 0;
  let bestN = Infinity;
  hits.forEach((h, i) => {
    if (h.errors.length < bestN) {
      bestN = h.errors.length;
      best = i;
    }
  });
  return mapped.map((m, i) => {
    if (i !== best) return m;
    const extra: RuleHit = {
      code: 'mejor_disponible',
      level: 'warn',
      msg: 'Ninguna silueta cumple todas las reglas; ésta es la más viable. Ajuste programa o retiros.',
      fields: ['huella'],
    };
    return {
      errors: [],
      warnings: [
        extra,
        ...hits[i].errors.map((e) => ({ ...e, level: 'warn' as const })),
        ...hits[i].warnings,
      ],
      selectable: true,
    };
  });
}
