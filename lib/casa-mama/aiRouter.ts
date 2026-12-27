import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { DisciplineId, UsageMetadataLike } from '@/lib/casa-mama/costTracker';
import type { Part } from '@google/genai';
import {
  FALLBACK_SUGGESTIONS,
  SCHEMA_INSTRUCTION_REFINE,
  SCHEMA_INSTRUCTION_SUGGEST,
  SCHEMA_KICKOFF_ASSIST,
  SCHEMA_VECTOR_ASSIST,
  normalizeSuggestions,
  schemaForDiscipline,
  type VectorAssistLlm,
  type InstructionRefinePayload,
  type InstructionSuggestion,
  type KickoffAssistLlm,
} from '@/lib/casa-mama/aiSchemas';
import type { DraftPlanImage } from '@/lib/casa-mama/draftVision';
import {
  huellaTipologiaId,
  tipologiaPromptBlocks,
} from '@/lib/casa-mama/huellaTipologia';
import { getBundleRoot } from '@/lib/casa-mama/runtime';

export type AiProfileId =
  | 'architect_master'
  | 'structural_master'
  | 'plan_tweak'
  | 'mep_budget'
  | 'render_image';

export type UiProfileKey =
  | 'precision_neon_high'
  | 'tweak_neon_medium'
  | 'economy_hydrogen';

export type RouterProfile = {
  id: AiProfileId;
  model: string;
  thinkingLevel: 'low' | 'medium' | 'high' | 'xhigh';
  label: string;
};

const PROFILES: Record<UiProfileKey, RouterProfile> = {
  precision_neon_high: {
    id: 'architect_master',
    model: 'gemini-4-neon',
    thinkingLevel: 'high',
    label: 'Máxima Precisión (Neon High)',
  },
  tweak_neon_medium: {
    id: 'plan_tweak',
    model: 'gemini-4-neon',
    thinkingLevel: 'medium',
    label: 'Ajuste Rápido (Neon Medium)',
  },
  economy_hydrogen: {
    id: 'mep_budget',
    model: 'gemini-4-hydrogen',
    thinkingLevel: 'medium',
    label: 'Económico (Hydrogen)',
  },
};

export function resolveProfile(
  uiKey: UiProfileKey,
  discipline: DisciplineId,
  forceNeon?: boolean,
): RouterProfile {
  const p = { ...PROFILES[uiKey] };
  if (discipline === 'estructural') {
    p.id = 'structural_master';
    p.model = 'gemini-4-neon';
    p.thinkingLevel = uiKey === 'precision_neon_high' ? 'high' : 'medium';
    if (forceNeon) p.thinkingLevel = 'xhigh';
  } else if (['electrico', 'hidrosanitario', 'presupuesto'].includes(discipline)) {
    if (forceNeon) {
      p.model = 'gemini-4-neon';
      p.thinkingLevel = uiKey === 'precision_neon_high' ? 'high' : 'medium';
    } else if (uiKey === 'economy_hydrogen') {
      p.id = 'mep_budget';
      p.model = 'gemini-4-hydrogen';
      p.thinkingLevel = 'medium';
    } else {
      p.model = 'gemini-4-neon';
      p.thinkingLevel = uiKey === 'precision_neon_high' ? 'high' : 'medium';
    }
  } else if (discipline === 'arquitectonico') {
    if (uiKey === 'economy_hydrogen') {
      p.model = 'gemini-4-hydrogen';
      p.thinkingLevel = 'medium';
    }
  }
  return p;
}

function toSdkThinkingLevel(level: RouterProfile['thinkingLevel']): ThinkingLevel {
  const normalized = level === 'xhigh' ? 'high' : level;
  return normalized as ThinkingLevel;
}

export function listUiProfiles(): { key: UiProfileKey; label: string }[] {
  return (
    Object.entries(PROFILES) as [UiProfileKey, RouterProfile][]
  ).map(([key, v]) => ({ key, label: v.label }));
}

