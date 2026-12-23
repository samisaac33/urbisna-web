import { describe, expect, it } from 'vitest';
import {
  huellaTipologiaId,
  tipologiaPromptBlocks,
} from '@/lib/casa-mama/huellaTipologia';

describe('tipologiaPromptBlocks', () => {
  it('vacío en compacta', () => {
    expect(
      tipologiaPromptBlocks(
        JSON.stringify({ edificacion: { huella_tipologia: 'compacta' } }),
      ),
    ).toEqual([]);
  });

  it('incluye ele_der', () => {
    const b = tipologiaPromptBlocks(
      JSON.stringify({ edificacion: { huella_tipologia: 'ele_der' } }),
    );
    expect(b.join(' ')).toContain('ele_der');
    expect(b.join(' ')).toContain('L derecha');
    expect(huellaTipologiaId(JSON.stringify({ edificacion: { huella_tipologia: 'ele' } }))).toBe(
      'ele_izq',
    );
  });
});