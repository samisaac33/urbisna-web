import { describe, expect, it } from 'vitest';
import { firstDraftInstruction, neonLayoutAccepted } from '@/lib/casa-mama/neonFirstDraft';

describe('firstDraftInstruction', () => {
  it('incluye recuento del programa', () => {
    const t = firstDraftInstruction(
      JSON.stringify({ kickoff_programa: { habitaciones: 3, banos: 3 } }),
    );
    expect(t).toContain('3 dormitorios');
    expect(t).toContain('dormitorio_3');
    expect(t).toContain('primer_borrador');
  });
});

describe('neonLayoutAccepted', () => {
  it('rechaza silueta vacía', () => {
    expect(
      neonLayoutAccepted(
        JSON.stringify({
          ambientes: [{ id: 'volumen_silueta' }],
          kickoff_programa: { habitaciones: 3 },
        }),
      ),
    ).toBe(false);
  });

  it('acepta planta con dormitorios y sala', () => {
    expect(
      neonLayoutAccepted(
        JSON.stringify({
          ambientes: [
            { id: 'sala_comedor' },
            { id: 'cocina' },
            { id: 'pasillo' },
            { id: 'dormitorio_master' },
            { id: 'dormitorio_2' },
          ],
          kickoff_programa: { habitaciones: 2 },
        }),
      ),
    ).toBe(true);
  });
});
