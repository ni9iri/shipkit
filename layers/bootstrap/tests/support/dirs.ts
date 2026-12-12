import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onTestFinished } from 'vitest';

export const SHIPKIT = fileURLToPath(new URL('../../../..', import.meta.url));

export const shipkitHead = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SHIPKIT, encoding: 'utf8' }).trim();

/** A fresh temporary directory, removed when the test finishes. */
export function tempDir(prefix = 'bootstrap-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Every file under dir, relative and sorted, skipping .git. */
export function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => !path.split('/').includes('.git') && statSync(join(dir, path)).isFile())
    .sort();
}

export const read = (dir: string, path: string) => readFileSync(join(dir, path), 'utf8');

/** Git identity for commits made by the CLI under test, independent of the machine's config. */
export const GIT_ENV = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

export type FakeGh = { env: Record<string, string>; calls: () => string[][] };

/**
 * A stub `gh` first on PATH that records each call's arguments and exits 0,
 * or exits 1 when its arguments contain FAKE_GH_FAIL.
 */
export function fakeGh(fail?: string): FakeGh {
  const bin = tempDir('bootstrap-gh-');
  const log = join(bin, 'calls.jsonl');
  writeFileSync(
    join(bin, 'gh'),
    `#!${process.execPath}
const { appendFileSync } = require('node:fs');
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
const fail = process.env.FAKE_GH_FAIL;
if (fail && args.join(' ').includes(fail)) { console.error('gh: refused ' + fail); process.exit(1); }
`,
  );
  chmodSync(join(bin, 'gh'), 0o755);
  return {
    env: { PATH: `${bin}:${process.env.PATH}`, ...(fail ? { FAKE_GH_FAIL: fail } : {}) },
    calls: () => {
      try {
        return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
      } catch {
        return [];
      }
    },
  };
}
