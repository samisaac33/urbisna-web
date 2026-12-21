import fs from 'fs';
import path from 'path';
import {
  DEFAULT_STUDIO_SLUG,
  isValidStudioSlug,
  slugifyProjectName,
  type StudioProjectMeta,
} from '@/lib/casa-mama/studioProjectShared';
import { isRemoteStudio, studioBaseUrl, studioHeaders } from '@/lib/casa-mama/studioRemote';
import { getCasaMamaRoot } from '@/lib/casa-mama/runtime';

const TEMPLATE_SLUG = DEFAULT_STUDIO_SLUG;

export function localProjectsDir(): string {
  return (
    process.env.STUDIO_PROJECTS_DIR?.trim() ||
    path.join(process.cwd(), 'tmp', 'studio-projects')
  );
}

export function localProjectRoot(slug: string): string {
  if (slug === TEMPLATE_SLUG) return getCasaMamaRoot();
  return path.join(localProjectsDir(), slug);
}

async function remoteJson<T>(suffix: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${studioBaseUrl()}${suffix}`, {
    ...init,
    headers: studioHeaders(Boolean(init?.body)),
  });
  if (!res.ok) {
    const raw = await res.text();
    let msg = raw || res.statusText;
    try {
      const j = JSON.parse(raw) as { detail?: string; error?: string };
      if (typeof j.detail === 'string') msg = j.detail;
      else if (j.error) msg = j.error;
    } catch {
      /* texto plano */
    }
    const err = new Error(msg);
    (err as Error & { status: number }).status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

function listLocal(): StudioProjectMeta[] {
  const items: StudioProjectMeta[] = [
    {
      slug: TEMPLATE_SLUG,
      name: 'Casa Mamá',
      createdAt: null,
      template: true,
      hasCover: fs.existsSync(path.join(process.cwd(), 'public', 'casa-mama', 'A01_planta_arquitectonica.png')),
    },
  ];
  const dir = localProjectsDir();
  if (!fs.existsSync(dir)) return items;
  for (const name of fs.readdirSync(dir).sort()) {
    const root = path.join(dir, name);
    const yaml = path.join(root, 'config', 'arquitectura.yaml');
    if (!fs.existsSync(yaml)) continue;
    let meta: { name?: string; createdAt?: string } = {};
    const metaPath = path.join(root, 'meta.json');
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as typeof meta;
      } catch {
        /* ignore */
      }
    }
    const pub = path.join(root, 'public');
    items.push({
      slug: name,
      name: meta.name || name,
      createdAt: meta.createdAt ?? null,
      template: false,
      hasCover:
        fs.existsSync(path.join(pub, 'A01_planta_arquitectonica.png')) ||
        fs.existsSync(path.join(pub, 'A01_planta_arquitectonica.svg')),
    });
  }
  return items;
}

function cloneLocal(name: string, slug: string): StudioProjectMeta {
  const dest = path.join(localProjectsDir(), slug);
  if (fs.existsSync(dest) || slug === TEMPLATE_SLUG) {
    const err = new Error('Ya existe un proyecto con ese slug');
    (err as Error & { status: number }).status = 409;
    throw err;
  }
  const root = path.join(process.cwd(), 'proyectos', 'casa-mama');
  const destCfg = path.join(dest, 'config');
  fs.mkdirSync(destCfg, { recursive: true });
  for (const name of [
    'ai_pricing.json',
    'ai_system_prefix.md',
    'ai_instruction_refine_prefix.md',
    'apus_manabi.yaml',
    'estructura.yaml',
    'mep.yaml',
  ]) {
    const src = path.join(root, 'config', name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(destCfg, name));
  }
  for (const yml of ['terreno.yaml', 'arquitectura.yaml']) {
    const generic = path.join(root, 'template', yml);
    const fallback = path.join(root, 'config', yml);
    fs.copyFileSync(fs.existsSync(generic) ? generic : fallback, path.join(destCfg, yml));
  }
  fs.mkdirSync(path.join(dest, 'data'), { recursive: true });
  fs.mkdirSync(path.join(dest, 'public'), { recursive: true });
  const createdAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(dest, 'meta.json'),
    JSON.stringify({ slug, name, createdAt, template: 'generic', kickoff: true }, null, 2),
    'utf-8',
  );
  return { slug, name, createdAt, template: false, hasCover: false };
}

export async function listStudioProjects(): Promise<StudioProjectMeta[]> {
  if (isRemoteStudio()) {
    const j = await remoteJson<{ projects: StudioProjectMeta[] }>('/v1/projects');
    return j.projects ?? [];
  }
  return listLocal();
}

export async function createStudioProject(
  name: string,
  slugInput?: string,
): Promise<StudioProjectMeta> {
  const cleanName = name.trim();
  if (!cleanName) {
    const err = new Error('Nombre vacío');
    (err as Error & { status: number }).status = 400;
    throw err;
  }
  const slug = (slugInput?.trim() || slugifyProjectName(cleanName)).toLowerCase();
  if (!isValidStudioSlug(slug) || slug === TEMPLATE_SLUG) {
    const err = new Error('Slug no válido');
    (err as Error & { status: number }).status = 400;
    throw err;
  }
  if (isRemoteStudio()) {
    return remoteJson<StudioProjectMeta>('/v1/projects', {
      method: 'POST',
      body: JSON.stringify({ name: cleanName, slug }),
    });
  }
  return cloneLocal(cleanName, slug);
}
