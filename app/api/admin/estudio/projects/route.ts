import { jsonError } from '@/lib/casa-mama/admin-auth';
import { withStudioRequest } from '@/lib/casa-mama/withStudioRequest';
import { createStudioProject, listStudioProjects } from '@/lib/casa-mama/studioProjects';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return withStudioRequest(request, async () => {
    try {
      const projects = await listStudioProjects();
      return Response.json({ projects });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'No se pudo listar proyectos';
      return jsonError(msg, 502);
    }
  });
}

export async function POST(request: Request) {
  return withStudioRequest(request, async () => {
    const body = (await request.json()) as { name?: string; slug?: string };
    try {
      const project = await createStudioProject(body.name ?? '', body.slug);
      return Response.json(project, { status: 201 });
    } catch (e) {
      const status = (e as Error & { status?: number }).status ?? 500;
      const msg = e instanceof Error ? e.message : 'No se pudo crear el proyecto';
      return jsonError(msg, status >= 400 && status < 600 ? status : 500);
    }
  });
}
