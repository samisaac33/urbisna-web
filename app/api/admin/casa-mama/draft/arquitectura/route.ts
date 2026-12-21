import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import {
  discardDraftArquitectura,
  getDraftArchStatus,
  promoteDraftArquitectura,
} from '@/lib/casa-mama/draftArquitectura';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  const status = await getDraftArchStatus();
  return Response.json(status);
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const body = (await request.json()) as { action?: string };
  if (body.action === 'promote') {
    try {
      await promoteDraftArquitectura();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error al aplicar borrador';
      return jsonError(msg, 500);
    }
    return Response.json({ ok: true, action: 'promote' });
  }
  if (body.action === 'discard') {
    await discardDraftArquitectura();
    return Response.json({ ok: true, action: 'discard' });
  }
  return jsonError('action debe ser promote o discard', 400);
}