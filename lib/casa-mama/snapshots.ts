import fs from 'fs';
import path from 'path';
import { AI_SNAPSHOTS_DIR, CASA_MAMA_ROOT, refreshPathConstants } from '@/lib/casa-mama/paths';
import type { DisciplineId } from '@/lib/casa-mama/costTracker';
import { DEFAULT_STUDIO_SLUG, getStudioProject } from '@/lib/casa-mama/studioProject';
import { localProjectRoot } from '@/lib/casa-mama/studioProjects';
import {
  isRemoteStudio,
  remoteCreateSnapshot,
  remoteListSnapshots,
  remoteRestoreSnapshot,
} from '@/lib/casa-mama/studioRemote';

const TRACKED = [
  'config/arquitectura.yaml',
  'config/estructura.yaml',
  'config/mep.yaml',
  'data/discipline_state.json',
];

export type SnapshotMeta = {
  id: string;
  timestamp: string;
  disciplina: DisciplineId;
  label: string;
};

function projectRoot(): string {
  const slug = getStudioProject();
  if (slug === DEFAULT_STUDIO_SLUG) {
    refreshPathConstants();
    return CASA_MAMA_ROOT;
  }
  return localProjectRoot(slug);
}

function snapshotsDir(): string {
  const slug = getStudioProject();
  if (slug === DEFAULT_STUDIO_SLUG) {
    refreshPathConstants();
    return AI_SNAPSHOTS_DIR;
  }
  return path.join(localProjectRoot(slug), 'data', 'snapshots');
}

function ensureSnapshotsDir() {
  const dir = snapshotsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export async function createSnapshot(
  discipline: DisciplineId,
  label?: string,
): Promise<SnapshotMeta> {
  if (isRemoteStudio()) {
    return (await remoteCreateSnapshot(discipline, label)) as SnapshotMeta;
  }

  ensureSnapshotsDir();
  const id = `snap_${Date.now()}`;
  const dir = path.join(snapshotsDir(), id);
  fs.mkdirSync(dir, { recursive: true });
  const root = projectRoot();
  for (const rel of TRACKED) {
    const src = path.join(root, rel);
    if (fs.existsSync(src)) {
      const dest = path.join(dir, rel.replace(/\//g, '__'));
      fs.copyFileSync(src, dest);
    }
  }
  const meta: SnapshotMeta = {
    id,
    timestamp: new Date().toISOString(),
    disciplina: discipline,
    label: label ?? `Antes de IA — ${discipline}`,
  };
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
  return meta;
}

export async function listSnapshots(): Promise<SnapshotMeta[]> {
  if (isRemoteStudio()) {
    return (await remoteListSnapshots()) as SnapshotMeta[];
  }

  ensureSnapshotsDir();
  const snapRoot = snapshotsDir();
  const dirs = fs.readdirSync(snapRoot, { withFileTypes: true });
  const out: SnapshotMeta[] = [];
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const metaPath = path.join(snapRoot, d.name, 'meta.json');
    if (fs.existsSync(metaPath)) {
      out.push(JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as SnapshotMeta);
    }
  }
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function restoreSnapshot(snapshotId: string): Promise<void> {
  if (isRemoteStudio()) {
    await remoteRestoreSnapshot(snapshotId);
    return;
  }

  const dir = path.join(snapshotsDir(), snapshotId);
  if (!fs.existsSync(dir)) {
    throw new Error('Snapshot no encontrado');
  }
  const root = projectRoot();
  for (const rel of TRACKED) {
    const dest = path.join(root, rel);
    const src = path.join(dir, rel.replace(/\//g, '__'));
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
  }
}