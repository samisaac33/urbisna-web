import fs from 'fs';
import path from 'path';
import {
  AI_BUDGET_PATH,
  AI_LEDGER_PATH,
  AI_PRICING_PATH,
  refreshPathConstants,
} from '@/lib/casa-mama/paths';
import { persistCostStateToRemote } from '@/lib/casa-mama/costPersistence';

export type DisciplineId =
  | 'arquitectonico'
  | 'estructural'
  | 'electrico'
  | 'hidrosanitario'
  | 'presupuesto'
  | 'render';

export type UsageMetadataLike = {
  promptTokenCount?: number;
  cachedContentTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
};

export type PricingTable = {
  currency: string;
  per_million_tokens: Record<
    string,
    { input: number; cachedInput: number; output: number }
  >;
  image_generation_usd: Record<string, number>;
};

export type LedgerEntry = {
  id: string;
  timestamp: string;
  disciplina: DisciplineId;
  modelo: string;
  thinking_level: string;
  promptTokenCount: number;
  cachedContentTokenCount: number;
  candidatesTokenCount: number;
  thoughtsTokenCount: number;
  costUsd: number;
  mock?: boolean;
  nota?: string;
};

export type LedgerFile = {
  version: 1;
  entries: LedgerEntry[];
};

export type BudgetFile = {
  version: 1;
  capUsd: number;
};

const DEFAULT_CAP_USD = 10.0;

function ensureDataDir() {
  refreshPathConstants();
  const dir = path.dirname(AI_LEDGER_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadPricing(): PricingTable {
  const raw = fs.readFileSync(AI_PRICING_PATH, 'utf-8');
  return JSON.parse(raw) as PricingTable;
}

/** Fórmula de costo USD según usageMetadata y tarifas configurables. */
export function computeCostUsd(
  model: string,
  usage: UsageMetadataLike,
  pricing?: PricingTable,
  imageFlatUsd?: number,
): number {
  if (imageFlatUsd !== undefined) {
    return Math.round(imageFlatUsd * 1_000_000) / 1_000_000;
  }
  const rates = (pricing ?? loadPricing()).per_million_tokens[model];
  if (!rates) {
    throw new Error(`Modelo sin tarifa en ai_pricing.json: ${model}`);
  }
  const prompt = usage.promptTokenCount ?? 0;
  const cached = usage.cachedContentTokenCount ?? 0;
  const output = usage.candidatesTokenCount ?? 0;
  const thinking = usage.thoughtsTokenCount ?? 0;
  const inputNuevo = Math.max(0, prompt - cached);
  const costUsd =
    (inputNuevo / 1e6) * rates.input +
    (cached / 1e6) * rates.cachedInput +
    ((output + thinking) / 1e6) * rates.output;
  return Math.round(costUsd * 1_000_000) / 1_000_000;
}

export function loadLedger(): LedgerFile {
  ensureDataDir();
  if (!fs.existsSync(AI_LEDGER_PATH)) {
    return { version: 1, entries: [] };
  }
  return JSON.parse(fs.readFileSync(AI_LEDGER_PATH, 'utf-8')) as LedgerFile;
}

export function saveLedger(ledger: LedgerFile) {
  ensureDataDir();
  fs.writeFileSync(AI_LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf-8');
  void persistCostStateToRemote();
}

export function loadBudget(): BudgetFile {
  ensureDataDir();
  if (!fs.existsSync(AI_BUDGET_PATH)) {
    return { version: 1, capUsd: DEFAULT_CAP_USD };
  }
  return JSON.parse(fs.readFileSync(AI_BUDGET_PATH, 'utf-8')) as BudgetFile;
}

export function saveBudget(budget: BudgetFile) {
  ensureDataDir();
  fs.writeFileSync(AI_BUDGET_PATH, JSON.stringify(budget, null, 2), 'utf-8');
  void persistCostStateToRemote();
}

export function accumulatedUsd(ledger?: LedgerFile): number {
  const l = ledger ?? loadLedger();
  const sum = l.entries.reduce((a, e) => a + e.costUsd, 0);
  return Math.round(sum * 1_000_000) / 1_000_000;
}

export function canSpend(additionalUsd: number): { allowed: boolean; accumulated: number; cap: number } {
  const cap = loadBudget().capUsd;
  const accumulated = accumulatedUsd();
  return {
    allowed: accumulated + additionalUsd <= cap + 1e-9,
    accumulated,
    cap,
  };
}

export function assertCanSpend(estimatedUsd = 0) {
  const { allowed, accumulated, cap } = canSpend(estimatedUsd);
  if (!allowed) {
    throw new BudgetCapError(accumulated, cap);
  }
}

export class BudgetCapError extends Error {
  accumulated: number;
  cap: number;
  constructor(accumulated: number, cap: number) {
    super(
      `Tope de gasto IA alcanzado: $${accumulated.toFixed(2)} / $${cap.toFixed(2)} USD`,
    );
    this.name = 'BudgetCapError';
    this.accumulated = accumulated;
    this.cap = cap;
  }
}

export function appendLedgerEntry(
  entry: Omit<LedgerEntry, 'id' | 'timestamp' | 'costUsd'> & {
    costUsd?: number;
  },
  usage?: UsageMetadataLike,
  imageFlatUsd?: number,
): LedgerEntry {
  assertCanSpend(entry.costUsd ?? 0);
  const costUsd =
    entry.costUsd ??
    (usage ? computeCostUsd(entry.modelo, usage, undefined, imageFlatUsd) : 0);
  const before = canSpend(costUsd);
  if (!before.allowed) {
    throw new BudgetCapError(before.accumulated, before.cap);
  }

  const full: LedgerEntry = {
    id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    timestamp: new Date().toISOString(),
    costUsd,
    ...entry,
  };
  const ledger = loadLedger();
  ledger.entries.push(full);
  saveLedger(ledger);
  return full;
}

export function summaryByDiscipline(ledger?: LedgerFile) {
  const l = ledger ?? loadLedger();
  const by: Record<string, { total: number; count: number }> = {};
  for (const e of l.entries) {
    if (!by[e.disciplina]) by[e.disciplina] = { total: 0, count: 0 };
    by[e.disciplina].total += e.costUsd;
    by[e.disciplina].count += 1;
  }
  return by;
}

export function summaryByModel(ledger?: LedgerFile) {
  const l = ledger ?? loadLedger();
  const by: Record<string, { total: number; count: number }> = {};
  for (const e of l.entries) {
    const key = `${e.modelo} (${e.thinking_level})`;
    if (!by[key]) by[key] = { total: 0, count: 0 };
    by[key].total += e.costUsd;
    by[key].count += 1;
  }
  return by;
}