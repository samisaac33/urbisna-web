import fs from 'fs';
import path from 'path';
import {
  accumulatedUsd,
  appendLedgerEntry,
  assertCanSpend,
  computeCostUsd,
  loadBudget,
  loadPricing,
  type DisciplineId,
} from '@/lib/casa-mama/costTracker';
import {
  generateDisciplineJson,
  isMockMode,
  type UiProfileKey,
} from '@/lib/casa-mama/aiRouter';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { createSnapshot } from '@/lib/casa-mama/snapshots';
import {
  applyDraftArquitectura,
  buildDraftArquitecturaA01,
  packKickoffRooms,
  verifyDraftArquitectura,
} from '@/lib/casa-mama/draftArquitectura';
import { mergeRefineIntoArchitecturalPayload } from '@/lib/casa-mama/mergeRefinePayload';
import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';
import { A01_PNG, loadDraftA01Png, type DraftPlanImage } from '@/lib/casa-mama/draftVision';
import { planSheetToBuildScope, type PlanSheetId } from '@/lib/casa-mama/planSheets';
import { CASA_MAMA_DATA, PUBLIC_CASA_MAMA, refreshPathConstants } from '@/lib/casa-mama/paths';
import { ensureCasaMamaRuntime, getCasaMamaDataDir } from '@/lib/casa-mama/runtime';
import { loadProjectContextJson } from '@/lib/casa-mama/projectContext';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';
import {
  firstDraftInstruction,
  neonLayoutAccepted,
  programaGateFailed,
} from '@/lib/casa-mama/neonFirstDraft';
import {
  alertasError,
  instructionParaCorregirAlertas,
  type StudioAlerta,
} from '@/lib/casa-mama/autoAlertFix';

export type StudioRunResult = {
  disciplina: DisciplineId;
  json: unknown;
  mock: boolean;
  lastCostUsd: number;
  accumulatedUsd: number;
  capUsd: number;
  alertas: Array<Record<string, unknown>>;
  snapshotId: string;
  buildOk: boolean;
  draft?: boolean;
  draftReady?: boolean;
  autoAlertFixIntentos?: number;
};

