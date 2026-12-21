import path from 'path';

/** Raíz del subproyecto House-as-Code (fuente de verdad YAML + motor Python). */
export const CASA_MAMA_ROOT = path.join(process.cwd(), 'proyectos', 'casa-mama');

export const CASA_MAMA_DATA = path.join(CASA_MAMA_ROOT, 'data');

export const AI_LEDGER_PATH = path.join(CASA_MAMA_DATA, 'ai_cost_ledger.json');

export const AI_BUDGET_PATH = path.join(CASA_MAMA_DATA, 'ai_budget.json');

export const AI_SNAPSHOTS_DIR = path.join(CASA_MAMA_DATA, 'snapshots');

export const AI_PRICING_PATH = path.join(CASA_MAMA_ROOT, 'config', 'ai_pricing.json');

export const PUBLIC_CASA_MAMA = path.join(process.cwd(), 'public', 'casa-mama');