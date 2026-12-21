import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { restoreSnapshot } from '@/lib/casa-mama/snapshots';
import { runStudioCli } from '@/lib/casa-mama/runPython';

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  const body = (await request.json()) as { snapshotId?: string };
  if (!body.snapshotId) {
    return jsonError('snapshotId requerido', 400);
  }

  restoreSnapshot(body.snapshotId);
  await runStudioCli('build', ['--scope', 'all']);

  return Response.json({ ok: true, snapshotId: body.snapshotId });
}