export async function runStudioDiscipline(params: {
  discipline: DisciplineId;
  instruction: string;
  uiProfile: UiProfileKey;
  forceNeonPrecision?: boolean;
  projectContextJson?: string;
  refinePayload?: InstructionRefinePayload | null;
  planSheet?: PlanSheetId;
  planImage?: DraftPlanImage | null;
  /** Arquitectónico: un reintento Neon si verify devuelve errores (default true). */
  autoFixAlertas?: boolean;
}): Promise<StudioRunResult> {
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  assertCanSpend(0);

  const refineJson = params.refinePayload
    ? JSON.stringify(params.refinePayload)
    : undefined;

  const gen = await generateDisciplineJson({
      discipline: params.discipline,
      userInstruction: params.instruction,
      uiProfile: params.uiProfile,
      forceNeonPrecision: params.forceNeonPrecision,
      projectContextJson: params.projectContextJson,
      refineContextJson: refineJson,
      planImage: params.planImage,
  });

  const costUsd = computeCostUsd(gen.model, gen.usageMetadata);
  assertCanSpend(costUsd);
  appendLedgerEntry(
    {
      disciplina: params.discipline,
      modelo: gen.model,
      thinking_level: gen.thinkingLevel,
      promptTokenCount: gen.usageMetadata.promptTokenCount ?? 0,
      cachedContentTokenCount: gen.usageMetadata.cachedContentTokenCount ?? 0,
      candidatesTokenCount: gen.usageMetadata.candidatesTokenCount ?? 0,
      thoughtsTokenCount: gen.usageMetadata.thoughtsTokenCount ?? 0,
      mock: gen.mock,
    },
    gen.usageMetadata,
  );

  let appliedJson: unknown = gen.json;
  if (params.discipline === 'arquitectonico') {
    appliedJson = mergeRefineIntoArchitecturalPayload(gen.json, params.refinePayload);
  }

  fs.mkdirSync(CASA_MAMA_DATA, { recursive: true });
  const jsonPath = path.join(CASA_MAMA_DATA, `incoming_${params.discipline}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(appliedJson, null, 2), 'utf-8');

  const buildScope = planSheetToBuildScope(
    params.planSheet ?? 'all',
    params.discipline,
  );

  if (params.discipline === 'arquitectonico') {
    let applied = appliedJson;
    let mock = gen.mock;
    let totalCost = costUsd;
    let alertas: StudioAlerta[] = [];
    let autoAlertFixIntentos = 0;

    const applyBuildVerify = async () => {
      await applyDraftArquitectura(applied);
      await buildDraftArquitecturaA01();
      const ver = await verifyDraftArquitectura();
      alertas = (ver.alertas ?? []) as StudioAlerta[];
    };

    await applyBuildVerify();

    const mayAutoFix = params.autoFixAlertas !== false;
    if (mayAutoFix && alertasError(alertas).length > 0) {
      try {
        autoAlertFixIntentos = 1;
        const ctxFix = await loadProjectContextJson();
        const imgFix = await loadDraftA01Png();
        const genFix = await generateDisciplineJson({
          discipline: 'arquitectonico',
          userInstruction: instructionParaCorregirAlertas(alertas),
          uiProfile: params.uiProfile,
          forceNeonPrecision: params.forceNeonPrecision,
          projectContextJson: ctxFix,
          planImage: imgFix,
        });
        const costFix = computeCostUsd(genFix.model, genFix.usageMetadata);
        assertCanSpend(costFix);
        appendLedgerEntry(
          {
            disciplina: 'arquitectonico',
            modelo: `${genFix.model}:auto_alertas`,
            thinking_level: genFix.thinkingLevel,
            promptTokenCount: genFix.usageMetadata.promptTokenCount ?? 0,
            cachedContentTokenCount: genFix.usageMetadata.cachedContentTokenCount ?? 0,
            candidatesTokenCount: genFix.usageMetadata.candidatesTokenCount ?? 0,
            thoughtsTokenCount: genFix.usageMetadata.thoughtsTokenCount ?? 0,
            mock: genFix.mock,
            costUsd: costFix,
          },
          genFix.usageMetadata,
        );
        mock = genFix.mock;
        totalCost += costFix;
        applied =
          typeof genFix.json === 'object' && genFix.json
            ? { ...(genFix.json as Record<string, unknown>), accion: 'corregir_alertas' }
            : genFix.json;
        await applyBuildVerify();
      } catch {
        autoAlertFixIntentos = 0;
      }
    }

    return {
      disciplina: params.discipline,
      json: applied,
      mock,
      lastCostUsd: totalCost,
      accumulatedUsd: accumulatedUsd(),
      capUsd: loadBudget().capUsd,
      alertas,
      snapshotId: '',
      buildOk: true,
      draft: true,
      draftReady: true,
      autoAlertFixIntentos,
    };
  }

  const snapshot = await createSnapshot(params.discipline);
  await runStudioCli('apply', ['--discipline', params.discipline, '--json', jsonPath]);

  const ver = (await runStudioCli('verify')) as {
    alertas: Array<Record<string, unknown>>;
  };
  const alertas = ver.alertas ?? [];

  let buildOk = true;
  try {
    await runStudioCli('build', ['--scope', buildScope]);
  } catch {
    buildOk = false;
  }

  return {
    disciplina: params.discipline,
    json: appliedJson,
    mock: gen.mock,
    lastCostUsd: costUsd,
    accumulatedUsd: accumulatedUsd(),
    capUsd: loadBudget().capUsd,
    alertas,
    snapshotId: snapshot.id,
    buildOk,
  };
}

export async function runRenderPipeline(params: {
  prompt: string;
  disciplina?: DisciplineId;
}): Promise<{ url: string; costUsd: number; mock: boolean }> {
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  assertCanSpend(0);
  const { generateRenderImage, isMockMode } = await import('@/lib/casa-mama/aiRouter');
  const pricing = loadPricing();
  const img = await generateRenderImage({ prompt: params.prompt });
  const model = process.env.GEMINI_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
  const flat =
    pricing.image_generation_usd[model] ?? pricing.image_generation_usd.default ?? 0.04;

  appendLedgerEntry({
    disciplina: params.disciplina ?? 'render',
    modelo: model,
    thinking_level: 'n/a',
    promptTokenCount: 0,
    cachedContentTokenCount: 0,
    candidatesTokenCount: 0,
    thoughtsTokenCount: 0,
    mock: img.mock || isMockMode(),
    costUsd: flat,
    nota: 'Generación de imagen',
  });

  const ext = img.mimeType.includes('svg') ? 'svg' : 'png';
  const fname = `render_ia_${Date.now()}.${ext}`;
  const dest = path.join(PUBLIC_CASA_MAMA, fname);
  fs.mkdirSync(PUBLIC_CASA_MAMA, { recursive: true });
  fs.writeFileSync(dest, Buffer.from(img.imageBase64, 'base64'));
  return {
    url: `/api/admin/casa-mama/static/${fname}`,
    costUsd: flat,
    mock: img.mock,
  };
}

export type NeonFirstDraftResult = {
  autor: 'neon' | 'python_fallback';
  intentos: number;
  lastCostUsd: number;
  accumulatedUsd: number;
  capUsd: number;
  alertas: Array<Record<string, unknown>>;
  mock: boolean;
  draft: true;
  draftReady: true;
};

async function publishPythonBase(
  intentos: number,
  lastCostUsd: number,
  mock: boolean,
): Promise<NeonFirstDraftResult> {
  await packKickoffRooms();
  const ver = await verifyDraftArquitectura();
  return {
    autor: 'python_fallback',
    intentos,
    lastCostUsd,
    accumulatedUsd: accumulatedUsd(),
    capUsd: loadBudget().capUsd,
    alertas: ver.alertas ?? [],
    mock,
    draft: true,
    draftReady: true,
  };
}

/** Regenera el PNG del borrador A01 con instrucción de chat (vectorización / pulido visual). */
export async function refineDraftPlanImage(params: {
  instruction: string;
  W: number;
  D: number;
  program: LoteProgram;
}): Promise<{ ok: true; mock: boolean }> {
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  assertCanSpend(0);
  const { generateRenderImage, isMockMode } = await import('@/lib/casa-mama/aiRouter');
  const pricing = loadPricing();
  const model = process.env.GEMINI_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
  const flat =
    pricing.image_generation_usd[model] ?? pricing.image_generation_usd.default ?? 0.04;

  const prompt = [
    'Plano arquitectónico en planta, vista cenital, estilo lámina técnica limpia, líneas negras sobre blanco.',
    `Marco de vivienda ${params.W.toFixed(1)} m (ancho) × ${params.D.toFixed(1)} m (fondo), frente en el borde inferior.`,
    `Programa: ${params.program.habitaciones} dormitorios, ${params.program.banos} baños, ~${params.program.areaConstruccionM2} m².`,
    'Incluir pasillo y cocina-comedor si aplica. Sin renders 3D ni mobiliario decorativo.',
    `Ajuste pedido por el usuario: ${params.instruction}`,
  ].join(' ');

  const img = await generateRenderImage({ prompt });
  appendLedgerEntry({
    disciplina: 'arquitectonico',
    modelo: `${model}:draft-refine`,
    thinking_level: 'n/a',
    promptTokenCount: 0,
    cachedContentTokenCount: 0,
    candidatesTokenCount: 0,
    thoughtsTokenCount: 0,
    mock: img.mock || isMockMode(),
    costUsd: flat,
    nota: 'Pulido imagen borrador A01',
  });

  const outDir = path.join(getCasaMamaDataDir(), 'draft_arquitectura', 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const dest = path.join(outDir, A01_PNG);
  fs.writeFileSync(dest, Buffer.from(img.imageBase64, 'base64'));

  return { ok: true, mock: img.mock || isMockMode() };
}

/** Implantación Python + lámina A01 borrador, sin llamada Neon (rápido, base para vectorización). */
export async function runPythonOnlyKickoffDraft(): Promise<{
  draft: true;
  draftReady: true;
  autor: 'python_only';
  alertas: Array<Record<string, unknown>>;
}> {
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  await packKickoffRooms();
  await buildDraftArquitecturaA01();
  const ver = await verifyDraftArquitectura();
  return {
    draft: true,
    draftReady: true,
    autor: 'python_only',
    alertas: ver.alertas ?? [],
  };
}

/** Python implanta la planta completa; Neon solo retoca si la puerta de programa pasa. */
export async function runNeonFirstDraft(): Promise<NeonFirstDraftResult> {
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  assertCanSpend(0);

  await packKickoffRooms();

  if (isMockMode()) {
    return publishPythonBase(0, 0, true);
  }

  let lastCost = 0;
  let mock = false;
  const maxTries = 2;

  try {
    for (let intento = 1; intento <= maxTries; intento++) {
      const ctx = await loadProjectContextJson();
      const img = await loadDraftA01Png();
      let instruction = firstDraftInstruction(ctx);
      if (intento > 1) {
        instruction +=
          ' La pasada anterior quitó recintos o dejó huecos. Conserva todos los ambientes del programa y llena la huella.';
      }

      let gen;
      try {
        gen = await generateDisciplineJson({
          discipline: 'arquitectonico',
          userInstruction: instruction,
          uiProfile: 'precision_neon_high',
          projectContextJson: ctx,
          planImage: img,
          firstDraft: true,
        });
      } catch {
        continue;
      }
      mock = gen.mock;
      lastCost = computeCostUsd(gen.model, gen.usageMetadata);
      assertCanSpend(lastCost);
      appendLedgerEntry(
        {
          disciplina: 'arquitectonico',
          modelo: `${gen.model}:primer_borrador`,
          thinking_level: gen.thinkingLevel,
          promptTokenCount: gen.usageMetadata.promptTokenCount ?? 0,
          cachedContentTokenCount: gen.usageMetadata.cachedContentTokenCount ?? 0,
          candidatesTokenCount: gen.usageMetadata.candidatesTokenCount ?? 0,
          thoughtsTokenCount: gen.usageMetadata.thoughtsTokenCount ?? 0,
          mock: gen.mock,
          costUsd: lastCost,
        },
        gen.usageMetadata,
      );

      const payload =
        typeof gen.json === 'object' && gen.json
          ? { ...(gen.json as Record<string, unknown>), accion: 'primer_borrador' }
          : gen.json;
      try {
        await applyDraftArquitectura(payload);
        await buildDraftArquitecturaA01();
      } catch {
        continue;
      }
      const after = await loadProjectContextJson();
      const ver = await verifyDraftArquitectura();
      if (neonLayoutAccepted(after) && !programaGateFailed(ver.alertas as Array<{ codigo?: string; nivel?: string }>)) {
        return {
          autor: 'neon',
          intentos: intento,
          lastCostUsd: lastCost,
          accumulatedUsd: accumulatedUsd(),
          capUsd: loadBudget().capUsd,
          alertas: ver.alertas ?? [],
          mock,
          draft: true,
          draftReady: true,
        };
      }
    }

    return publishPythonBase(maxTries, lastCost, mock);
  } catch {
    return publishPythonBase(maxTries, lastCost, mock);
  }
}