let cachedPrefix: string | null = null;
let cachedRefinePrefix: string | null = null;
let cachedSuggestPrefix: string | null = null;
let cachedKickoffPrefix: string | null = null;

/** Prefijo compilador de instrucciones (fase A). */
export function getInstructionRefinePrefix(): string {
  if (cachedRefinePrefix) return cachedRefinePrefix;
  const p = path.join(getBundleRoot(), 'config', 'ai_instruction_refine_prefix.md');
  cachedRefinePrefix = fs.readFileSync(p, 'utf-8');
  return cachedRefinePrefix;
}

export function getInstructionSuggestPrefix(): string {
  if (cachedSuggestPrefix) return cachedSuggestPrefix;
  const p = path.join(getBundleRoot(), 'config', 'ai_instruction_suggest_prefix.md');
  cachedSuggestPrefix = fs.readFileSync(p, 'utf-8');
  return cachedSuggestPrefix;
}

export function getKickoffAssistPrefix(): string {
  if (cachedKickoffPrefix) return cachedKickoffPrefix;
  const p = path.join(getBundleRoot(), 'config', 'ai_kickoff_assist_prefix.md');
  cachedKickoffPrefix = fs.readFileSync(p, 'utf-8');
  return cachedKickoffPrefix;
}

function userParts(text: string, image?: DraftPlanImage | null): Part[] {
  const parts: Part[] = [{ text }];
  if (image?.data) {
    parts.push({
      inlineData: { mimeType: image.mimeType, data: image.data },
    });
  }
  return parts;
}

/** Prefijo estático idéntico para maximizar caché implícita (95 % descuento). */
export function getSystemInstructionPrefix(): string {
  if (cachedPrefix) return cachedPrefix;
  const p = path.join(getBundleRoot(), 'config', 'ai_system_prefix.md');
  cachedPrefix = fs.readFileSync(p, 'utf-8');
  return cachedPrefix;
}

export function isMockMode(): boolean {
  return process.env.AI_MOCK === '1' || !process.env.GEMINI_API_KEY;
}

export type GenerateDisciplineResult = {
  model: string;
  thinkingLevel: string;
  disciplina: DisciplineId;
  json: unknown;
  usageMetadata: UsageMetadataLike;
  mock: boolean;
};

function mockPayload(discipline: DisciplineId): unknown {
  switch (discipline) {
    case 'arquitectonico':
      return {
        accion: 'mock_sin_cambios',
        ambientes: [],
        vanos: [],
        notas: 'Modo simulación — sin llamada a Gemini.',
      };
    case 'estructural':
      return {
        ejes: [{ id: 'A', orientacion: 'X', posiciones_m: [0, 3.8, 7.1, 9.5] }],
        columnas: [
          { id: 'C1', x_m: 0, y_m: 0, seccion_cm: 25, altura_m: 2.7 },
        ],
        vigas: [],
        zapatas: [{ id: 'Z1', columna_id: 'C1', lado_m: 0.95, profundidad_m: 0.3 }],
        cubierta: { tipo: 'metalica_1_agua', pendiente_pct: 14, correas_ml: 32 },
        notas: 'Mock estructural NEC-15.',
      };
    case 'electrico':
      return {
        puntos: [
          {
            id: 'L1',
            tipo: 'iluminacion',
            x_m: 4.5,
            y_m: 3.5,
            ambiente_id: 'sala_comedor',
            volts: 120,
          },
        ],
        circuitos: [{ id: 'C1', puntos_ids: ['L1'], carga_w: 100 }],
        notas: 'Mock eléctrico NEC-SB-IE.',
      };
    case 'hidrosanitario':
      return {
        aparatos: [
          { id: 'WC1', tipo: 'inodoro', x_m: 2.5, y_m: 1.0, unidades_hunter: 4 },
        ],
        tuberias: [
          {
            id: 'AASS1',
            sistema: 'AASS',
            diametro_mm: 110,
            pendiente_pct: 2.0,
            ruta: [[2.5, 1.0], [2.5, 0.2]],
          },
        ],
        cisterna: { volumen_m3: 4.0, bomba_hp: 0.75 },
        notas: 'Mock hidrosanitario.',
      };
    case 'presupuesto':
      return { ajustes_cantidad: [], notas: 'Mock presupuesto — sin ajustes.' };
    default:
      return { notas: 'mock' };
  }
}

