import { describe, expect, it } from 'vitest';
import { mergeRefineIntoArchitecturalPayload } from '@/lib/casa-mama/mergeRefinePayload';

describe('mergeRefineIntoArchitecturalPayload', () => {
  it('fusiona acciones_sugeridas y arrays existentes', () => {
    const out = mergeRefineIntoArchitecturalPayload(
      { accion: 'x', ambientes: [], vanos: [], notas: '' },
      {
        peticiones: [],
        traduccion_tecnica: '',
        instruccion_compilada: 'vanos_eliminar: ["puerta_vestidor"]',
        advertencias: [],
        ids_referenciados: [],
        acciones_sugeridas: [
          { tipo: 'vanos_eliminar', ids: ['puerta_master'] },
          { tipo: 'ambientes_eliminar', ids: ['vestidor'] },
        ],
      },
    );
    expect(out.vanos_eliminar).toEqual(
      expect.arrayContaining(['puerta_vestidor', 'puerta_master']),
    );
    expect(out.ambientes_eliminar).toEqual(['vestidor']);
  });
});