import { describe, expect, it } from 'vitest';
import {
  applyVectorAnswer,
  moveVectorVertex,
  proposalToArchitecturalPayload,
  sanitizeVectorProposal,
  vectorRoomAreaM2,
  type VectorProposal,
} from '@/lib/casa-mama/vectorAssist';

const ctx = { W: 10, D: 8, habitaciones: 2, banos: 1, areaConstruccionM2: 80 };

describe('vectorAssist', () => {
  it('sanitiza recintos al marco', () => {
    const raw = {
      summary: 'ok',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'Sala',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [-1, 0],
            [12, 0],
            [12, 4],
            [0, 4],
          ],
        },
      ],
      questions: [],
      programa: {
        dormitorios_detectados: 2,
        banos_detectados: 1,
        area_cubierta_m2: 40,
        coincide_programa: true,
      },
    };
    const p = sanitizeVectorProposal(raw, ctx);
    expect(p.rooms[0].vertices_local_m[0][0]).toBe(0);
    expect(p.rooms[0].vertices_local_m[1][0]).toBe(10);
  });

  it('aplica respuesta y quita pregunta blocking', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: false,
      rooms: [
        {
          id: 'zona_n',
          nombre: 'Zona dudosa',
          tipo: 'servicio',
          confidence: 'baja',
          vertices_local_m: [
            [1, 1],
            [3, 1],
            [3, 3],
            [1, 3],
          ],
        },
      ],
      questions: [
        {
          id: 'q1',
          prompt: '¿Baño o closet?',
          room_ids: ['zona_n'],
          blocking: true,
          options: [
            {
              id: 'b',
              label: 'Baño social',
              action: 'label_room',
              room_id: 'zona_n',
              nombre: 'Baño social',
              tipo: 'servicio',
            },
          ],
        },
      ],
      programa: {
        dormitorios_detectados: 2,
        banos_detectados: 1,
        area_cubierta_m2: 10,
        coincide_programa: true,
        nota: '',
      },
    };
    const next = applyVectorAnswer(proposal, 'q1', 'b');
    expect(next.questions).toHaveLength(0);
    expect(next.rooms[0].nombre).toBe('Baño social');
    expect(next.ready_to_confirm).toBe(true);
  });

  it('mueve vértice dentro del marco', () => {
    const proposal: VectorProposal = {
      summary: 'x',
      ready_to_confirm: true,
      rooms: [
        {
          id: 'a',
          nombre: 'Sala',
          tipo: 'social',
          confidence: 'alta',
          vertices_local_m: [
            [0, 0],
            [5, 0],
            [5, 4],
            [0, 4],
          ],
        },
      ],
      questions: [],
      programa: {
        dormitorios_detectados: 1,
        banos_detectados: 1,
        area_cubierta_m2: 20,
        coincide_programa: true,
        nota: '',
      },
    };
    const next = moveVectorVertex(proposal, 'a', 1, 6, 0, 10, 8);
    expect(next.rooms[0].vertices_local_m[1][0]).toBe(6);
    expect(vectorRoomAreaM2(next.rooms[0])).toBeGreaterThan(19);
  });

  it('genera payload arquitectónico', () => {
    const proposal = sanitizeVectorProposal(
      {
        summary: 's',
        ready_to_confirm: true,
        rooms: [
          {
            id: 'd1',
            nombre: 'Dorm',
            tipo: 'habitacion',
            confidence: 'alta',
            vertices_local_m: [
              [0, 0],
              [4, 0],
              [4, 3],
              [0, 3],
            ],
          },
        ],
        questions: [],
        programa: { dormitorios_detectados: 1, banos_detectados: 1, area_cubierta_m2: 12 },
      },
      ctx,
    );
    const payload = proposalToArchitecturalPayload(proposal);
    expect(payload.operaciones).toEqual([{ tipo: 'redistribuir_planta' }]);
    expect((payload.ambientes as unknown[]).length).toBe(1);
  });
});