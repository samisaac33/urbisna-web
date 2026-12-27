import { jsonError } from '@/lib/casa-mama/admin-auth';
import type { ProgramSlotWithOutput } from '@/lib/marketing-b2c/types';
import { withAdminRequest } from '@/lib/marketing-b2c/withAdminRequest';

export const runtime = 'nodejs';

/** v1: stub — la programación Meta requiere META_IG_* configurado. */
export async function POST(request: Request) {
  return withAdminRequest(request, async () => {
    const body = (await request.json()) as {
      dayIndex: number;
      slots: ProgramSlotWithOutput[];
    };
    if (body.dayIndex == null || !Array.isArray(body.slots)) {
      return jsonError('dayIndex y slots requeridos', 400);
    }
    const token = process.env.META_IG_ACCESS_TOKEN?.trim();
    if (!token) {
      return Response.json({
        ok: false,
        code: 'META_NOT_CONFIGURED',
        message:
          'Integración Instagram no configurada. Marca manualmente o descarga imagen + caption.',
      });
    }
    return Response.json({
      ok: false,
      code: 'META_SCHEDULE_PENDING',
      message: 'Programación batch pendiente de implementar en esta versión.',
    });
  });
}