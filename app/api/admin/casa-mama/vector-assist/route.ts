import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { analyzeVectorPlan } from '@/lib/casa-mama/aiRouter';
import {
  assertCanSpend,
  appendLedgerEntry,
  computeCostUsd,
  loadBudget,
  accumulatedUsd,
  BudgetCapError,
} from '@/lib/casa-mama/costTracker';
import { loadDraftA01Png } from '@/lib/casa-mama/draftVision';
import { loadProjectContextJson } from '@/lib/casa-mama/projectContext';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import {
  applyDraftArquitectura,
  buildDraftArquitecturaA01,
  verifyDraftArquitectura,
} from '@/lib/casa-mama/draftArquitectura';
import { refineDraftPlanImage } from '@/lib/casa-mama/studioPipeline';
import { mergeProgram, type LoteProgram } from '@/lib/casa-mama/loteProgram';
import {
  confirmationSummary,
  proposalToArchitecturalPayload,
  sanitizeVectorProposal,
  type VectorAssistContext,
  type VectorProposal,
} from '@/lib/casa-mama/vectorAssist';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'analyze' | 'confirm' | 'refine_image';
      program?: Partial<LoteProgram>;
      frame?: { W?: number; D?: number };
      proposal?: VectorProposal;
      force?: boolean;
      instruction?: string;
    };
    const action = body.action ?? 'analyze';
    const program = mergeProgram(body.program);
    const W = Number(body.frame?.W) || 0;
    const D = Number(body.frame?.D) || 0;
    if (W < 2 || D < 2) {
      return jsonError('Marco local W×D inválido (necesita silueta implantada)', 400);
    }

    const ctx: VectorAssistContext = {
      W,
      D,
      habitaciones: program.habitaciones,
      banos: program.banos,
      areaConstruccionM2: program.areaConstruccionM2,
    };

    await ensureCasaMamaRuntime();
    refreshPathConstants();

    if (action === 'refine_image') {
      const instruction = String(body.instruction ?? '').trim();
      if (instruction.length < 4) {
        return jsonError('Escriba cómo quiere ajustar la planta (mín. 4 caracteres)', 400);
      }
      if (!(await loadDraftA01Png())) {
        return jsonError('Primero prepare la imagen base.', 400);
      }
      try {
        const result = await refineDraftPlanImage({
          instruction,
          W,
          D,
          program,
        });
        return Response.json({
          ok: true,
          mock: result.mock,
          message: 'Imagen actualizada. Revise y analice de nuevo si cambió mucho.',
        });
      } catch (e) {
        if (e instanceof BudgetCapError) {
          return jsonError(e.message, 402);
        }
        return jsonError(e instanceof Error ? e.message : 'No se pudo pulir la imagen', 500);
      }
    }

    if (action === 'confirm') {
      const proposal = body.proposal;
      if (!proposal?.rooms?.length) {
        return jsonError('No hay propuesta de recintos para confirmar', 400);
      }
      const blocking = proposal.questions?.filter((q) => q.blocking) ?? [];
      if (blocking.length && !body.force) {
        return jsonError(
          `Resuelva ${blocking.length} pregunta(s) antes de materializar, o envíe force: true.`,
          409,
        );
      }
      if (!proposal.ready_to_confirm && !body.force) {
        return jsonError(
          'La propuesta aún no está lista. Responda las preguntas o confirme con force: true.',
          409,
        );
      }
      try {
        const payload = proposalToArchitecturalPayload(proposal);
        await applyDraftArquitectura(payload);
        await buildDraftArquitecturaA01();
        const ver = await verifyDraftArquitectura();
        return Response.json({
          ok: true,
          summary: confirmationSummary(proposal, ctx),
          alertas: ver.alertas ?? [],
          draftReady: true,
        });
      } catch (e) {
        return jsonError(e instanceof Error ? e.message : 'No se pudo materializar la planta', 500);
      }
    }

    const img = await loadDraftA01Png();
    if (!img) {
      return jsonError(
        'No hay imagen de planta borrador. Use «Preparar imagen» (borrador Python) antes de vectorizar.',
        400,
      );
    }

    const projectContextJson = await loadProjectContextJson();

    try {
      assertCanSpend(0);
      const result = await analyzeVectorPlan({
        programJson: projectContextJson,
        frameJson: JSON.stringify({ W, D, sistema: 'marco_local' }),
        planImage: img,
      });

      const proposal = sanitizeVectorProposal(result.llm, ctx);

      if (!result.mock) {
        const costUsd = computeCostUsd(result.model, result.usageMetadata);
        assertCanSpend(costUsd);
        appendLedgerEntry(
          {
            disciplina: 'arquitectonico',
            modelo: `${result.model}:vector-assist`,
            thinking_level: 'medium',
            promptTokenCount: result.usageMetadata.promptTokenCount ?? 0,
            cachedContentTokenCount: result.usageMetadata.cachedContentTokenCount ?? 0,
            candidatesTokenCount: result.usageMetadata.candidatesTokenCount ?? 0,
            thoughtsTokenCount: result.usageMetadata.thoughtsTokenCount ?? 0,
            mock: false,
            costUsd,
          },
          result.usageMetadata,
        );
      }

      return Response.json({
        proposal,
        mock: result.mock,
        planSource: img.source,
        lastCostUsd: result.mock
          ? 0
          : computeCostUsd(result.model, result.usageMetadata),
        accumulatedUsd: accumulatedUsd(),
        capUsd: loadBudget().capUsd,
      });
    } catch (e) {
      if (e instanceof BudgetCapError) {
        return jsonError(e.message, 402);
      }
      return jsonError(e instanceof Error ? e.message : 'Análisis de planta falló', 500);
    }
  });
}