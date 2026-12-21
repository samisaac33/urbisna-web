import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import { getCasaMamaRoot, getPublicCasaMamaDir } from '@/lib/casa-mama/runtime';

const execFileAsync = promisify(execFile);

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
        CASA_MAMA_PUBLIC_DIR: getPublicCasaMamaDir(),
      },
    });
    return { stdout, stderr };
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT') {
      throw new Error(
        'Motor Python no disponible en este entorno. Configure CASA_MAMA_PYTHON en un servidor con dependencias (proyectos/casa-mama/requirements.txt) o despliegue un worker aparte.',
      );
    }
    const detail = err.stderr?.trim() || err.message;
    throw new Error(`Motor casa-mama: ${detail}`);
  }
}

export async function runStudioCli(
  subcommand: string,
  flags: string[] = [],
): Promise<unknown> {
  const script = path.join(getCasaMamaRoot(), 'scripts', 'studio_cli.py');
  const { stdout } = await runCasaMamaPython([script, subcommand, ...flags]);
  const line = stdout.trim().split('\n').pop() ?? '{}';
  return JSON.parse(line) as unknown;
}