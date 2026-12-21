import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { ensureCasaMamaRuntime } from '@/lib/casa-mama/runtime';
import { refreshPathConstants } from '@/lib/casa-mama/paths';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const result = (await runStudioCli('verify')) as {
    ok: boolean;
    alertas: Array<Record<string, unknown>>;
  };
  return Response.json(result);
}