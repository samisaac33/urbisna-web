import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  accumulatedUsd,
  appendLedgerEntry,
  BudgetCapError,
  loadBudget,
  saveBudget,
} from '@/lib/casa-mama/costTracker';

const DATA = path.join(process.cwd(), 'proyectos/casa-mama/data');
const LEDGER = path.join(DATA, 'ai_cost_ledger.json');
const BUDGET = path.join(DATA, 'ai_budget.json');

describe('budget cap guardrail', () => {
  let ledgerBackup: string | null = null;
  let budgetBackup: string | null = null;

  beforeEach(() => {
    if (fs.existsSync(LEDGER)) ledgerBackup = fs.readFileSync(LEDGER, 'utf-8');
    if (fs.existsSync(BUDGET)) budgetBackup = fs.readFileSync(BUDGET, 'utf-8');
    fs.mkdirSync(DATA, { recursive: true });
    saveBudget({ version: 1, capUsd: 0.05 });
    fs.writeFileSync(LEDGER, JSON.stringify({ version: 1, entries: [] }), 'utf-8');
  });

  afterEach(() => {
    if (ledgerBackup !== null) fs.writeFileSync(LEDGER, ledgerBackup);
    else if (fs.existsSync(LEDGER)) fs.unlinkSync(LEDGER);
    if (budgetBackup !== null) fs.writeFileSync(BUDGET, budgetBackup);
    else if (fs.existsSync(BUDGET)) fs.unlinkSync(BUDGET);
  });

  it('bloquea transacción que supera el tope', () => {
    appendLedgerEntry({
      disciplina: 'arquitectonico',
      modelo: 'gemini-4-hydrogen',
      thinking_level: 'medium',
      promptTokenCount: 1000,
      cachedContentTokenCount: 0,
      candidatesTokenCount: 100,
      thoughtsTokenCount: 0,
      mock: true,
      costUsd: 0.03,
    });
    expect(accumulatedUsd()).toBeCloseTo(0.03, 4);
    expect(() =>
      appendLedgerEntry({
        disciplina: 'arquitectonico',
        modelo: 'gemini-4-hydrogen',
        thinking_level: 'medium',
        promptTokenCount: 1000,
        cachedContentTokenCount: 0,
        candidatesTokenCount: 100,
        thoughtsTokenCount: 0,
        mock: true,
        costUsd: 0.03,
      }),
    ).toThrow(BudgetCapError);
    expect(loadBudget().capUsd).toBe(0.05);
  });
});