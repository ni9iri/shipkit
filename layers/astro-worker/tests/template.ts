import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const template = fileURLToPath(new URL('../../../templates/astro-site/', import.meta.url));

/**
 * Template-only proofs, which `bootstrap init` leaves out of a Project: they prove the Template
 * works for a second Project, locale and brand, and their fixtures hold none of the add-ons' copy.
 */
export const TEMPLATE_ONLY = [
  'tests/second-project.test.ts',
  'tests/second-locale.test.ts',
  'tests/rebrand.test.ts',
  'tests/fixtures/',
];

/** A copy of the Template's tracked files in a temporary directory, as a new Project starts. */
export function copyTemplate(name: string, { projectFilesOnly = false } = {}): string {
  const project = mkdtempSync(join(tmpdir(), `astro-addon-${name}-`));
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: template, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .filter((path) => !projectFilesOnly || !TEMPLATE_ONLY.some((skip) => path === skip || path.startsWith(skip)));
  for (const path of tracked) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    cpSync(join(template, path), join(project, path));
  }
  return project;
}

const SKIP = new Set(['node_modules', 'dist', 'dist-worker', '.astro', '.wrangler', 'test-results', 'playwright-report']);

function files(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(root, path) : [relative(root, path)];
  });
}

/** The files, relative to each root, whose content differs between two directories. */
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

/** Runs a command offline from Cloudflare, printing its output; throws with it on failure. */
export function run(cwd: string, command: string, args: string[], env: Record<string, string> = {}): string {
  try {
    const output = execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST'))),
        CLOUDFLARE_API_TOKEN: '',
        CLOUDFLARE_ACCOUNT_ID: '',
        WRANGLER_SEND_METRICS: 'false',
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    });
    console.log(`$ ${command} ${args.join(' ')}\n${output.slice(-4000)}`);
    return output;
  } catch (error) {
    const { stdout, stderr } = error as { stdout: string; stderr: string };
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}\n${stdout?.slice(-20_000)}\n${stderr?.slice(-20_000)}`);
  }
}
