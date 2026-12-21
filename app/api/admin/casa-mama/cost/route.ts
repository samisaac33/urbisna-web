import {
  accumulatedUsd,
  loadBudget,
  loadLedger,
  saveBudget,
  summaryByDiscipline,
  summaryByModel,
} from '@/lib/casa-mama/costTracker';
import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { isMockMode } from '@/lib/casa-mama/aiRouter';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const ledger = loadLedger();
  const budget = loadBudget();
  const accumulated = accumulatedUsd(ledger);
  const last = ledger.entries[ledger.entries.length - 1];

  return Response.json({
    mockMode: isMockMode(),
    capUsd: budget.capUsd,
    accumulatedUsd: accumulated,
    remainingUsd: Math.max(0, budget.capUsd - accumulated),
    lastActionUsd: last?.costUsd ?? 0,
    lastEntry: last ?? null,
    byDiscipline: summaryByDiscipline(ledger),
    byModel: summaryByModel(ledger),
    entries: ledger.entries.slice(-50).reverse(),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const body = (await request.json()) as { capUsd?: number };
  if (typeof body.capUsd !== 'number' || body.capUsd < 0 || body.capUsd > 10_000) {
    return jsonError('capUsd inválido (0–10000)', 400);
  }
  const budget = loadBudget();
  budget.capUsd = Math.round(body.capUsd * 100) / 100;
  saveBudget(budget);
  return Response.json({ ok: true, capUsd: budget.capUsd });
}