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
    expect(out.operaciones?.some((o) => o.tipo === 'quitar_hoja_puerta')).toBe(true);
  });

  it('infiere cubrir_exteriores desde texto de garaje', () => {
    const out = mergeRefineIntoArchitecturalPayload(
      { accion: 'x', ambientes: [], vanos: [], notas: '' },
      {
        peticiones: [],
        traduccion_tecnica: '',
        instruccion_compilada: 'cubierta metalica en el garaje',
        advertencias: [],
        ids_referenciados: [],
        acciones_sugeridas: [],
      },
    );
    expect(out.operaciones?.some((o) => o.tipo === 'cubrir_exteriores')).toBe(true);
  });

  it('marca redistribuir_planta si piden pasillo', () => {
    const out = mergeRefineIntoArchitecturalPayload(
      { accion: 'x', ambientes: [], vanos: [], notas: '' },
      {
        peticiones: [],
        traduccion_tecnica: 'pasillo de circulación, no atravesar dormitorios',
        instruccion_compilada: 'añade pasillo de circulación, no atravieses dormitorios',
        advertencias: [],
        ids_referenciados: [],
        acciones_sugeridas: [{ tipo: 'redistribuir_planta', ids: [] }],
      },
    );
    expect(out.operaciones?.some((o) => o.tipo === 'redistribuir_planta')).toBe(true);
  });
});