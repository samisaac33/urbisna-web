import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { runStudioCli } from '@/lib/casa-mama/runPython';

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  const result = (await runStudioCli('verify')) as {
    ok: boolean;
    alertas: Array<Record<string, unknown>>;
  };
  return Response.json(result);
}