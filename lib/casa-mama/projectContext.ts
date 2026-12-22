import fs from 'fs';
import path from 'path';
import { getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { isRemoteStudio, fetchRemoteArtifact } from '@/lib/casa-mama/studioRemote';
import { getStudioProject, DEFAULT_STUDIO_SLUG } from '@/lib/casa-mama/studioProject';
import { getCasaMamaDataDir } from '@/lib/casa-mama/runtime';

/** Contexto JSON para Estudio IA: borrador activo si existe, si no artefacto público. */
export async function loadProjectContextJson(): Promise<string> {
  const draftLocal = path.join(
    getCasaMamaDataDir(),
    'draft_arquitectura',
    'output',
    'project_data.json',
  );
  if (fs.existsSync(draftLocal)) {
    return fs.readFileSync(draftLocal, 'utf-8');
  }

  if (isRemoteStudio()) {
    const draftRes = await fetchRemoteArtifact('drafts/arquitectura/project_data.json');
    if (draftRes.ok) return draftRes.text();
    const pubRes = await fetchRemoteArtifact('project_data.json');
    if (pubRes.ok) return pubRes.text();
    return '{}';
  }

  const ctxPath = path.join(getPublicCasaMamaDir(), 'project_data.json');
  if (fs.existsSync(ctxPath)) return fs.readFileSync(ctxPath, 'utf-8');

  if (getStudioProject() === DEFAULT_STUDIO_SLUG) {
    const bundle = path.join(process.cwd(), 'public', 'casa-mama', 'project_data.json');
    if (fs.existsSync(bundle)) return fs.readFileSync(bundle, 'utf-8');
  }

  return '{}';
}