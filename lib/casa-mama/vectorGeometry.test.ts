import { describe, expect, it } from 'vitest';
import {
  applyCalibrationToProposal,
  moveLinkedVertices,
  validateVectorProposal,
  weldCoincidentVertices,
} from '@/lib/casa-mama/vectorGeometry';
import type { VectorProposal } from '@/lib/casa-mama/vectorAssist';

const basePrograma = {
  dormitorios_detectados: 2,
  banos_detectados: 1,
  area_cubierta_m2: 80,
  coincide_programa: true,
  nota: '',
};

describe('vectorGeometry', () => {
  it('mueve vértices enlazados', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'A',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [0, 0],
            [5, 0],
            [5, 4],
            [0, 4],
          ],
        },
        {
          id: 'b',
          nombre: 'B',
          tipo: 'habitacion',
          confidence: 'alta',
          vertices_local_m: [
            [5, 0],
            [10, 0],
            [10, 4],
            [5, 4],
          ],
        },
      ],
      questions: [],
      programa: basePrograma,
    };
    const keys = [`a\x001`, `b\x000`];
    const next = moveLinkedVertices(proposal, keys, 5.5, 0, 5, 0, 10, 8, 0.05, true);
    expect(next.rooms[0].vertices_local_m[1][0]).toBe(5.5);
    expect(next.rooms[1].vertices_local_m[0][0]).toBe(5.5);
  });

  it('detecta solapes', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'A',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [0, 0],
            [8, 0],
            [8, 8],
            [0, 8],
          ],
        },
        {
          id: 'b',
          nombre: 'B',
          tipo: 'habitacion',
          confidence: 'alta',
          vertices_local_m: [
            [2, 2],
            [9, 2],
            [9, 9],
            [2, 9],
          ],
        },
      ],
      questions: [],
      programa: basePrograma,
    };
    const v = validateVectorProposal(proposal, 10, 10);
    expect(v.ok).toBe(false);
    expect(v.issues.some((i) => i.code === 'solapes')).toBe(true);
  });

  it('weld une vértices coincidentes', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'A',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [0, 0],
            [5, 0],
            [5, 4],
            [0, 4],
          ],
        },
        {
          id: 'b',
          nombre: 'B',
          tipo: 'habitacion',
          confidence: 'alta',
          vertices_local_m: [
            [5.02, 0.01],
            [10, 0],
            [10, 4],
            [5, 4],
          ],
        },
      ],
      questions: [],
      programa: basePrograma,
    };
    const next = weldCoincidentVertices(proposal);
    expect(next.rooms[0].vertices_local_m[1][0]).toBe(next.rooms[1].vertices_local_m[0][0]);
  });

  it('aplica calibración a recintos', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'A',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [0, 0],
            [5, 0],
            [5, 5],
            [0, 5],
          ],
        },
      ],
      questions: [],
      programa: basePrograma,
    };
    const cal = {
      imageA: [0.1, 0.9] as [number, number],
      localA: [0, 0] as [number, number],
      imageB: [0.9, 0.1] as [number, number],
      localB: [10, 10] as [number, number],
    };
    const next = applyCalibrationToProposal(proposal, cal, 10, 10);
    expect(next.rooms[0].vertices_local_m[1]).not.toEqual(proposal.rooms[0].vertices_local_m[1]);
  });
});