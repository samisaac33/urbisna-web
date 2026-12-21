import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { listSnapshots } from '@/lib/casa-mama/snapshots';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  await ensureCasaMamaRuntime();
  refreshPathConstants();
  return Response.json({ snapshots: await listSnapshots() });
}