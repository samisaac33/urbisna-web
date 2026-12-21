import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { listSnapshots } from '@/lib/casa-mama/snapshots';

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  return Response.json({ snapshots: listSnapshots() });
}