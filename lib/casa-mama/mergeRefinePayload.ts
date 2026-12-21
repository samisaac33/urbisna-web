import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';

type ArchPayload = Record<string, unknown> & {
  vanos_eliminar?: string[];
  ambientes_eliminar?: string[];
  vanos?: unknown[];
  ambientes?: unknown[];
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
  return out;
}