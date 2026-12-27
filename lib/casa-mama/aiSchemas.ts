import { Type, type Schema } from '@google/genai';
import type { DisciplineId } from '@/lib/casa-mama/costTracker';

/** Esquemas estrictos — Gemini devuelve solo JSON paramétrico; el motor determinista dibuja DXF/PDF. */

export const SCHEMA_ARQUITECTONICO: Schema = {
  type: Type.OBJECT,
  required: ['accion', 'ambientes', 'vanos', 'notas'],
  properties: {
    accion: { type: Type.STRING },
    ambientes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'vertices_local_m'],
        properties: {
          id: { type: Type.STRING },
          nombre: { type: Type.STRING },
          tipo: { type: Type.STRING },
          vertices_local_m: {
            type: Type.ARRAY,
            items: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
            },
          },
        },
      },
    },
    vanos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'ancho_m'],
        properties: {
          id: { type: Type.STRING },
          ancho_m: { type: Type.NUMBER },
          posicion_local_m: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
          },
        },
      },
    },
    notas: { type: Type.STRING },
    ambientes_eliminar: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    vanos_eliminar: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    operaciones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['tipo'],
        properties: {
          tipo: { type: Type.STRING },
          ids: { type: Type.ARRAY, items: { type: Type.STRING } },
          destino_id: { type: Type.STRING },
          origen_id: { type: Type.STRING },
          nota: { type: Type.STRING },
        },
      },
    },
  },
};

export const SCHEMA_ESTRUCTURAL: Schema = {
  type: Type.OBJECT,
  required: ['ejes', 'columnas', 'vigas', 'zapatas', 'cubierta', 'notas'],
  properties: {
    ejes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          orientacion: { type: Type.STRING },
          posiciones_m: { type: Type.ARRAY, items: { type: Type.NUMBER } },
        },
      },
    },
    columnas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'x_m', 'y_m', 'seccion_cm'],
        properties: {
          id: { type: Type.STRING },
          x_m: { type: Type.NUMBER },
          y_m: { type: Type.NUMBER },
          seccion_cm: { type: Type.NUMBER },
          altura_m: { type: Type.NUMBER },
        },
      },
    },
    vigas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          desde: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          hasta: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          seccion_cm: { type: Type.NUMBER },
        },
      },
    },
    zapatas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          columna_id: { type: Type.STRING },
          lado_m: { type: Type.NUMBER },
          profundidad_m: { type: Type.NUMBER },
        },
      },
    },
    cubierta: {
      type: Type.OBJECT,
      properties: {
        tipo: { type: Type.STRING },
        pendiente_pct: { type: Type.NUMBER },
        correas_ml: { type: Type.NUMBER },
      },
    },
    notas: { type: Type.STRING },
  },
};

export const SCHEMA_ELECTRICO: Schema = {
  type: Type.OBJECT,
  required: ['puntos', 'circuitos', 'notas'],
  properties: {
    puntos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'tipo', 'x_m', 'y_m', 'ambiente_id'],
        properties: {
          id: { type: Type.STRING },
          tipo: { type: Type.STRING },
          x_m: { type: Type.NUMBER },
          y_m: { type: Type.NUMBER },
          ambiente_id: { type: Type.STRING },
          volts: { type: Type.NUMBER },
        },
      },
    },
    circuitos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          puntos_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
          carga_w: { type: Type.NUMBER },
        },
      },
    },
    notas: { type: Type.STRING },
  },
};

export const SCHEMA_HIDROSANITARIO: Schema = {
  type: Type.OBJECT,
  required: ['aparatos', 'tuberias', 'cisterna', 'notas'],
  properties: {
    aparatos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'tipo', 'x_m', 'y_m'],
        properties: {
          id: { type: Type.STRING },
          tipo: { type: Type.STRING },
          x_m: { type: Type.NUMBER },
          y_m: { type: Type.NUMBER },
          unidades_hunter: { type: Type.NUMBER },
        },
      },
    },
    tuberias: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          sistema: { type: Type.STRING },
          diametro_mm: { type: Type.NUMBER },
          pendiente_pct: { type: Type.NUMBER },
          ruta: {
            type: Type.ARRAY,
            items: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          },
        },
      },
    },
    cisterna: {
      type: Type.OBJECT,
      properties: {
        volumen_m3: { type: Type.NUMBER },
        bomba_hp: { type: Type.NUMBER },
      },
    },
    notas: { type: Type.STRING },
  },
};

