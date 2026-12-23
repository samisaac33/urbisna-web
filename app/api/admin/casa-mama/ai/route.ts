import type { DisciplineId } from '@/lib/casa-mama/costTracker';
import { BudgetCapError } from '@/lib/casa-mama/costTracker';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import type { UiProfileKey } from '@/lib/casa-mama/aiRouter';
import { runStudioDiscipline } from '@/lib/casa-mama/studioPipeline';
import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';
import type { PlanSheetId } from '@/lib/casa-mama/planSheets';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import { loadProjectContextJson } from '@/lib/casa-mama/projectContext';
import { loadDraftA01Png } from '@/lib/casa-mama/draftVision';

export const runtime = 'nodejs';
export const maxDuration = 300;

const VALID: DisciplineId[] = [
  'arquitectonico',
  'estructural',
  'electrico',
  'hidrosanitario',
  'presupuesto',
];

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
  const body = (await request.json()) as {
    disciplina: DisciplineId;
    instruccion: string;
    perfil?: UiProfileKey;
    forceNeonPrecision?: boolean;
    refinePayload?: InstructionRefinePayload | null;
    planSheet?: PlanSheetId;
    autoFixAlertas?: boolean;
  };

  if (!VALID.includes(body.disciplina)) {
    return jsonError('Disciplina no válida', 400);
  }
  if (!body.instruccion?.trim()) {
    return jsonError('Instrucción vacía', 400);
  }

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const projectContextJson = await loadProjectContextJson();
  const planImage =
    body.disciplina === 'arquitectonico' ? await loadDraftA01Png() : null;

  try {
    const result = await runStudioDiscipline({
      discipline: body.disciplina,
      instruction: body.instruccion.trim(),
      uiProfile: body.perfil ?? 'economy_hydrogen',
      forceNeonPrecision: body.forceNeonPrecision,
      projectContextJson,
      refinePayload: body.refinePayload ?? null,
      planSheet: body.planSheet,
      planImage,
      autoFixAlertas: body.autoFixAlertas,
    });
    return Response.json(result);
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
    const msg = e instanceof Error ? e.message : 'Error en Estudio IA';
    return jsonError(msg, 500);
  }
  });
}