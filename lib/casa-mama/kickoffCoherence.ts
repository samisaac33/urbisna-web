import {
  applyKickoffPatch,
  feasibility,
  type LotBrief,
} from '@/lib/casa-mama/kickoffFeasibility';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';

/** Texto fijo para el LLM: límites del lote y programa ya acordado. */
export function kickoffConstraintBlock(brief: LotBrief, program: LoteProgram): string {
  const f = feasibility(brief, program);
  const fittedM2 = Math.round(
    Math.min(f.needHuellaM2, f.maxHuellaM2) * Math.max(1, program.pisos),
  );
  return [
    'RESTRICCIONES_MOTOR (obligatorio, no contradecir en reply ni program_patch):',
    `- Zona edificable ~${f.maxHuellaM2.toFixed(0)} m² por planta; huella orientativa ~${f.needHuellaM2.toFixed(0)} m².`,
    `- Pisos mínimos viables: ${f.pisosMin}. Pisos actuales: ${program.pisos}.`,
    `- m² construcción coherente con lote (orientativo): ~${fittedM2} m² (actual ${program.areaConstruccionM2}).`,
    `- Garaje 2 vehículos en frente ${brief.frenteM.toFixed(1)} m: ${f.garage2Fits ? 'sí' : 'no'}.`,
    ...f.notes.map((n) => `- ${n}`),
    'No sugiera subir m² en 1 piso si no cabe; no baje pisos por debajo del mínimo viable.',
  ].join('\n');
}

/**
 * Quita del parche LLM valores que pelean con la viabilidad del lote.
 * El parche local (regex) tiene prioridad absoluta después.
 */
export function stripInfeasibleLlmPatch(
  base: LoteProgram,
  brief: LotBrief,
  llmPatch: Partial<LoteProgram>,
): Partial<LoteProgram> {
  if (!Object.keys(llmPatch).length) return {};
  const out: Partial<LoteProgram> = { ...llmPatch };
  const trial = applyKickoffPatch(base, llmPatch);
  const f = feasibility(brief, trial);

  if (
    llmPatch.areaConstruccionM2 != null &&
    llmPatch.areaConstruccionM2 > base.areaConstruccionM2 + 2 &&
    !f.fitsOneFloor &&
    trial.pisos <= 1
  ) {
    delete out.areaConstruccionM2;
  }

  const maxSaneM2 = Math.round(brief.loteArea * 0.85);
  if (llmPatch.areaConstruccionM2 != null && llmPatch.areaConstruccionM2 > maxSaneM2) {
    delete out.areaConstruccionM2;
  }

  if (llmPatch.pisos != null && llmPatch.pisos < f.pisosMin && !f.fitsOneFloor) {
    out.pisos = f.pisosMin;
    if (out.pisos > 1) out.escalera = base.escalera === 'na' ? 'recta' : base.escalera;
  }

  if (llmPatch.garaje === '2' && !f.garage2Fits) {
    delete out.garaje;
    delete out.garajeTipo;
  }

  return out;
}

export function mergeKickoffTurnPatches(
  program: LoteProgram,
  brief: LotBrief,
  localPatch: Partial<LoteProgram>,
  llmPatch: Partial<LoteProgram>,
): Partial<LoteProgram> {
  const base = applyKickoffPatch(program, localPatch);
  const trimmed = stripInfeasibleLlmPatch(base, brief, llmPatch);
  return { ...trimmed, ...localPatch };
}