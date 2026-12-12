import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CheckError, UsageError } from './errors.ts';
import { run } from './run.ts';

/** The ShipKit checkout this Layer lives in. */
export const SHIPKIT_DIR = fileURLToPath(new URL('../../..', import.meta.url));

export const DESIGN_KIT_BIN = join(SHIPKIT_DIR, 'layers/design-kit/bin/design-kit.ts');
export const BRAND_EXAMPLE = join(SHIPKIT_DIR, 'layers/design-kit/brand.example.json');

/** SHIPKIT_COMMIT when set, else the checkout's HEAD; the design kit records it in the UI ADR. */
export function shipkitCommit(): string {
  const fromEnv = process.env.SHIPKIT_COMMIT;
  if (fromEnv) {
    if (!/^[0-9a-f]{7,40}$/.test(fromEnv)) throw new UsageError(`SHIPKIT_COMMIT "${fromEnv}" is not a git commit hash.`);
    return fromEnv;
  }
  return run('git', ['rev-parse', 'HEAD'], { cwd: SHIPKIT_DIR }).trim();
}

/** The files git tracks under root, relative to root, that exist in the working tree. */
export function trackedFiles(root: string): string[] {
  const output = run('git', ['ls-files', '-z', '--', '.'], { cwd: join(SHIPKIT_DIR, root) });
  const files = output.split('\0').filter((path) => path !== '' && existsSync(join(SHIPKIT_DIR, root, path)));
  if (files.length === 0) throw new CheckError(`git lists no files under ${join(SHIPKIT_DIR, root)}.`);
  return files;
}
