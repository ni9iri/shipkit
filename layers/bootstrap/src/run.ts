import { spawnSync } from 'node:child_process';
import { CheckError } from './errors.ts';

/** Runs a program to completion and returns its stdout; a failure to start or a non-zero exit is a CheckError. */
export function run(program: string, args: readonly string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): string {
  const result = spawnSync(program, args, { cwd: options.cwd, env: options.env ?? process.env, encoding: 'utf8' });
  const shown = [program === process.execPath ? 'node' : program, ...args].join(' ');
  if (result.error !== undefined) {
    const reason = (result.error as NodeJS.ErrnoException).code === 'ENOENT' ? `${program} is not on PATH` : result.error.message;
    throw new CheckError(`${shown} failed: ${reason}.`);
  }
  if (result.status !== 0) {
    throw new CheckError(`${shown} failed with exit code ${result.status}.\n${(result.stderr || result.stdout).trim()}`);
  }
  return result.stdout;
}
