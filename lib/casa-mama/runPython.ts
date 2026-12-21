import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { getCasaMamaRoot, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';
import {
  isRemoteStudio,
  remoteSaveLote,
  remoteStudioApply,
  remoteStudioBuild,
  remoteStudioVerify,
} from '@/lib/casa-mama/studioRemote';
import { DEFAULT_STUDIO_SLUG, getStudioProject } from '@/lib/casa-mama/studioProject';
import { localProjectRoot } from '@/lib/casa-mama/studioProjects';

const execFileAsync = promisify(execFile);

function projectCliEnv(): Record<string, string> {
  const slug = getStudioProject();
  if (slug === DEFAULT_STUDIO_SLUG) {
    return { CASA_MAMA_PUBLIC_DIR: getPublicCasaMamaDir() };
  }
  const proj = localProjectRoot(slug);
  return {
    CASA_MAMA_PROJECT_ROOT: proj,
    CASA_MAMA_DATA_DIR: path.join(proj, 'data'),
    CASA_MAMA_PUBLIC_DIR: path.join(proj, 'public'),
  };
}

export async function runCasaMamaPython(
  args: string[],
  timeoutMs = 180_000,
): Promise<{ stdout: string; stderr: string }> {
  const root = getCasaMamaRoot();
  const venvPy = path.join(root, '.venv', 'bin', 'python');
  const py = process.env.CASA_MAMA_PYTHON ?? venvPy;
  try {
    const { stdout, stderr } = await execFileAsync(py, args, {
      cwd: root,
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      env: {
        ...process.env,
        PYTHONPATH: path.join(root, 'src'),
        ...projectCliEnv(),
      },
    });
    return { stdout, stderr };
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT') {
      throw new Error(
        'Motor Python no disponible en este entorno. Configure CASA_MAMA_STUDIO_API_URL (VPS) o CASA_MAMA_PYTHON en local.',
      );
    }
    const detail = err.stderr?.trim() || err.message;
    throw new Error(`Motor casa-mama: ${detail}`);
  }
}

function parseApplyFlags(flags: string[]): { discipline: string; jsonPath: string } {
  let discipline = '';
  let jsonPath = '';
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--discipline' && flags[i + 1]) discipline = flags[++i];
    if (flags[i] === '--json' && flags[i + 1]) jsonPath = flags[++i];
  }
  if (!discipline || !jsonPath) throw new Error('apply requiere --discipline y --json');
  return { discipline, jsonPath };
}

function parseBuildScope(flags: string[]): string {
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--scope' && flags[i + 1]) return flags[++i];
  }
  return 'all';
}

export async function runStudioCli(
  subcommand: string,
  flags: string[] = [],
): Promise<unknown> {
  if (isRemoteStudio()) {
    if (subcommand === 'verify') return remoteStudioVerify();
    if (subcommand === 'apply') {
      const { discipline, jsonPath } = parseApplyFlags(flags);
      const payload = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as unknown;
      return remoteStudioApply(discipline, payload);
    }
    if (subcommand === 'build') {
      return remoteStudioBuild(parseBuildScope(flags));
    }
    if (subcommand === 'lote') {
      let jsonPath = '';
      for (let i = 0; i < flags.length; i++) {
        if (flags[i] === '--json' && flags[i + 1]) jsonPath = flags[++i];
      }
      if (!jsonPath) throw new Error('lote requiere --json');
      return remoteSaveLote(JSON.parse(fs.readFileSync(jsonPath, 'utf-8')));
    }
    if (subcommand === 'draft-arch') {
      throw new Error('Use draftArquitectura.ts para borrador arquitectónico en modo remoto');
    }
    throw new Error(`Comando studio remoto no soportado: ${subcommand}`);
  }

  const script = path.join(getCasaMamaRoot(), 'scripts', 'studio_cli.py');
  const { stdout } = await runCasaMamaPython([script, subcommand, ...flags]);
  const line = stdout.trim().split('\n').pop() ?? '{}';
  return JSON.parse(line) as unknown;
}