export const SCHEMA_PRESUPUESTO: Schema = {
  type: Type.OBJECT,
  required: ['ajustes_cantidad', 'notas'],
  properties: {
    ajustes_cantidad: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['codigo_apu', 'factor'],
        properties: {
          codigo_apu: { type: Type.STRING },
          factor: { type: Type.NUMBER },
          motivo: { type: Type.STRING },
        },
      },
    },
    notas: { type: Type.STRING },
  },
};

/** Fase A: interpretar instrucción en español antes del JSON paramétrico. */
export const SCHEMA_INSTRUCTION_REFINE: Schema = {
  type: Type.OBJECT,
  required: [
    'peticiones',
    'traduccion_tecnica',
    'instruccion_compilada',
    'advertencias',
    'ids_referenciados',
    'acciones_sugeridas',
  ],
  properties: {
    peticiones: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    traduccion_tecnica: { type: Type.STRING },
    instruccion_compilada: { type: Type.STRING },
    advertencias: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    ids_referenciados: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['termino_usuario', 'id_proyecto', 'tipo'],
        properties: {
          termino_usuario: { type: Type.STRING },
          id_proyecto: { type: Type.STRING },
          tipo: { type: Type.STRING },
        },
      },
    },
    acciones_sugeridas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['tipo', 'ids'],
        properties: {
          tipo: { type: Type.STRING },
          ids: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          nota: { type: Type.STRING },
        },
      },
    },
  },
};

export type InstructionRefinePayload = {
  peticiones: string[];
  traduccion_tecnica: string;
  instruccion_compilada: string;
  advertencias: string[];
  ids_referenciados: Array<{ termino_usuario: string; id_proyecto: string; tipo: string }>;
  acciones_sugeridas: Array<{ tipo: string; ids: string[]; nota?: string }>;
};

/** 3 instrucciones listas para editar el borrador (Estudio IA). */
export const SCHEMA_INSTRUCTION_SUGGEST: Schema = {
  type: Type.OBJECT,
  required: ['sugerencias'],
  properties: {
    sugerencias: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['titulo', 'instruccion', 'enfoque'],
        properties: {
          titulo: { type: Type.STRING },
          instruccion: { type: Type.STRING },
          enfoque: { type: Type.STRING },
        },
      },
    },
  },
};

export type InstructionSuggestion = {
  titulo: string;
  instruccion: string;
  enfoque: string;
};

export const FALLBACK_SUGGESTIONS: InstructionSuggestion[] = [
  {
    titulo: 'Pasillo de circulación',
    instruccion:
      'añade pasillo de circulación, no atravieses dormitorios, cocina junto a sala, baño social accesible desde el estar, no cambies la huella ni el recuento',
    enfoque: 'circulacion',
  },
  {
    titulo: 'Zonas social / privada',
    instruccion:
      'separa zona social (sala, cocina) de dormitorios; húmedos agrupados; no cambies la huella ni el recuento de recintos',
    enfoque: 'programa',
  },
  {
    titulo: 'Puertas al pasillo',
    instruccion:
      'puertas de dormitorios abren al pasillo, no a otros dormitorios; baño social desde el estar; no cambies la huella',
    enfoque: 'vanos',
  },
];

