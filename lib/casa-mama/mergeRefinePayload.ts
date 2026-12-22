import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';

type ArchOp = { tipo: string; ids?: string[]; destino_id?: string; origen_id?: string };

type ArchPayload = Record<string, unknown> & {
  vanos_eliminar?: string[];
  ambientes_eliminar?: string[];
  vanos?: unknown[];
  ambientes?: unknown[];
  operaciones?: ArchOp[];
};

function normalizeTipo(tipo: string): string {
  return tipo.toLowerCase().replace(/\s+/g, '_');
}

/** Fusiona acciones del refinador (fase A) en el JSON arquitectónico de Gemini antes del apply. */
export function mergeRefineIntoArchitecturalPayload(
  geminiJson: unknown,
  refine?: InstructionRefinePayload | null,
): ArchPayload {
  const out: ArchPayload =
    geminiJson && typeof geminiJson === 'object'
      ? { ...(geminiJson as ArchPayload) }
      : { accion: '', ambientes: [], vanos: [], notas: '' };

  if (!refine) return out;

  const vanos = new Set<string>([...(out.vanos_eliminar ?? [])]);
  const ambientes = new Set<string>([...(out.ambientes_eliminar ?? [])]);

  for (const acc of refine.acciones_sugeridas ?? []) {
    const t = normalizeTipo(acc.tipo);
    const ids = acc.ids ?? [];
    if (
      t === 'vanos_eliminar' ||
      t.includes('vanos_eliminar') ||
      t === 'eliminar_vano' ||
      t === 'quitar_vano'
    ) {
      ids.forEach((id) => vanos.add(id));
    }
    if (
      t === 'ambientes_eliminar' ||
      t.includes('ambientes_eliminar') ||
      t === 'eliminar_ambiente' ||
      t === 'fusionar_ambiente'
    ) {
      ids.forEach((id) => ambientes.add(id));
    }
  }

  const text = `${refine.instruccion_compilada}\n${refine.traduccion_tecnica}`;
  for (const m of text.matchAll(/vanos_eliminar:\s*\[([^\]]+)\]/gi)) {
    for (const id of m[1].split(',')) {
      const clean = id.replace(/["'\s]/g, '');
      if (clean) vanos.add(clean);
    }
  }
  for (const m of text.matchAll(/ambientes_eliminar:\s*\[([^\]]+)\]/gi)) {
    for (const id of m[1].split(',')) {
      const clean = id.replace(/["'\s]/g, '');
      if (clean) ambientes.add(clean);
    }
  }

  if (vanos.size) out.vanos_eliminar = [...vanos];
  if (ambientes.size) out.ambientes_eliminar = [...ambientes];

  const ops: ArchOp[] = [...((out.operaciones as ArchOp[] | undefined) ?? [])];
  for (const acc of refine.acciones_sugeridas ?? []) {
    const t = normalizeTipo(acc.tipo);
    const ids = acc.ids ?? [];
    if (
      t === 'quitar_hoja_puerta' ||
      t === 'quitar_puerta' ||
      t === 'vanos_eliminar' ||
      t.includes('vanos_eliminar')
    ) {
      ops.push({ tipo: 'quitar_hoja_puerta', ids });
    } else if (t.includes('redistribu') || t.includes('pasillo') || t.includes('circula')) {
      ops.push({ tipo: 'redistribuir_planta', ids });
    } else if (t.includes('fusionar') || t === 'ambientes_eliminar') {
      ops.push({
        tipo: 'fusionar_ambientes',
        ids,
        destino_id: 'dormitorio_master',
        origen_id: ids[0],
      });
    } else if (t.includes('cubrir') || t.includes('cubierta')) {
      ops.push({
        tipo: 'cubrir_exteriores',
        ids: ids.length ? ids : ['estacionamiento_suv', 'estacionamiento_compacto'],
      });
    }
  }
  const blob = `${refine.instruccion_compilada}\n${refine.traduccion_tecnica}`.toLowerCase();
  if (
    (blob.includes('cubierta') || blob.includes('cubrir')) &&
    (blob.includes('garaje') || blob.includes('estacionamiento'))
  ) {
    ops.push({
      tipo: 'cubrir_exteriores',
      ids: ['estacionamiento_suv', 'estacionamiento_compacto'],
    });
  }
  if (
    blob.includes('pasillo') ||
    blob.includes('circula') ||
    blob.includes('no atravies') ||
    blob.includes('redistribu')
  ) {
    ops.push({ tipo: 'redistribuir_planta' });
  }
  if (ops.length) out.operaciones = ops;
  return out;
}