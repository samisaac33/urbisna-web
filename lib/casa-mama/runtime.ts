import fs from 'fs';
import path from 'path';

const BUNDLE_ROOT = path.join(process.cwd(), 'proyectos', 'casa-mama');
const BUNDLE_PUBLIC = path.join(process.cwd(), 'public', 'casa-mama');

/** Deploy serverless (p. ej. Vercel): el bundle en /var/task es solo lectura. */
export function usesWritableRuntime(): boolean {
  if (process.env.CASA_MAMA_WRITABLE === '1') return true;
  if (process.env.VERCEL === '1') return true;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return true;
  return false;
}

let initialized = false;
let workspaceRoot = BUNDLE_ROOT;
let runtimeDataDir = path.join(BUNDLE_ROOT, 'data');
let publicArtifactsDir = BUNDLE_PUBLIC;

export function getCasaMamaRoot(): string {
  return workspaceRoot;
}

export function getCasaMamaDataDir(): string {
  return runtimeDataDir;
}

export function getPublicCasaMamaDir(): string {
  return publicArtifactsDir;
}

export function getBundleRoot(): string {
  return BUNDLE_ROOT;
}

const COPY_DIRS = ['config', 'src', 'scripts'] as const;
const COPY_FILES = ['build_all.py', 'requirements.txt'] as const;

function copyWorkspaceFromBundle(ws: string) {
  fs.mkdirSync(ws, { recursive: true });
  for (const dir of COPY_DIRS) {
    const src = path.join(BUNDLE_ROOT, dir);
    const dest = path.join(ws, dir);
    if (fs.existsSync(src)) {
      fs.cpSync(src, dest, { recursive: true, force: true });
    }
  }
  for (const file of COPY_FILES) {
    const src = path.join(BUNDLE_ROOT, file);
    const dest = path.join(ws, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
    }
  }
  const wsData = path.join(ws, 'data');
  fs.mkdirSync(wsData, { recursive: true });
  const stateSrc = path.join(BUNDLE_ROOT, 'data', 'discipline_state.json');
  const stateDest = path.join(wsData, 'discipline_state.json');
  if (fs.existsSync(stateSrc) && !fs.existsSync(stateDest)) {
    fs.copyFileSync(stateSrc, stateDest);
  }
}

function seedPublicArtifacts(pub: string) {
  fs.mkdirSync(pub, { recursive: true });
  if (!fs.existsSync(BUNDLE_PUBLIC)) return;
  for (const ent of fs.readdirSync(BUNDLE_PUBLIC, { withFileTypes: true })) {
    const dest = path.join(pub, ent.name);
    if (ent.isDirectory()) {
      if (!fs.existsSync(dest)) fs.cpSync(path.join(BUNDLE_PUBLIC, ent.name), dest, { recursive: true });
    } else if (!fs.existsSync(dest)) {
      fs.copyFileSync(path.join(BUNDLE_PUBLIC, ent.name), dest);
    }
  }
}

/**
 * Prepara directorios escribibles en serverless. En local es no-op (usa el repo).
 */
export async function ensureCasaMamaRuntime(): Promise<void> {
  if (initialized) return;

  if (!usesWritableRuntime()) {
    workspaceRoot = BUNDLE_ROOT;
    runtimeDataDir = path.join(BUNDLE_ROOT, 'data');
    publicArtifactsDir = BUNDLE_PUBLIC;
    initialized = true;
    return;
  }

  const ws =
    process.env.CASA_MAMA_WORKSPACE?.trim() ||
    path.join('/tmp', 'casa-mama-ws');
  const data =
    process.env.CASA_MAMA_DATA_DIR?.trim() ||
    path.join('/tmp', 'casa-mama-data');
  const pub =
    process.env.CASA_MAMA_PUBLIC_DIR?.trim() ||
    path.join('/tmp', 'casa-mama-public');

  fs.mkdirSync(data, { recursive: true });
  seedPublicArtifacts(pub);

  const marker = path.join(ws, '.runtime_init');
  if (!fs.existsSync(marker)) {
    copyWorkspaceFromBundle(ws);
    fs.writeFileSync(marker, new Date().toISOString(), 'utf-8');
  }

  workspaceRoot = ws;
  runtimeDataDir = data;
  publicArtifactsDir = pub;
  initialized = true;

  const { hydrateCostStateFromRemote } = await import('@/lib/casa-mama/costPersistence');
  await hydrateCostStateFromRemote();
}