import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { listSnapshots } from '@/lib/casa-mama/snapshots';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return withStudioRequest(request, async () => {
    await ensureCasaMamaRuntime();
    refreshPathConstants();
    return Response.json({ snapshots: await listSnapshots() });
  });
}