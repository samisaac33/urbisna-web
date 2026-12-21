import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { runWithStudioProject, studioSlugFromRequest } from '@/lib/casa-mama/studioProject';

export async function withStudioRequest(
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  return runWithStudioProject(studioSlugFromRequest(request), handler);
}
