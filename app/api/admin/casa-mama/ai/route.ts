import type { DisciplineId } from '@/lib/casa-mama/costTracker';
import { BudgetCapError } from '@/lib/casa-mama/costTracker';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { DEFAULT_STUDIO_SLUG, getStudioProject } from '@/lib/casa-mama/studioProject';
import type { UiProfileKey } from '@/lib/casa-mama/aiRouter';
import { runStudioDiscipline } from '@/lib/casa-mama/studioPipeline';
import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';
import type { PlanSheetId } from '@/lib/casa-mama/planSheets';
import fs from 'fs';
import path from 'path';
import { ensureCasaMamaRuntime, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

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
    planSheets?: PlanSheetId[];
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
    } else if (getStudioProject() === DEFAULT_STUDIO_SLUG) {
      const bundle = path.join(process.cwd(), 'public', 'casa-mama', 'project_data.json');
      if (fs.existsSync(bundle)) projectContextJson = fs.readFileSync(bundle, 'utf-8');
    }
  }

  try {
    const result = await runStudioDiscipline({
      discipline: body.disciplina,
      instruction: body.instruccion.trim(),
      uiProfile: body.perfil ?? 'economy_hydrogen',
      forceNeonPrecision: body.forceNeonPrecision,
      projectContextJson,
      refinePayload: body.refinePayload ?? null,
      planSheets: body.planSheets,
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