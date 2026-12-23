import { describe, expect, it } from 'vitest';
import {
  compactProjectContextForSuggest,
  MAX_A01_PNG_BYTES,
  pngFromBuffer,
} from '@/lib/casa-mama/draftVision';
import { FALLBACK_SUGGESTIONS, normalizeSuggestions } from '@/lib/casa-mama/aiSchemas';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('pngFromBuffer', () => {
  it('acepta PNG pequeño', () => {
    const got = pngFromBuffer(PNG_1X1, 'test.png');
    expect(got?.mimeType).toBe('image/png');
    expect(got?.data).toBe(PNG_1X1.toString('base64'));
  });

  it('rechaza no-PNG y buffers vacíos o enormes', () => {
    expect(pngFromBuffer(Buffer.from('nope'), 'x')).toBeNull();
    expect(pngFromBuffer(Buffer.alloc(0), 'x')).toBeNull();
    expect(pngFromBuffer(Buffer.alloc(MAX_A01_PNG_BYTES + 1, 0x89), 'x')).toBeNull();
  });
});

describe('compactProjectContextForSuggest', () => {
  it('deja ids de ambientes y marco_local', () => {
    const raw = JSON.stringify({
      marco_local: { W: 8.8, D: 15.2 },
      arquitectura: {
        ia_notas: 'kickoff',
        kickoff_programa: { habitaciones: 3 },
        ambientes: [{ id: 'sala_comedor', nombre: 'Sala', tipo: 'social', vertices_m: [[0, 0]] }],
        vanos: [{ id: 'puerta_principal', tipo: 'puerta', subtipo: 'batiente' }],
      },
    });
    const c = JSON.parse(compactProjectContextForSuggest(raw));
    expect(c.marco_local.W).toBe(8.8);
    expect(c.ambientes).toEqual([{ id: 'sala_comedor', nombre: 'Sala', tipo: 'social' }]);
    expect(c.vanos[0].id).toBe('puerta_principal');
    expect(c.ia_notas).toBe('kickoff');
  });
});

describe('normalizeSuggestions', () => {
  it('completa a 3 con fallbacks', () => {
    const out = normalizeSuggestions([
      { titulo: 'A', instruccion: 'añade pasillo de circulación sin cruzar dormitorios', enfoque: 'circulacion' },
    ]);
    expect(out).toHaveLength(3);
    expect(out[0].titulo).toBe('A');
    expect(new Set(out.map((s) => s.instruccion)).size).toBe(3);
    expect(out.slice(1).every((s) => FALLBACK_SUGGESTIONS.some((f) => f.instruccion === s.instruccion))).toBe(
      true,
    );
  });

  it('descarta instrucciones cortas', () => {
    const out = normalizeSuggestions([{ titulo: 'x', instruccion: 'ok', enfoque: 'x' }]);
    expect(out).toHaveLength(3);
    expect(out.every((s) => s.instruccion.length > 8)).toBe(true);
  });
});
