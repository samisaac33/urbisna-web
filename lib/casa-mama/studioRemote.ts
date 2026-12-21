import fs from 'fs';
import path from 'path';
import { getStudioProject } from '@/lib/casa-mama/studioProject';

export function isRemoteStudio(): boolean {
  return Boolean(process.env.CASA_MAMA_STUDIO_API_URL?.trim());
}

export function studioBaseUrl(): string {
  const u = process.env.CASA_MAMA_STUDIO_API_URL?.trim();
  if (!u) throw new Error('CASA_MAMA_STUDIO_API_URL no configurado');
  return u.replace(/\/$/, '');
}

export function studioHeaders(json = true): HeadersInit {
  const secret = process.env.CASA_MAMA_STUDIO_SECRET ?? '';
  if (!secret) {
    throw new Error('CASA_MAMA_STUDIO_SECRET no configurado (debe coincidir con STUDIO_API_SECRET en el VPS)');
  }
  const h: Record<string, string> = {
    'X-Studio-Secret': secret,
    'X-Studio-Project': getStudioProject(),
  };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

async function parseError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { detail?: string | { msg?: string }[]; error?: string };
    if (Array.isArray(j.detail)) {
      return j.detail.map((d) => d.msg).filter(Boolean).join('; ') || res.statusText;
    }
    return (typeof j.detail === 'string' ? j.detail : undefined) ?? j.error ?? res.statusText;
  } catch {
    return res.statusText;
  }
}

export async function remoteStudioVerify(): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/verify`, {
    method: 'POST',
    headers: studioHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteStudioApply(discipline: string, payload: unknown): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/apply`, {
    method: 'POST',
    headers: studioHeaders(),
    body: JSON.stringify({ discipline, payload }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteSaveLote(payload: unknown): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/lote`, {
    method: 'POST',
    headers: studioHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteGetLote(): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/lote`, {
    headers: studioHeaders(false),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteStudioBuild(scope: string): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/build`, {
    method: 'POST',
    headers: studioHeaders(),
    body: JSON.stringify({ scope }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteListSnapshots(): Promise<unknown[]> {
  const res = await fetch(`${studioBaseUrl()}/v1/snapshots`, {
    headers: studioHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const j = (await res.json()) as { snapshots: unknown[] };
  return j.snapshots;
}

export async function remoteCreateSnapshot(
  discipline: string,
  label?: string,
): Promise<unknown> {
  const res = await fetch(`${studioBaseUrl()}/v1/snapshots`, {
    method: 'POST',
    headers: studioHeaders(),
    body: JSON.stringify({ discipline, label }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function remoteRestoreSnapshot(snapshotId: string): Promise<void> {
  const res = await fetch(`${studioBaseUrl()}/v1/snapshots/restore`, {
    method: 'POST',
    headers: studioHeaders(),
    body: JSON.stringify({ snapshot_id: snapshotId }),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function fetchRemoteArtifact(relPath: string): Promise<Response> {
  const clean = relPath.replace(/^\//, '');
  const res = await fetch(`${studioBaseUrl()}/v1/artifacts/${clean}`, {
    headers: studioHeaders(false),
  });
  return res;
}

/** Descarga artefacto remoto al directorio public escribible local (cache). */
export async function mirrorRemoteArtifact(
  relPath: string,
  localDest: string,
): Promise<boolean> {
  const res = await fetchRemoteArtifact(relPath);
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(localDest), { recursive: true });
  fs.writeFileSync(localDest, buf);
  return true;
}