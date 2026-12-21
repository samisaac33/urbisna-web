import fs from 'fs';
import path from 'path';
import { requireAdmin, jsonError } from '@/lib/casa-mama/admin-auth';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import { ensureCasaMamaRuntime, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { fetchRemoteArtifact, isRemoteStudio } from '@/lib/casa-mama/studioRemote';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MIME: Record<string, string> = {
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.dxf': 'application/dxf',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.mp4': 'video/mp4',
};

export async function GET(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return jsonError(auth.message, auth.status);

  await ensureCasaMamaRuntime();
  refreshPathConstants();

  const { path: segments } = await context.params;
  const rel = (segments ?? []).join('/');
  if (!rel || rel.includes('..')) {
    return jsonError('Ruta no válida', 400);
  }

  const runtimeFile = path.join(getPublicCasaMamaDir(), rel);
  const bundleFile = path.join(process.cwd(), 'public', 'casa-mama', rel);
  let filePath = fs.existsSync(runtimeFile) ? runtimeFile : bundleFile;

  if ((!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) && isRemoteStudio()) {
    const remote = await fetchRemoteArtifact(rel);
    if (remote.ok) {
      const ext = path.extname(rel).toLowerCase();
      return new Response(remote.body, {
        headers: {
          'Content-Type': remote.headers.get('content-type') ?? MIME[ext] ?? 'application/octet-stream',
          'Cache-Control': 'private, max-age=60',
        },
      });
    }
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return jsonError('Archivo no encontrado', 404);
  }

  const ext = path.extname(filePath).toLowerCase();
  const body = fs.readFileSync(filePath);
  return new Response(body, {
    headers: {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=60',
    },
  });
}