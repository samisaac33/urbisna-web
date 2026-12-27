import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { assistKickoff } from '@/lib/casa-mama/aiRouter';
import {
  assertCanSpend,
  appendLedgerEntry,
  computeCostUsd,
  loadBudget,
  accumulatedUsd,
  BudgetCapError,
} from '@/lib/casa-mama/costTracker';
import {
  applyKickoffPatch,
  defaultKickoffChips,
  feasibility,
  localAssistTurn,
  openingBrief,
  parseChipPatchJson,
  sanitizeKickoffPatch,
  type KickoffChip,
  type LotBrief,
} from '@/lib/casa-mama/kickoffFeasibility';
import {
  kickoffConstraintBlock,
  mergeKickoffTurnPatches,
} from '@/lib/casa-mama/kickoffCoherence';
import { mergeProgram, type LoteProgram } from '@/lib/casa-mama/loteProgram';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
    const body = (await request.json().catch(() => ({}))) as {
      message?: string;
      program?: Partial<LoteProgram>;
      lot?: Partial<LotBrief>;
      bootstrap?: boolean;
    };
    const program = mergeProgram(body.program);
    const brief: LotBrief = {
      loteArea: Number(body.lot?.loteArea) || 0,
      zonaArea: Number(body.lot?.zonaArea) || 0,
      frenteM: Number(body.lot?.frenteM) || 0,
      fondoM: Number(body.lot?.fondoM) || 0,
    };
    const message = String(body.message ?? '').trim();

    await ensureCasaMamaRuntime();
    refreshPathConstants();

    if (body.bootstrap || !message) {
      const f = feasibility(brief, program);
      return Response.json({
        reply: openingBrief(brief, program),
        program_patch: {},
        chips: defaultKickoffChips(brief, program),
        notes: f.notes,
        mock: true,
      });
    }

    const local = localAssistTurn({ message, program, brief });
    const nextLocal = applyKickoffPatch(program, local.program_patch);

    try {
      assertCanSpend(0);
      const constraints = kickoffConstraintBlock(brief, nextLocal);
      const result = await assistKickoff({
        userMessage: message,
        programJson: JSON.stringify(nextLocal),
        lotJson: JSON.stringify(brief),
        feasibilityNotes: `${local.notes.join(' ') || 'ok'}\n${constraints}`,
      });

      if (result.mock) {
        return Response.json({
          reply: local.reply,
          program_patch: local.program_patch,
          chips: local.chips,
          notes: local.notes,
          mock: true,
        });
      }

      const llmPatch = sanitizeKickoffPatch(result.llm.program_patch);
      const program_patch = mergeKickoffTurnPatches(
        program,
        brief,
        local.program_patch,
        llmPatch,
      );
      const llmChips: KickoffChip[] = (result.llm.chips ?? [])
        .map((c) => ({
          id: String(c.id || c.label || 'chip').slice(0, 40),
          label: String(c.label || '').slice(0, 48),
          patch: parseChipPatchJson(c.patch_json),
        }))
        .filter((c) => c.label && Object.keys(c.patch).length > 0)
        .slice(0, 5);
      const afterMerge = applyKickoffPatch(program, program_patch);
      const chips = defaultKickoffChips(brief, afterMerge)
        .concat(llmChips)
        .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
        .slice(0, 8);

      const costUsd = computeCostUsd(result.model, result.usageMetadata);
      assertCanSpend(costUsd);
      appendLedgerEntry(
        {
          disciplina: 'arquitectonico',
          modelo: `${result.model}:kickoff-assist`,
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

      const fAfter = feasibility(brief, afterMerge);
      const reply =
        fAfter.notes.length > 0
          ? `${result.llm.reply || local.reply}\n${fAfter.notes.join('\n')}`
          : result.llm.reply || local.reply;

      return Response.json({
        reply,
        program_patch,
        chips,
        notes: fAfter.notes,
        mock: false,
        lastCostUsd: costUsd,
        accumulatedUsd: accumulatedUsd(),
        capUsd: loadBudget().capUsd,
      });
    } catch (e) {
      if (e instanceof BudgetCapError) {
        return Response.json(
          {
            reply: local.reply,
            program_patch: local.program_patch,
            chips: local.chips,
            notes: local.notes,
            mock: true,
            error: e.message,
            code: 'BUDGET_CAP',
            accumulatedUsd: e.accumulated,
            capUsd: e.cap,
          },
          { status: 200 },
        );
      }
      return jsonError(e instanceof Error ? e.message : 'No se pudo asistir el kickoff', 500);
    }
  });
}
