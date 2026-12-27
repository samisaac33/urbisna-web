import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRAM, mergeProgram } from '@/lib/casa-mama/loteProgram';
import {
  decorateProposalHits,
} from '@/lib/casa-mama/loteRules';
import {
  feasibility,
  localAssistTurn,
  parseKickoffUtterance,
  sanitizeKickoffPatch,
} from '@/lib/casa-mama/kickoffFeasibility';

const ALAVA = { loteArea: 316, zonaArea: 213, frenteM: 12, fondoM: 26 };

describe('parseKickoffUtterance', () => {
  it('lee dormitorios, baños, m² y garaje', () => {
    const p = parseKickoffUtterance('quiero 4 dormitorios, 3 baños y 120 m² con garaje para 2 autos');
    expect(p.habitaciones).toBe(4);
    expect(p.banos).toBe(3);
    expect(p.areaConstruccionM2).toBe(120);
    expect(p.garaje).toBe('2');
  });

  it('detecta 2 pisos y sin garaje', () => {
    const p = parseKickoffUtterance('dos pisos, sin garaje');
    expect(p.pisos).toBe(2);
    expect(p.garaje).toBe('no');
    expect(p.escalera).toBe('recta');
  });
});

describe('feasibility', () => {
  it('4 dorm + 120 m² en 1 piso no caben en zona ~213 m² si recintos empujan', () => {
    const p = mergeProgram({
      habitaciones: 4,
      banos: 4,
      areaConstruccionM2: 400,
      pisos: 1,
      garaje: '2',
    });
    const f = feasibility(ALAVA, p);
    expect(f.fitsOneFloor).toBe(false);
    expect(f.pisosMin).toBeGreaterThanOrEqual(2);
    expect(f.chips.some((c) => c.patch.pisos && c.patch.pisos >= 2)).toBe(true);
  });

  it('programa chico cabe en 1 piso', () => {
    const f = feasibility(ALAVA, DEFAULT_PROGRAM);
    expect(f.fitsOneFloor).toBe(true);
  });
});

describe('localAssistTurn', () => {
  it('aplica el texto al programa y responde', () => {
    const t = localAssistTurn({
      message: '3 habitaciones y 2 baños',
      program: DEFAULT_PROGRAM,
      brief: ALAVA,
    });
    expect(t.program_patch.habitaciones).toBe(3);
    expect(t.program_patch.banos).toBe(2);
    expect(t.reply).toMatch(/3 dorm/);
  });
});

describe('sanitizeKickoffPatch', () => {
  it('ignora campos y valores inválidos', () => {
    const p = sanitizeKickoffPatch({
      habitaciones: 99,
      garaje: 'helicoptero',
      estudio: 'si',
      areaConstruccionM2: '80',
    });
    expect(p.habitaciones).toBe(6);
    expect(p.garaje).toBeUndefined();
    expect(p.estudio).toBe(true);
    expect(p.areaConstruccionM2).toBe(80);
  });
});

describe('decorateProposalHits', () => {
  it('deja al menos una silueta seleccionable', () => {
    const hits = decorateProposalHits([
      {
        errors: [
          { code: 'fuera_lote', level: 'error', msg: 'sale', fields: ['huella'] },
          { code: 'm2_desvio', level: 'error', msg: 'm2', fields: ['m2'] },
        ],
        warnings: [],
      },
      {
        errors: [{ code: 'fuera_lote', level: 'error', msg: 'sale', fields: ['huella'] }],
        warnings: [],
      },
    ]);
    expect(hits.some((h) => h.selectable)).toBe(true);
    expect(hits.filter((h) => h.selectable).length).toBeGreaterThanOrEqual(1);
  });

  it('m2_desvio no bloquea la elección', () => {
    const hits = decorateProposalHits([
      {
        errors: [{ code: 'm2_desvio', level: 'error', msg: 'm2', fields: ['m2'] }],
        warnings: [],
      },
    ]);
    expect(hits[0].selectable).toBe(true);
    expect(hits[0].errors).toHaveLength(0);
    expect(hits[0].warnings.some((w) => w.code === 'm2_desvio')).toBe(true);
  });
});
