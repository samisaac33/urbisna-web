import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import { CASA_MAMA_ROOT } from '@/lib/casa-mama/paths';

const execFileAsync = promisify(execFile);

export async function runCasaMamaPython(
  args: string[],
  timeoutMs = 180_000,
): Promise<{ stdout: string; stderr: string }> {
  const venvPy = path.join(CASA_MAMA_ROOT, '.venv', 'bin', 'python');
  const py = process.env.CASA_MAMA_PYTHON ?? venvPy;
  const { stdout, stderr } = await execFileAsync(py, args, {
    cwd: CASA_MAMA_ROOT,
    timeout: timeoutMs,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, PYTHONPATH: path.join(CASA_MAMA_ROOT, 'src') },
  });
  return { stdout, stderr };
}

export async function runStudioCli(
  subcommand: string,
  flags: string[] = [],
): Promise<unknown> {
  const script = path.join(CASA_MAMA_ROOT, 'scripts', 'studio_cli.py');
  const { stdout } = await runCasaMamaPython([script, subcommand, ...flags]);
  const line = stdout.trim().split('\n').pop() ?? '{}';
  return JSON.parse(line) as unknown;
}