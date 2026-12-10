import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const template = fileURLToPath(new URL('..', import.meta.url));
const fixture = join(template, 'tests/fixtures/second-project.site.config.ts');
const SKIP = new Set(['node_modules', 'dist', '.astro', '.wrangler']);

function files(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(root, path) : [relative(root, path)];
  });
}

function changedFiles(a: string, b: string): string[] {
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

function run(cwd: string, command: string, args: string[]): string {
  const output = execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: '', WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  console.log(`$ ${command} ${args.join(' ')}\n${output}`);
  return output;
}

describe('a second Project, configured only through src/site.config.ts', () => {
  const project = mkdtempSync(join(tmpdir(), 'astro-site-second-project-'));
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  cpSync(template, project, { recursive: true, filter: (src) => !SKIP.has(src.split('/').at(-1) ?? '') });
  symlinkSync(join(template, 'node_modules'), join(project, 'node_modules'), 'dir');
  cpSync(fixture, join(project, 'src/site.config.ts'));

  it('differs from the Template in the parameter file only', () => {
    const changed = changedFiles(template, project);
    console.log(`Files edited to make the second Project: ${changed.join(', ')}`);
    expect(changed).toEqual(['src/site.config.ts']);
  });

  it('builds, typechecks and passes both wrangler dry-runs for the new brand, domain and Worker', {
    timeout: 180_000,
  }, () => {
    run(project, 'npm', ['run', 'build']);
    run(project, 'npm', ['run', 'check']);
    run(project, 'npm', ['run', 'deploy:dry-run']);

    const wrangler = readFileSync(join(project, 'wrangler.jsonc'), 'utf8');
    const html = readFileSync(join(project, 'dist/index.html'), 'utf8');
    expect(wrangler).toContain('"name": "northwind-atelier-preview"');
    expect(wrangler).toContain('"name": "northwind-atelier"');
    expect(wrangler).toContain('"pattern": "northwind-atelier.test"');
    expect(wrangler).toContain('"pattern": "www.northwind-atelier.test"');
    expect(html).toContain('<title>Northwind Atelier</title>');
    expect(html).toContain('https://northwind-atelier.test/');
    expect(html).toContain('0123456789abcdef0123456789abcdef');
    for (const original of ['example-studio', 'example.com', 'Example Studio']) {
      expect(wrangler).not.toContain(original);
      expect(html).not.toContain(original);
    }

    const generatedFiles = changedFiles(template, project);
    console.log(`Files that differ after the build: ${generatedFiles.join(', ')}`);
    expect(generatedFiles).toEqual(['src/site.config.ts', 'wrangler.jsonc']);
  });
});
