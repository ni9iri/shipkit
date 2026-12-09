import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const template = fileURLToPath(new URL('../..', import.meta.url));
const SKIP = new Set(['node_modules', 'dist', '.astro', '.wrangler', 'test-results', 'playwright-report']);

function files(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(root, path) : [relative(root, path)];
  });
}

/** The files, relative to each root, whose content differs between two copies of the site. */
export function changedFiles(a: string, b: string): string[] {
  const all = new Set([...files(a), ...files(b)]);
  return [...all]
    .filter((file) => {
      try {
        return !readFileSync(join(a, file)).equals(readFileSync(join(b, file)));
      } catch {
        return true;
      }
    })
    .sort();
}

/** A copy of the Template's source in a temporary directory, sharing its node_modules. */
export function copyTemplate(name: string): string {
  const project = mkdtempSync(join(tmpdir(), `astro-site-${name}-`));
  cpSync(template, project, { recursive: true, filter: (src) => !SKIP.has(src.split('/').at(-1) ?? '') });
  symlinkSync(join(template, 'node_modules'), join(project, 'node_modules'), 'dir');
  return project;
}

/** Runs a command offline: no Cloudflare credentials, and no state from the Vitest run that calls it. */
export function run(cwd: string, command: string, args: string[], extraEnv: Record<string, string> = {}): string {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'BUILD_SHA'),
  );
  let output: string;
  try {
    output = execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      env: { ...env, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: '', WRANGLER_SEND_METRICS: 'false', ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const { stdout, stderr } = error as { stdout: string; stderr: string };
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}\n${stdout}\n${stderr}`);
  }
  console.log(`$ ${command} ${args.join(' ')}\n${output}`);
  return output;
}
