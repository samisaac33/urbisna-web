import path from 'path';
import {
  getCasaMamaDataDir,
  getCasaMamaRoot,
  getPublicCasaMamaDir,
} from '@/lib/casa-mama/runtime';

/** @deprecated use getCasaMamaRoot() after ensureCasaMamaRuntime */
export let CASA_MAMA_ROOT = path.join(process.cwd(), 'proyectos', 'casa-mama');
export let CASA_MAMA_DATA = path.join(CASA_MAMA_ROOT, 'data');
export let AI_LEDGER_PATH = path.join(CASA_MAMA_DATA, 'ai_cost_ledger.json');
export let AI_BUDGET_PATH = path.join(CASA_MAMA_DATA, 'ai_budget.json');
export let AI_SNAPSHOTS_DIR = path.join(CASA_MAMA_DATA, 'snapshots');
export let AI_PRICING_PATH = path.join(CASA_MAMA_ROOT, 'config', 'ai_pricing.json');
export let PUBLIC_CASA_MAMA = path.join(process.cwd(), 'public', 'casa-mama');

export function refreshPathConstants(): void {
  const root = getCasaMamaRoot();
  const data = getCasaMamaDataDir();
  CASA_MAMA_ROOT = root;
  CASA_MAMA_DATA = data;
  AI_LEDGER_PATH = path.join(data, 'ai_cost_ledger.json');
  AI_BUDGET_PATH = path.join(data, 'ai_budget.json');
  AI_SNAPSHOTS_DIR = path.join(data, 'snapshots');
  AI_PRICING_PATH = path.join(root, 'config', 'ai_pricing.json');
  PUBLIC_CASA_MAMA = getPublicCasaMamaDir();
}