import fs from 'fs';
import path from 'path';
import { jsonError } from '@/lib/casa-mama/admin-auth';
import { refreshPathConstants } from '@/lib/casa-mama/paths';
import { ensureCasaMamaRuntime, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { fetchRemoteArtifact, isRemoteStudio } from '@/lib/casa-mama/studioRemote';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { DEFAULT_STUDIO_SLUG, getStudioProject } from '@/lib/casa-mama/studioProject';
import { localProjectRoot } from '@/lib/casa-mama/studioProjects';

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

function fileResponse(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  const body = fs.readFileSync(filePath);
  return new Response(body, {
    headers: {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=60',
    },
  });
}

async function remoteOr404(rel: string) {
  if (!isRemoteStudio()) return jsonError('Archivo no encontrado', 404);
  const remote = await fetchRemoteArtifact(rel);
  if (!remote.ok) return jsonError('Archivo no encontrado', 404);
  const ext = path.extname(rel).toLowerCase();
  return new Response(remote.body, {
    headers: {
      'Content-Type': remote.headers.get('content-type') ?? MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=60',
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  return withStudioRequest(request, async () => {
    await ensureCasaMamaRuntime();
    refreshPathConstants();

    const { path: segments } = await context.params;
    const rel = (segments ?? []).join('/');
    if (!rel || rel.includes('..')) {
      return jsonError('Ruta no válida', 400);
    }

    const slug = getStudioProject();
    if (slug !== DEFAULT_STUDIO_SLUG) {
      const local = path.join(localProjectRoot(slug), 'public', rel);
      if (fs.existsSync(local) && fs.statSync(local).isFile()) {
        return fileResponse(local);
      }
      return remoteOr404(rel);
    }

    const runtimeFile = path.join(getPublicCasaMamaDir(), rel);
    const bundleFile = path.join(process.cwd(), 'public', 'casa-mama', rel);
    const filePath = fs.existsSync(runtimeFile) ? runtimeFile : bundleFile;

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return fileResponse(filePath);
    }
    return remoteOr404(rel);
  });
}
