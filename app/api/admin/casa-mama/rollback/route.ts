import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { restoreSnapshot } from '@/lib/casa-mama/snapshots';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const body = (await request.json()) as { snapshotId?: string };
  if (!body.snapshotId) {
    return jsonError('snapshotId requerido', 400);
  }

  await restoreSnapshot(body.snapshotId);
  await runStudioCli('build', ['--scope', 'all']);

  return Response.json({ ok: true, snapshotId: body.snapshotId });
  });
}