function mockUsage(): UsageMetadataLike {
  return {
    promptTokenCount: 12_000,
    cachedContentTokenCount: 11_000,
    candidatesTokenCount: 800,
    thoughtsTokenCount: 400,
  };
}

export type RefineInstructionResult = {
  model: string;
  disciplina: DisciplineId;
  refined: InstructionRefinePayload;
  usageMetadata: UsageMetadataLike;
  mock: boolean;
};

function mockRefinePayload(raw: string): InstructionRefinePayload {
  const lines = raw
    .split(/[.\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    peticiones: lines.length ? lines : [raw.trim()],
    traduccion_tecnica: 'Modo simulación — instrucción pasada sin cambios.',
    instruccion_compilada: raw.trim(),
    advertencias: ['AI_MOCK activo: sin refinamiento real.'],
    ids_referenciados: [],
    acciones_sugeridas: [],
  };
}

/** Fase A: Hydrogen traduce español coloquial → instruccion_compilada técnica. */
export async function refineUserInstruction(params: {
  discipline: DisciplineId;
  userInstruction: string;
  projectContextJson?: string;
  uiProfile?: UiProfileKey;
  planImage?: DraftPlanImage | null;
}): Promise<RefineInstructionResult> {
  const useNeon =
    params.uiProfile === 'precision_neon_high' || params.uiProfile === 'tweak_neon_medium';
  const model = useNeon ? 'gemini-4-neon' : 'gemini-4-hydrogen';
  const thinkingLevel = useNeon
    ? params.uiProfile === 'precision_neon_high'
      ? 'high'
      : 'medium'
    : 'medium';

  if (isMockMode()) {
    return {
      model,
      disciplina: params.discipline,
      refined: mockRefinePayload(params.userInstruction),
      usageMetadata: mockUsage(),
      mock: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const prefix = getInstructionRefinePrefix();
  const userBlock = [
    `DISCIPLINA_ACTIVA: ${params.discipline}`,
    'CONTEXTO_PROYECTO_JSON:',
    params.projectContextJson ?? '{}',
    params.planImage
      ? 'A01_PLANTA: imagen PNG adjunta (borrador actual). Úsala para IDs y circulación visibles.'
      : 'A01_PLANTA: no hay imagen; interpreta solo el JSON.',
    'TEXTO_ADMINISTRADOR:',
    params.userInstruction,
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: userParts(`${prefix}\n\n---\n\n${userBlock}`, params.planImage),
      },
    ],
    config: {
      thinkingConfig: { thinkingLevel: toSdkThinkingLevel(thinkingLevel) },
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_INSTRUCTION_REFINE,
    },
  });

  const text = response.text;
  if (!text) throw new Error('Gemini no devolvió refinamiento JSON');
  const refined = JSON.parse(text) as InstructionRefinePayload;
  if (!refined.instruccion_compilada?.trim()) {
    throw new Error('Refinamiento sin instruccion_compilada');
  }

  return {
    model,
    disciplina: params.discipline,
    refined,
    usageMetadata: {
      promptTokenCount: response.usageMetadata?.promptTokenCount,
      cachedContentTokenCount: response.usageMetadata?.cachedContentTokenCount,
      candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
      thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
    },
    mock: false,
  };
}

