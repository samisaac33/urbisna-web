import fs from 'fs';
import path from 'path';
import { isRemoteStudio } from '@/lib/casa-mama/studioRemote';
import { runStudioCli } from '@/lib/casa-mama/runPython';
import { getStudioProject } from '@/lib/casa-mama/studioProject';

export type DraftArchStatus = {
  active: boolean;
  files: string[];
  meta: Record<string, unknown>;
};

async function remoteDraft<T>(pathSuffix: string, init?: RequestInit): Promise<T> {
  const base = process.env.CASA_MAMA_STUDIO_API_URL?.trim().replace(/\/$/, '');
  const secret = process.env.CASA_MAMA_STUDIO_SECRET ?? '';
  if (!base || !secret) throw new Error('Studio remoto no configurado');
  const res = await fetch(`${base}${pathSuffix}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Studio-Secret': secret,
      'X-Studio-Project': getStudioProject(),
      ...(init?.headers as Record<string, string>),
    },
  });
  if (!res.ok) {
    const raw = await res.text();
    try {
      const j = JSON.parse(raw) as { detail?: string };
      throw new Error(typeof j.detail === 'string' ? j.detail : raw || res.statusText);
    } catch (e) {
      if (e instanceof Error && e.message && e.message !== raw) throw e;
      throw new Error(raw || res.statusText);
    }
  }
  return res.json() as Promise<T>;
}

export async function getDraftArchStatus(): Promise<DraftArchStatus> {
  if (isRemoteStudio()) {
    return remoteDraft<DraftArchStatus>('/v1/draft/arquitectura/status', { method: 'GET' });
  }
  return (await runStudioCli('draft-arch', ['status'])) as DraftArchStatus;
}

export async function applyDraftArquitectura(payload: unknown): Promise<void> {
  if (isRemoteStudio()) {
    await remoteDraft('/v1/draft/arquitectura/apply', {
      method: 'POST',
      body: JSON.stringify({ payload }),
    });
    return;
  }
  const jsonPath = path.join(process.cwd(), 'proyectos/casa-mama/data/incoming_draft_arch.json');
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf-8');
  await runStudioCli('draft-arch', ['apply', '--json', jsonPath]);
}

export async function buildDraftArquitecturaA01(): Promise<{ files: string[] }> {
  if (isRemoteStudio()) {
    return remoteDraft('/v1/draft/arquitectura/build', { method: 'POST', body: '{}' });
  }
  return (await runStudioCli('draft-arch', ['build'])) as { files: string[] };
}

export async function verifyDraftArquitectura(): Promise<{
  ok: boolean;
  alertas: Array<Record<string, unknown>>;
}> {
  if (isRemoteStudio()) {
    return remoteDraft('/v1/draft/arquitectura/verify', { method: 'POST', body: '{}' });
  }
  return (await runStudioCli('draft-arch', ['verify'])) as {
    ok: boolean;
    alertas: Array<Record<string, unknown>>;
  };
}

export async function packKickoffRooms(): Promise<void> {
  if (isRemoteStudio()) {
    await remoteDraft('/v1/draft/arquitectura/pack', { method: 'POST', body: '{}' });
    return;
  }
  await runStudioCli('draft-arch', ['pack']);
}

export async function promoteDraftArquitectura(): Promise<void> {
  if (isRemoteStudio()) {
    await remoteDraft('/v1/draft/arquitectura/promote', { method: 'POST', body: '{}' });
    return;
  }
  await runStudioCli('draft-arch', ['promote']);
  await runStudioCli('build', ['--scope', 'all']);
}

export async function discardDraftArquitectura(): Promise<void> {
  if (isRemoteStudio()) {
    await remoteDraft('/v1/draft/arquitectura', { method: 'DELETE' });
    return;
  }
  await runStudioCli('draft-arch', ['discard']);
}

export function draftArtifactPath(file: string): string {
  return `drafts/arquitectura/${file.replace(/^\//, '')}`;
}