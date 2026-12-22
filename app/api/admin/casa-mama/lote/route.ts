import fs from 'fs';
import path from 'path';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { isRemoteStudio, remoteGetLote, remoteSaveLote } from '@/lib/casa-mama/studioRemote';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { runStudioDiscipline } from '@/lib/casa-mama/studioPipeline';
import { CASA_MAMA_DATA, refreshPathConstants } from '@/lib/casa-mama/paths';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { compileKickoffInstruction, type LoteProgram } from '@/lib/casa-mama/loteProgram';
import { BudgetCapError } from '@/lib/casa-mama/costTracker';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(request: Request) {
  return withStudioRequest(request, async () => {
    try {
      if (isRemoteStudio()) {
        return Response.json(await remoteGetLote());
      }
      await ensureCasaMamaRuntime();
      refreshPathConstants();
      return Response.json({ vertices: [], program: null });
    } catch (e) {
      return jsonError(e instanceof Error ? e.message : 'No se pudo leer el lote', 500);
    }
  });
}

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
    const body = (await request.json()) as {
      name?: string;
      vertices?: { lat: number; lon: number }[];
      retiros?: { frontal_m: number; lateral_m: number; posterior_m: number };
      program?: LoteProgram;
      frente_edge?: number | null;
      frente2_edge?: number | null;
      generateDraft?: boolean;
      huella?: {
        tipo: string;
        vertices: { x: number; y: number }[];
        ancho_m: number;
        fondo_m: number;
        area_m2: number;
      } | null;
    };
    const vertices = body.vertices ?? [];
    if (vertices.length < 3) {
      return jsonError('Mínimo 3 vértices con coordenadas válidas', 400);
    }
    if (body.generateDraft && (body.frente_edge == null || body.frente_edge < 0)) {
      return jsonError('Marque el frente del lote antes de generar el borrador', 400);
    }
    if (body.generateDraft && !body.huella?.vertices?.length) {
      return jsonError('Elija una de las 3 siluetas antes de generar el borrador', 400);
    }
    const payload = {
      name: body.name ?? 'Proyecto',
      vertices,
      retiros: body.retiros ?? { frontal_m: 1.8, lateral_m: 1.5, posterior_m: 3 },
      program: body.program ?? null,
      frente_edge: body.frente_edge ?? null,
      frente2_edge: body.frente2_edge ?? null,
      huella: body.huella ?? null,
    };

    await ensureCasaMamaRuntime();
    refreshPathConstants();

    try {
      let loteResult: { area_m2?: number; n?: number };
      if (isRemoteStudio()) {
        loteResult = (await remoteSaveLote(payload)) as { area_m2?: number; n?: number };
      } else {
        const jsonPath = path.join(CASA_MAMA_DATA, 'incoming_lote.json');
        fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
        fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf-8');
        loteResult = (await runStudioCli('lote', ['--json', jsonPath])) as {
          area_m2?: number;
          n?: number;
        };
      }

      if (!body.generateDraft) {
        return Response.json({ ok: true, lote: loteResult, draft: null });
      }

      const n = loteResult.n ?? vertices.length;
      const fe = payload.frente_edge;
      const fe2 = payload.frente2_edge;
      const instruction = compileKickoffInstruction({
        name: payload.name,
        areaM2: loteResult.area_m2 ?? 0,
        n,
        program: body.program as LoteProgram,
        retiros: payload.retiros,
        frente:
          fe != null
            ? { desde: fe + 1, hasta: (fe + 1) % n + 1 }
            : null,
        frente2:
          fe2 != null
            ? { desde: fe2 + 1, hasta: (fe2 + 1) % n + 1 }
            : null,
        huella: payload.huella,
      });
      const draft = await runStudioDiscipline({
        discipline: 'arquitectonico',
        instruction,
        uiProfile: 'tweak_neon_medium',
        projectContextJson: JSON.stringify({ kickoff: payload, lote: loteResult }),
        planSheet: 'A01',
      });
      return Response.json({ ok: true, lote: loteResult, draft });
    } catch (e) {
      if (e instanceof BudgetCapError) {
        return Response.json(
          { error: e.message, code: 'BUDGET_CAP', accumulatedUsd: e.accumulated, capUsd: e.cap },
          { status: 402 },
        );
      }
      return jsonError(e instanceof Error ? e.message : 'Error al guardar el lote', 500);
    }
  });
}