export async function generateDisciplineJson(params: {
  discipline: DisciplineId;
  userInstruction: string;
  uiProfile: UiProfileKey;
  projectContextJson?: string;
  forceNeonPrecision?: boolean;
  refineContextJson?: string;
  planImage?: DraftPlanImage | null;
  firstDraft?: boolean;
}): Promise<GenerateDisciplineResult> {
  const profile = resolveProfile(
    params.uiProfile,
    params.discipline,
    params.forceNeonPrecision,
  );
  const schema = schemaForDiscipline(params.discipline);
  if (!schema) {
    throw new Error(`Disciplina ${params.discipline} no usa structured JSON en este endpoint`);
  }

  if (isMockMode()) {
    return {
      model: profile.model,
      thinkingLevel: profile.thinkingLevel,
      disciplina: params.discipline,
      json: mockPayload(params.discipline),
      usageMetadata: mockUsage(),
      mock: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const systemPrefix = getSystemInstructionPrefix();
  const blocks = [
    `DISCIPLINA_ACTIVA: ${params.discipline}`,
    `PERFIL: ${profile.id}`,
    'CONTEXTO_PROYECTO_JSON:',
    params.projectContextJson ?? '{}',
  ];
  if (params.discipline === 'arquitectonico') {
    try {
      const ctx = JSON.parse(params.projectContextJson ?? '{}') as {
        marco_local?: { W?: number; D?: number; sistema?: string };
      };
      const m = ctx.marco_local;
      if (m?.W && m?.D) {
        blocks.push(
          'MARCO_LOCAL_OBLIGATORIO:',
          `W=${m.W} m, D=${m.D} m, sistema=${m.sistema ?? 'desconocido'}. vertices_local_m dentro de [0,W]×[0,D]. No muevas huella_vertices_m.`,
        );
      }
    } catch {
      /* contexto malformado: el prefijo estático aplica */
    }
    blocks.push(...tipologiaPromptBlocks(params.projectContextJson ?? '{}'));
  }
  if (params.refineContextJson) {
    blocks.push('REFINAMIENTO_PREVIO_JSON:', params.refineContextJson);
    blocks.push(
      'OBLIGATORIO: copia acciones_sugeridas a `operaciones`. Si hay redistribuir_planta / pasillo / circulación: `operaciones: [{tipo:"redistribuir_planta"}]` Y `ambientes` = planta completa (incluir id pasillo) con vertices_local_m que llenen [0,W]×[0,D]. No dejes ambientes vacío. No muevas la huella. Recuento de dormitorios y baños = kickoff_programa / ambientes del contexto.',
    );
  }
  if (params.firstDraft) {
    blocks.push(
      'MODO_PRIMER_BORRADOR: la imagen es la planta BASE ya tabicada por Python. Retoca proporciones sin quitar recintos ni dejar huecos. Devuelve la planta completa (todos los ambientes + pasillo) con vertices_local_m. No dejes ambientes vacío. No muevas la huella.',
    );
  }
  if (params.planImage) {
    let a01Hint = '';
    if (params.discipline === 'arquitectonico' && !params.firstDraft) {
      const id = huellaTipologiaId(params.projectContextJson ?? '{}');
      if (id && id !== 'compacta') {
        a01Hint = ' Respeta el contorno exterior de la huella (no rectangularizar).';
      }
    }
    blocks.push(
      params.firstDraft
        ? 'A01_PLANTA_PNG: imagen adjunta de la planta base. y=0 es el frente. Conserva recintos y pasillo; no vacíes la huella.'
        : `A01_PLANTA_PNG: imagen adjunta del borrador. Analiza tabiques, pasillo y vanos visibles. No muevas la huella.${a01Hint}`,
    );
  }
  blocks.push('INSTRUCCION_ADMINISTRADOR:', params.userInstruction);
  const userBlock = blocks.join('\n\n');

  const response = await ai.models.generateContent({
    model: profile.model,
    contents: [
      {
        role: 'user',
        parts: userParts(`${systemPrefix}\n\n---\n\n${userBlock}`, params.planImage),
      },
    ],
    config: {
      thinkingConfig: { thinkingLevel: toSdkThinkingLevel(profile.thinkingLevel) },
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini no devolvió texto JSON');
  }
  const json = JSON.parse(text) as unknown;
  const usageMetadata: UsageMetadataLike = {
    promptTokenCount: response.usageMetadata?.promptTokenCount,
    cachedContentTokenCount: response.usageMetadata?.cachedContentTokenCount,
    candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
    thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
  };

  return {
    model: profile.model,
    thinkingLevel: profile.thinkingLevel,
    disciplina: params.discipline,
    json,
    usageMetadata,
    mock: false,
  };
}

export type SuggestInstructionsResult = {
  model: string;
  sugerencias: InstructionSuggestion[];
  usageMetadata: UsageMetadataLike;
  mock: boolean;
};

export async function suggestDraftInstructions(params: {
  discipline: DisciplineId;
  projectContextJson?: string;
  planImage?: DraftPlanImage | null;
}): Promise<SuggestInstructionsResult> {
  const model = 'gemini-4-hydrogen';
  if (isMockMode()) {
    return {
      model,
      sugerencias: FALLBACK_SUGGESTIONS,
      usageMetadata: mockUsage(),
      mock: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const prefix = getInstructionSuggestPrefix();
  const userBlock = [
    `DISCIPLINA_ACTIVA: ${params.discipline}`,
    'CONTEXTO_BORRADOR_JSON:',
    params.projectContextJson ?? '{}',
    params.planImage
      ? 'A01_PLANTA: PNG adjunto. Prioriza problemas visibles (pasillo, enfiladas, vanos).'
      : 'A01_PLANTA: sin imagen; usa solo el JSON de ambientes y vanos.',
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: userParts(`${prefix}\n\n---\n\n${userBlock}`, params.planImage),
      },
    ],
    config: {
      thinkingConfig: { thinkingLevel: toSdkThinkingLevel('medium') },
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_INSTRUCTION_SUGGEST,
    },
  });

  const text = response.text;
  if (!text) throw new Error('Gemini no devolvió sugerencias');
  const parsed = JSON.parse(text) as { sugerencias?: InstructionSuggestion[] };
  return {
    model,
    sugerencias: normalizeSuggestions(parsed.sugerencias),
    usageMetadata: {
      promptTokenCount: response.usageMetadata?.promptTokenCount,
      cachedContentTokenCount: response.usageMetadata?.cachedContentTokenCount,
      candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
      thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
    },
    mock: false,
  };
}

export type KickoffAssistResult = {
  model: string;
  llm: KickoffAssistLlm;
  usageMetadata: UsageMetadataLike;
  mock: boolean;
};

function getVectorAssistPrefix(): string {
  const p = path.join(getBundleRoot(), 'config', 'ai_vector_assist_prefix.md');
  return fs.readFileSync(p, 'utf-8');
}

export type VectorAssistAnalyzeResult = {
  model: string;
  llm: VectorAssistLlm;
  usageMetadata: UsageMetadataLike;
  mock: boolean;
};

export async function analyzeVectorPlan(params: {
  programJson: string;
  frameJson: string;
  planImage: DraftPlanImage;
}): Promise<VectorAssistAnalyzeResult> {
  const model = 'gemini-4-hydrogen';
  if (isMockMode()) {
    const frame = JSON.parse(params.frameJson) as { W?: number; D?: number };
    const W = Number(frame.W) || 10;
    const D = Number(frame.D) || 8;
    return {
      model,
      llm: {
        summary: 'Modo demo: propuesta rectangular de sala, cocina y dos dormitorios.',
        ready_to_confirm: true,
        rooms: [
          {
            id: 'sala',
            nombre: 'Sala comedor',
            tipo: 'social',
            confidence: 'alta',
            vertices_local_m: [
              [0, 0],
              [W, 0],
              [W, D * 0.45],
              [0, D * 0.45],
            ],
          },
          {
            id: 'dorm1',
            nombre: 'Dormitorio 1',
            tipo: 'habitacion',
            confidence: 'alta',
            vertices_local_m: [
              [0, D * 0.45],
              [W * 0.5, D * 0.45],
              [W * 0.5, D],
              [0, D],
            ],
          },
          {
            id: 'dorm2',
            nombre: 'Dormitorio 2',
            tipo: 'habitacion',
            confidence: 'alta',
            vertices_local_m: [
              [W * 0.5, D * 0.45],
              [W, D * 0.45],
              [W, D],
              [W * 0.5, D],
            ],
          },
        ],
        questions: [],
        programa: {
          dormitorios_detectados: 2,
          banos_detectados: 1,
          area_cubierta_m2: W * D * 0.9,
          coincide_programa: true,
          nota: 'Mock',
        },
      },
      usageMetadata: mockUsage(),
      mock: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const prefix = getVectorAssistPrefix();
  const userBlock = [
    'PROGRAMA_KICKOFF_JSON:',
    params.programJson,
    'MARCO_LOCAL_JSON:',
    params.frameJson,
    'PLANTA_PNG: imagen adjunta. Eje y=0 es frente.',
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: userParts(`${prefix}\n\n---\n\n${userBlock}`, params.planImage),
      },
    ],
    config: {
      thinkingConfig: { thinkingLevel: toSdkThinkingLevel('medium') },
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_VECTOR_ASSIST,
    },
  });
  const text = response.text;
  if (!text) throw new Error('Gemini no devolvió la propuesta de vectorización');
  const llm = JSON.parse(text) as VectorAssistLlm;
  return {
    model,
    llm,
    usageMetadata: {
      promptTokenCount: response.usageMetadata?.promptTokenCount,
      cachedContentTokenCount: response.usageMetadata?.cachedContentTokenCount,
      candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
      thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
    },
    mock: false,
  };
}

export async function assistKickoff(params: {
  userMessage: string;
  programJson: string;
  lotJson: string;
  feasibilityNotes: string;
}): Promise<KickoffAssistResult> {
  const model = 'gemini-4-hydrogen';
  if (isMockMode()) {
    return {
      model,
      llm: {
        reply: '',
        program_patch: {},
        chips: [],
      },
      usageMetadata: mockUsage(),
      mock: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const prefix = getKickoffAssistPrefix();
  const userBlock = [
    'LOTE_JSON:',
    params.lotJson,
    'PROGRAMA_JSON:',
    params.programJson,
    'VIABILIDAD_Y_RESTRICCIONES:',
    params.feasibilityNotes,
    'MENSAJE_USUARIO:',
    params.userMessage,
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: userParts(`${prefix}\n\n---\n\n${userBlock}`) }],
    config: {
      thinkingConfig: { thinkingLevel: toSdkThinkingLevel('medium') },
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_KICKOFF_ASSIST,
    },
  });
  const text = response.text;
  if (!text) throw new Error('Gemini no devolvió el turno de kickoff');
  const llm = JSON.parse(text) as KickoffAssistLlm;
  return {
    model,
    llm: {
      reply: String(llm.reply ?? '').trim(),
      program_patch: llm.program_patch && typeof llm.program_patch === 'object' ? llm.program_patch : {},
      chips: Array.isArray(llm.chips) ? llm.chips : [],
    },
    usageMetadata: {
      promptTokenCount: response.usageMetadata?.promptTokenCount,
      cachedContentTokenCount: response.usageMetadata?.cachedContentTokenCount,
      candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
      thoughtsTokenCount: response.usageMetadata?.thoughtsTokenCount,
    },
    mock: false,
  };
}

export async function generateRenderImage(params: {
  prompt: string;
  model?: string;
}): Promise<{ imageBase64: string; mimeType: string; mock: boolean }> {
  const imageModel = params.model ?? process.env.GEMINI_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
  if (isMockMode()) {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect fill="#334155" width="64" height="64"/></svg>',
    ).toString('base64');
    return { imageBase64: svg, mimeType: 'image/svg+xml', mock: true };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const response = await ai.models.generateImages({
    model: imageModel,
    prompt: params.prompt,
    config: { numberOfImages: 1 },
  });
  const img = response.generatedImages?.[0]?.image;
  if (!img?.imageBytes) {
    throw new Error('Sin imagen en respuesta de generateImages');
  }
  return {
    imageBase64: img.imageBytes,
    mimeType: img.mimeType ?? 'image/png',
    mock: false,
  };
}