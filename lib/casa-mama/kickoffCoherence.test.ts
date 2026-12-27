import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRAM, mergeProgram } from '@/lib/casa-mama/loteProgram';
import { mergeKickoffTurnPatches, stripInfeasibleLlmPatch } from '@/lib/casa-mama/kickoffCoherence';

const brief = { loteArea: 316, zonaArea: 213, frenteM: 12, fondoM: 26 };

describe('kickoffCoherence', () => {
  it('bloquea subir m² en 1 piso cuando no cabe', () => {
    const base = mergeProgram({
      ...DEFAULT_PROGRAM,
      habitaciones: 4,
      banos: 4,
      areaConstruccionM2: 120,
      pisos: 1,
    });
    const out = stripInfeasibleLlmPatch(base, brief, { areaConstruccionM2: 250 });
    expect(out.areaConstruccionM2).toBeUndefined();
  });

  it('prioriza parche local sobre LLM', () => {
    const program = mergeProgram({ ...DEFAULT_PROGRAM, areaConstruccionM2: 100, pisos: 1 });
    const merged = mergeKickoffTurnPatches(
      program,
      brief,
      { habitaciones: 2 },
      { areaConstruccionM2: 300, habitaciones: 5 },
    );
    expect(merged.habitaciones).toBe(2);
    expect(merged.areaConstruccionM2).toBeUndefined();
  });
});