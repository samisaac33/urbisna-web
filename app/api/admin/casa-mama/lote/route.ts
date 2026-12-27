import fs from 'fs';
import path from 'path';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { isRemoteStudio, remoteGetLote, remoteSaveLote } from '@/lib/casa-mama/studioRemote';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { CASA_MAMA_DATA, refreshPathConstants } from '@/lib/casa-mama/paths';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { runNeonFirstDraft, runPythonOnlyKickoffDraft } from '@/lib/casa-mama/studioPipeline';
import type { KickoffHuella, LoteProgram } from '@/lib/casa-mama/loteProgram';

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
      /** Con generateDraft: `full` (Python+Neon) o `python_only` (rápido, sin Neon). */
      draftMode?: 'full' | 'python_only';
      huella?: KickoffHuella | null;
    };
    const vertices = body.vertices ?? [];
    if (vertices.length < 3) {
      return jsonError('Mínimo 3 vértices con coordenadas válidas', 400);
    }
    if (body.generateDraft && (body.frente_edge == null || body.frente_edge < 0)) {
      return jsonError('Marque el frente del lote antes de generar el borrador', 400);
    }
    if (body.generateDraft && !body.huella?.vertices?.length) {
      return jsonError('Elija una silueta válida antes de generar el borrador', 400);
    }
    const payload = {
      name: body.name ?? 'Proyecto',
      vertices,
      retiros: body.retiros ?? { frontal_m: 1.8, lateral_m: 1.5, posterior_m: 3 },
      program: body.program ?? null,
      frente_edge: body.frente_edge ?? null,
      frente2_edge: body.frente2_edge ?? null,
      huella: body.huella ?? null,
      implant_draft: Boolean(body.generateDraft),
    };

    await ensureCasaMamaRuntime();
    refreshPathConstants();

    try {
      let loteResult: {
        area_m2?: number;
        n?: number;
        implant?: unknown;
        draft?: unknown;
      };
      if (isRemoteStudio()) {
        loteResult = (await remoteSaveLote(payload)) as typeof loteResult;
      } else {
        const jsonPath = path.join(CASA_MAMA_DATA, 'incoming_lote.json');
        fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
        fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf-8');
        loteResult = (await runStudioCli('lote', ['--json', jsonPath])) as typeof loteResult;
      }

      if (!body.generateDraft) {
        return Response.json({ ok: true, lote: loteResult, draft: null });
      }

      const mode = body.draftMode === 'python_only' ? 'python_only' : 'full';
      let neon: Record<string, unknown> | null = null;
      if (mode === 'python_only') {
        try {
          neon = await runPythonOnlyKickoffDraft();
        } catch (e) {
          neon = {
            autor: 'python_only' as const,
            error: e instanceof Error ? e.message : 'Borrador Python falló',
          };
        }
      } else {
        try {
          neon = await runNeonFirstDraft();
        } catch (e) {
          neon = {
            autor: 'python_fallback' as const,
            error: e instanceof Error ? e.message : 'Neon primer borrador falló',
          };
        }
      }

      const draft = {
        ...(typeof loteResult.draft === 'object' && loteResult.draft
          ? loteResult.draft
          : { draft: true, draftReady: true, implant: loteResult.implant }),
        ...neon,
      };
      return Response.json({ ok: true, lote: loteResult, draft });
    } catch (e) {
      return jsonError(e instanceof Error ? e.message : 'Error al guardar el lote', 500);
    }
  });
}
