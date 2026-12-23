import { suggestDraftInstructions } from '@/lib/casa-mama/aiRouter';
import {
  assertCanSpend,
  appendLedgerEntry,
  computeCostUsd,
  loadBudget,
  accumulatedUsd,
  BudgetCapError,
  type DisciplineId,
} from '@/lib/casa-mama/costTracker';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import { loadProjectContextJson } from '@/lib/casa-mama/projectContext';
import {
  compactProjectContextForSuggest,
  loadDraftA01Png,
} from '@/lib/casa-mama/draftVision';

export const runtime = 'nodejs';
export const maxDuration = 120;

const VALID: DisciplineId[] = [
  'arquitectonico',
  'estructural',
  'electrico',
  'hidrosanitario',
  'presupuesto',
];

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
    const body = (await request.json().catch(() => ({}))) as {
      disciplina?: DisciplineId;
    };
    const disciplina: DisciplineId = body.disciplina ?? 'arquitectonico';
    if (!VALID.includes(disciplina)) {
      return jsonError('Disciplina no válida', 400);
    }

    await ensureCasaMamaRuntime();
    refreshPathConstants();

    const projectContextJson = compactProjectContextForSuggest(
      await loadProjectContextJson(),
    );
    const planImage = disciplina === 'arquitectonico' ? await loadDraftA01Png() : null;

    try {
      assertCanSpend(0);
      const result = await suggestDraftInstructions({
        discipline: disciplina,
        projectContextJson,
        planImage,
      });
      const costUsd = computeCostUsd(result.model, result.usageMetadata);
      assertCanSpend(costUsd);
      appendLedgerEntry(
        {
          disciplina,
          modelo: `${result.model}:suggest`,
          thinking_level: 'medium',
          promptTokenCount: result.usageMetadata.promptTokenCount ?? 0,
          cachedContentTokenCount: result.usageMetadata.cachedContentTokenCount ?? 0,
          candidatesTokenCount: result.usageMetadata.candidatesTokenCount ?? 0,
          thoughtsTokenCount: result.usageMetadata.thoughtsTokenCount ?? 0,
          mock: result.mock,
          costUsd,
        },
        result.usageMetadata,
      );

      return Response.json({
        sugerencias: result.sugerencias,
        vistoA01: Boolean(planImage),
        lastCostUsd: costUsd,
        accumulatedUsd: accumulatedUsd(),
        capUsd: loadBudget().capUsd,
        mock: result.mock,
      });
    } catch (e) {
      if (e instanceof BudgetCapError) {
        return Response.json(
          {
            error: e.message,
            code: 'BUDGET_CAP',
            accumulatedUsd: e.accumulated,
            capUsd: e.cap,
          },
          { status: 402 },
        );
      }
      const msg = e instanceof Error ? e.message : 'Error al sugerir instrucciones';
      return jsonError(msg, 500);
    }
  });
}
