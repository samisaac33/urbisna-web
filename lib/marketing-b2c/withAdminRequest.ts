import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';

export async function withAdminRequest(
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);
  return handler();
}