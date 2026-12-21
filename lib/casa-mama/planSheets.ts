import type { DisciplineId } from '@/lib/casa-mama/costTracker';

export type PlanSheetId =
  | 'all'
  | 'A01'
  | 'E01'
  | 'E02'
  | 'EL01'
  | 'HS01'
  | 'P01'
  | 'U00';

export const PLAN_SHEET_OPTIONS: { id: PlanSheetId; label: string; previewFile?: string }[] = [
  { id: 'all', label: 'Todos los planos / full build' },
  { id: 'A01', label: 'A01 — Planta arquitectónica', previewFile: 'A01_planta_arquitectonica.svg' },
  { id: 'E01', label: 'E01 — Cimentación', previewFile: 'E01_cimentacion.svg' },
  { id: 'E02', label: 'E02 — Estructura cubierta', previewFile: 'E02_estructura_cubierta.svg' },
  { id: 'EL01', label: 'EL01 — Planta eléctrica', previewFile: 'EL01_electrico.svg' },
  { id: 'HS01', label: 'HS01 — Hidrosanitario', previewFile: 'HS01_hidrosanitario.svg' },
  { id: 'P01', label: 'P01 — Presupuesto viabilidad', previewFile: 'P01_presupuesto_viabilidad.pdf' },
  { id: 'U00', label: 'U00 — Ubicación / asoleamiento', previewFile: 'U00_ubicacion_asoleamiento.png' },
];

/** Token pasado a studio_cli.py --scope */
const SHEET_SCOPE: Record<Exclude<PlanSheetId, 'all'>, string> = {
  A01: 'a01',
  E01: 'estructural',
  E02: 'estructural',
  EL01: 'electrico',
  HS01: 'hidrosanitario',
  P01: 'presupuesto',
  U00: 'u00',
};

export function planSheetToBuildScope(sheet: PlanSheetId, disciplina: DisciplineId): string {
  if (sheet === 'all') return 'all';
  return SHEET_SCOPE[sheet] ?? disciplina;
}

/** Varios planos → scope CSV para studio_cli (deduplica, p. ej. E01+E02 → estructural). */
export function planSheetsToBuildScope(
  sheets: PlanSheetId[],
  disciplina: DisciplineId,
): string {
  if (!sheets.length) {
    return planSheetToBuildScope(defaultPlanSheetForDiscipline(disciplina), disciplina);
  }
  if (sheets.includes('all')) return 'all';
  const tokens = new Set<string>();
  for (const id of sheets) {
    if (id === 'all') continue;
    tokens.add(SHEET_SCOPE[id] ?? disciplina);
  }
  if (!tokens.size) return planSheetToBuildScope(defaultPlanSheetForDiscipline(disciplina), disciplina);
  return [...tokens].join(',');
}

export function defaultPlanSheetForDiscipline(d: DisciplineId): PlanSheetId {
  switch (d) {
    case 'arquitectonico':
      return 'A01';
    case 'estructural':
      return 'E02';
    case 'electrico':
      return 'EL01';
    case 'hidrosanitario':
      return 'HS01';
    case 'presupuesto':
      return 'P01';
    default:
      return 'all';
  }
}