export function normalizeSuggestions(
  raw: InstructionSuggestion[] | undefined | null,
): InstructionSuggestion[] {
  const cleaned = (raw ?? [])
    .map((s) => ({
      titulo: String(s.titulo ?? '').trim() || 'Sugerencia',
      instruccion: String(s.instruccion ?? '').trim(),
      enfoque: String(s.enfoque ?? 'programa').trim() || 'programa',
    }))
    .filter((s) => s.instruccion.length > 8)
    .slice(0, 3);
  const out = [...cleaned];
  let i = 0;
  while (out.length < 3 && i < FALLBACK_SUGGESTIONS.length) {
    const fb = FALLBACK_SUGGESTIONS[i];
    if (!out.some((s) => s.instruccion === fb.instruccion)) out.push(fb);
    i += 1;
  }
  return out.slice(0, 3);
}

/** Turno del asistente de kickoff (programa; no geometría). */
export const SCHEMA_KICKOFF_ASSIST: Schema = {
  type: Type.OBJECT,
  required: ['reply', 'program_patch', 'chips'],
  properties: {
    reply: { type: Type.STRING },
    program_patch: {
      type: Type.OBJECT,
      properties: {
        pisos: { type: Type.NUMBER },
        habitaciones: { type: Type.NUMBER },
        banos: { type: Type.NUMBER },
        areaConstruccionM2: { type: Type.NUMBER },
        garaje: { type: Type.STRING },
        garajeTipo: { type: Type.STRING },
        estructura: { type: Type.STRING },
        cubierta: { type: Type.STRING },
        acceso: { type: Type.STRING },
        estilo: { type: Type.STRING },
        cocina: { type: Type.STRING },
        estudio: { type: Type.BOOLEAN },
        lavanderia: { type: Type.BOOLEAN },
        notas: { type: Type.STRING },
      },
    },
    chips: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'label'],
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          patch_json: { type: Type.STRING },
        },
      },
    },
  },
};

export type KickoffAssistLlm = {
  reply: string;
  program_patch: Record<string, unknown>;
  chips: Array<{ id: string; label: string; patch_json?: string }>;
};

/** Lectura asistida de imagen de planta → recintos + preguntas (sin ejecutar build). */
export const SCHEMA_VECTOR_ASSIST: Schema = {
  type: Type.OBJECT,
  required: ['summary', 'ready_to_confirm', 'rooms', 'questions', 'programa'],
  properties: {
    summary: { type: Type.STRING },
    ready_to_confirm: { type: Type.BOOLEAN },
    rooms: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'nombre', 'tipo', 'vertices_local_m', 'confidence'],
        properties: {
          id: { type: Type.STRING },
          nombre: { type: Type.STRING },
          tipo: { type: Type.STRING },
          confidence: { type: Type.STRING },
          vertices_local_m: {
            type: Type.ARRAY,
            items: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          },
        },
      },
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['id', 'prompt', 'options'],
        properties: {
          id: { type: Type.STRING },
          prompt: { type: Type.STRING },
          blocking: { type: Type.BOOLEAN },
          room_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['id', 'label', 'action'],
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING },
                action: { type: Type.STRING },
                room_id: { type: Type.STRING },
                nombre: { type: Type.STRING },
                tipo: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
    programa: {
      type: Type.OBJECT,
      properties: {
        dormitorios_detectados: { type: Type.NUMBER },
        banos_detectados: { type: Type.NUMBER },
        area_cubierta_m2: { type: Type.NUMBER },
        coincide_programa: { type: Type.BOOLEAN },
        nota: { type: Type.STRING },
      },
    },
  },
};

export type VectorAssistLlm = {
  summary: string;
  ready_to_confirm: boolean;
  rooms: Array<Record<string, unknown>>;
  questions: Array<Record<string, unknown>>;
  programa: Record<string, unknown>;
};

export function schemaForDiscipline(d: DisciplineId): Schema | null {
  switch (d) {
    case 'arquitectonico':
      return SCHEMA_ARQUITECTONICO;
    case 'estructural':
      return SCHEMA_ESTRUCTURAL;
    case 'electrico':
      return SCHEMA_ELECTRICO;
    case 'hidrosanitario':
      return SCHEMA_HIDROSANITARIO;
    case 'presupuesto':
      return SCHEMA_PRESUPUESTO;
    default:
      return null;
  }
}