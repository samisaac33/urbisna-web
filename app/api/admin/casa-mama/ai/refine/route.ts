import { refineUserInstruction, type UiProfileKey } from '@/lib/casa-mama/aiRouter';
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
import { ensureCasaMamaRuntime, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import fs from 'fs';
import path from 'path';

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
  const body = (await request.json()) as {
    disciplina: DisciplineId;
    instruccion: string;
    perfil?: UiProfileKey;
  };

  if (!VALID.includes(body.disciplina)) {
    return jsonError('Disciplina no válida', 400);
  }
  if (!body.instruccion?.trim()) {
    return jsonError('Instrucción vacía', 400);
  }

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  let projectContextJson = '{}';
  const ctxPath = path.join(getPublicCasaMamaDir(), 'project_data.json');
  if (fs.existsSync(ctxPath)) {
    projectContextJson = fs.readFileSync(ctxPath, 'utf-8');
  } else {
    const { isRemoteStudio, fetchRemoteArtifact } = await import('@/lib/casa-mama/studioRemote');
    if (isRemoteStudio()) {
      const res = await fetchRemoteArtifact('project_data.json');
      if (res.ok) projectContextJson = await res.text();
    }
  }

  try {
    assertCanSpend(0);
    const result = await refineUserInstruction({
      discipline: body.disciplina,
      userInstruction: body.instruccion.trim(),
      projectContextJson,
      uiProfile: body.perfil,
    });
    const costUsd = computeCostUsd(result.model, result.usageMetadata);
    assertCanSpend(costUsd);
    appendLedgerEntry(
      {
        disciplina: body.disciplina,
        modelo: `${result.model}:refine`,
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
      refined: result.refined,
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
    const msg = e instanceof Error ? e.message : 'Error al refinar instrucción';
    return jsonError(msg, 500);
  }
  });
}