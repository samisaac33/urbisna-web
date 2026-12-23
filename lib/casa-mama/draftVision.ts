import fs from 'fs';
import path from 'path';
import { getCasaMamaDataDir, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import { fetchRemoteArtifact, isRemoteStudio } from '@/lib/casa-mama/studioRemote';
import { DEFAULT_STUDIO_SLUG, getStudioProject } from '@/lib/casa-mama/studioProject';

export const A01_PNG = 'A01_planta_arquitectonica.png';
/** Tope para no inflar el request a Gemini (lámina raster). */
export const MAX_A01_PNG_BYTES = 3.5 * 1024 * 1024;

export type DraftPlanImage = {
  mimeType: 'image/png';
  data: string;
  source: string;
};

export function pngFromBuffer(buf: Buffer, source: string): DraftPlanImage | null {
  if (!buf.length || buf.length > MAX_A01_PNG_BYTES) return null;
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mimeType: 'image/png', data: buf.toString('base64'), source };
  }
  return null;
}

async function fromRemote(rel: string): Promise<DraftPlanImage | null> {
  const res = await fetchRemoteArtifact(rel);
  if (!res.ok) return null;
  return pngFromBuffer(Buffer.from(await res.arrayBuffer()), rel);
}

/** PNG del A01 del borrador (prioridad), o el publicado. */
export async function loadDraftA01Png(): Promise<DraftPlanImage | null> {
  const localDraft = path.join(
    getCasaMamaDataDir(),
    'draft_arquitectura',
    'output',
    A01_PNG,
  );
  if (fs.existsSync(localDraft)) {
    const got = pngFromBuffer(fs.readFileSync(localDraft), localDraft);
    if (got) return got;
  }

  if (isRemoteStudio()) {
    const draft = await fromRemote(`drafts/arquitectura/${A01_PNG}`);
    if (draft) return draft;
    const pub = await fromRemote(A01_PNG);
    if (pub) return pub;
  }

  const pubLocal = path.join(getPublicCasaMamaDir(), A01_PNG);
  if (fs.existsSync(pubLocal)) {
    const got = pngFromBuffer(fs.readFileSync(pubLocal), pubLocal);
    if (got) return got;
  }

  if (getStudioProject() === DEFAULT_STUDIO_SLUG) {
    const bundled = path.join(process.cwd(), 'public', 'casa-mama', A01_PNG);
    if (fs.existsSync(bundled)) {
      return pngFromBuffer(fs.readFileSync(bundled), bundled);
    }
  }

  return null;
}

/** Recorte de project_data para sugerencias (menos tokens). */
export function compactProjectContextForSuggest(json: string): string {
  try {
    const d = JSON.parse(json) as Record<string, unknown>;
    const arq =
      d.arquitectura && typeof d.arquitectura === 'object'
        ? (d.arquitectura as Record<string, unknown>)
        : d;
    const ambs = Array.isArray(arq.ambientes) ? arq.ambientes : [];
    const vanos = Array.isArray(arq.vanos) ? arq.vanos : [];
    return JSON.stringify({
      marco_local: d.marco_local ?? arq.marco_local,
      implantacion: arq.implantacion,
      ia_notas: arq.ia_notas,
      kickoff_programa: arq.kickoff_programa,
      ambientes: ambs.map((a) => {
        const x = a as { id?: string; nombre?: string; tipo?: string };
        return { id: x.id, nombre: x.nombre, tipo: x.tipo };
      }),
      vanos: vanos.map((v) => {
        const x = v as { id?: string; tipo?: string; subtipo?: string };
        return { id: x.id, tipo: x.tipo, subtipo: x.subtipo };
      }),
    });
  } catch {
    return json.slice(0, 8000);
  }
}
