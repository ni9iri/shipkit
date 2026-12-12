import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listFiles, read, SHIPKIT, shipkitHead, tempDir } from './support/dirs.ts';
import { runCli } from './support/run-cli.ts';

const target = () => join(tempDir(), 'project');

function stamp(template: string, extra: string[] = [], look = 'client') {
  const dir = target();
  const result = runCli(['init', '--template', template, '--name', 'Cà Phê Sữa', '--look', look, '--dir', dir, ...extra]);
  expect(result.stderr).toBe('');
  expect(result.code).toBe(0);
  return { dir, result };
}

describe('usage', () => {
  it.each([
    [['init', '--name', 'X', '--look', 'client', '--dir', 'x'], /Missing --template. Allowed values: astro-site, nextjs-app/],
    [['init', '--template', 'svelte', '--name', 'X', '--look', 'client', '--dir', 'x'], /Unknown --template "svelte"/],
    [['init', '--template', 'astro-site', '--look', 'client', '--dir', 'x'], /Missing --name/],
    [['init', '--template', 'astro-site', '--name', 'X', '--dir', 'x'], /Missing --look. Allowed values: client, own-brand, internal/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client'], /Missing --dir/],
    [['init', '--template', 'astro-site', '--name', '***', '--look', 'client', '--dir', 'x'], /--slug/],
    [['init', '--template', 'astro-site', '--name', 'X', '--slug', 'Bad Slug', '--look', 'client', '--dir', 'x'], /--slug "Bad Slug"/],
    [['init', '--template', 'astro-site', '--name', 'X', '--domain', 'www.x.com', '--look', 'client', '--dir', 'x'], /--domain/],
    [['init', '--template', 'nextjs-app', '--name', 'X', '--domain', 'x.com', '--look', 'client', '--dir', 'x'], /--domain applies only to astro-site/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', 'x', '--github', 'nope'], /--github "nope" is not owner\/repo/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', 'x', '--forms'], /--forms is not available yet, see #48/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', 'x', '--admin', 'small'], /--admin small is not available yet, see #49/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', 'x', '--admin', 'large'], /Unknown --admin "large"/],
    [['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', 'x', '--bogus'], /Unknown option '--bogus'/],
  ])('%j exits 2', (args, message) => {
    const cwd = tempDir();
    const result = runCli(args, { cwd });
    expect(result.stderr).toMatch(message);
    expect(result.code).toBe(2);
    expect(readdirSync(cwd)).toEqual([]);
  });

  it('refuses a non-empty --dir and leaves it untouched', () => {
    const dir = target();
    mkdirSync(dir);
    writeFileSync(join(dir, 'keep.txt'), 'mine');
    const result = runCli(['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', dir]);
    expect(result.stderr).toMatch(/is not empty/);
    expect(result.code).toBe(2);
    expect(listFiles(dir)).toEqual(['keep.txt']);
  });

  it('prints help', () => {
    const result = runCli(['init', '--help']);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/--template <t>/);
    expect(runCli(['--help']).stdout).toMatch(/init/);
    expect(runCli([]).code).toBe(2);
  });
});

describe('astro-site', () => {
  it('stamps the Template without its template-only proofs', () => {
    const { dir } = stamp('astro-site');
    const files = listFiles(dir);
    for (const stripped of [
      'tests/second-project.test.ts',
      'tests/rebrand.test.ts',
      'tests/second-locale.test.ts',
      'tests/fixtures/ar.dictionary.ts',
      'docs/screenshots/after-home.png',
    ]) {
      expect(files).not.toContain(stripped);
    }
    for (const kept of ['tests/brand.test.ts', 'tests/support/project-copy.ts', 'e2e/smoke.spec.ts', 'public/share.png']) {
      expect(files).toContain(kept);
    }
    expect(files.filter((file) => /^(node_modules|dist|\.astro)\//.test(file))).toEqual([]);
    const agents = read(dir, 'AGENTS.md');
    expect(agents).not.toMatch(/second-project|second-locale|rebrand\.test|fixtures/);
    expect(agents).toMatch(/`e2e\/header-menu.spec.ts` drives the mobile menu/);
  });

  it('seeds the Brand contract, the parameter file and the package name', () => {
    const { dir } = stamp('astro-site', ['--domain', 'caphesua.vn']);
    expect(JSON.parse(read(dir, 'brand.json')).name).toBe('Cà Phê Sữa');
    expect(read(dir, 'brand.json')).toBe(
      read(SHIPKIT, 'layers/design-kit/brand.example.json').replace('"Example Studio"', '"Cà Phê Sữa"'),
    );
    const config = read(dir, 'src/site.config.ts');
    expect(config).toMatch(/worker: 'ca-phe-sua'/);
    expect(config).toMatch(/domain: 'caphesua.vn'/);
    const wrangler = read(dir, 'wrangler.jsonc');
    expect(wrangler).toMatch(/"name": "ca-phe-sua-preview"/);
    expect(wrangler).toMatch(/"pattern": "www.caphesua.vn"/);
    expect(JSON.parse(read(dir, 'package.json')).name).toBe('ca-phe-sua');
    const lock = JSON.parse(read(dir, 'package-lock.json'));
    expect([lock.name, lock.packages[''].name]).toEqual(['ca-phe-sua', 'ca-phe-sua']);
    expect(read(dir, 'README.md')).toMatch(/^# Cà Phê Sữa\n/);
  });

  it('keeps the Template domain when --domain is not given, and takes --slug', () => {
    const { dir } = stamp('astro-site', ['--slug', 'cafe']);
    expect(read(dir, 'src/site.config.ts')).toMatch(/domain: 'example.com'/);
    expect(read(dir, 'src/site.config.ts')).toMatch(/worker: 'cafe'/);
  });

  it('runs design-kit apply: a fresh UI ADR, the tokens and the AGENTS.md UI section', () => {
    const { dir, result } = stamp('astro-site', [], 'own-brand');
    expect(result.stdout).toMatch(/docs\/adr\/0002-ui-stack.md/);
    const adr = read(dir, 'docs/adr/0002-ui-stack.md');
    expect(adr).toMatch(/- Look: own-brand/);
    expect(adr).toMatch(/- Name: Cà Phê Sữa/);
    expect(adr).toContain(`ShipKit commit \`${shipkitHead()}\``);
    expect(listFiles(join(dir, 'docs/adr'))).toEqual(['0001-hosting-and-ownership.md', '0002-ui-stack.md']);
    expect(read(dir, 'src/styles/brand.css')).toMatch(/@theme static/);
    expect(read(dir, 'AGENTS.md')).toMatch(/<!-- BEGIN:shipkit-ui -->[\s\S]*UI ADR 0002[\s\S]*<!-- END:shipkit-ui -->/);
  });

  it('records SHIPKIT_COMMIT when set', () => {
    const dir = target();
    const commit = 'a'.repeat(40);
    const result = runCli(['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', dir], {
      env: { SHIPKIT_COMMIT: commit },
    });
    expect(result.code).toBe(0);
    expect(read(dir, 'docs/adr/0002-ui-stack.md')).toContain(`ShipKit commit \`${commit}\``);
  });

  it('stamps into an existing empty directory', () => {
    const dir = target();
    mkdirSync(dir);
    const result = runCli(['init', '--template', 'astro-site', '--name', 'X', '--look', 'client', '--dir', dir]);
    expect(result.code).toBe(0);
    expect(existsSync(join(dir, 'brand.json'))).toBe(true);
  });
});

describe('nextjs-app', () => {
  it('stamps the app files from the ShipKit root and nothing of ShipKit itself', () => {
    const { dir } = stamp('nextjs-app');
    const top = [...new Set(listFiles(dir).map((file) => file.split('/')[0]))].sort();
    expect(top).toEqual([
      '.env.example',
      '.github',
      '.gitignore',
      'AGENTS.md',
      'README.md',
      'docs',
      'e2e',
      'eslint',
      'eslint.config.mjs',
      'next.config.ts',
      'package-lock.json',
      'package.json',
      'prisma',
      'prisma7.config.ts',
      'public',
      'src',
      'tsconfig.json',
    ]);
    const files = listFiles(dir);
    expect(files.filter((file) => file.startsWith('.github/'))).toEqual(['.github/workflows/nextjs-app-ci.yml']);
    expect(files.filter((file) => file.startsWith('docs/'))).toEqual([
      'docs/adr/0001-ui-stack.md',
      'docs/agents/domain.md',
      'docs/agents/issue-tracker.md',
      'docs/agents/triage-labels.md',
    ]);
    const tracked = execFileSync('git', ['ls-files', 'src', 'prisma', 'e2e', 'eslint', 'public'], {
      cwd: SHIPKIT,
      encoding: 'utf8',
    })
      .trim()
      .split('\n');
    expect(files).toEqual(expect.arrayContaining(tracked));
  });

  it('seeds the app config and drops what describes ShipKit', () => {
    const { dir } = stamp('nextjs-app');
    const config = read(dir, 'src/config.ts');
    expect(config).toContain('appName: "Cà Phê Sữa",');
    expect(config).toContain('"Cà Phê Sữa <onboarding@resend.dev>"');
    expect(config).not.toMatch(/ShipKit/);
    expect(JSON.parse(read(dir, 'package.json')).name).toBe('ca-phe-sua');
    expect(JSON.parse(read(dir, 'package-lock.json')).packages[''].name).toBe('ca-phe-sua');
    expect(read(dir, 'README.md')).toMatch(/^# Cà Phê Sữa\n/);
    const agents = read(dir, 'AGENTS.md');
    expect(agents).not.toMatch(/ni9iri\/shipkit/);
    expect(agents).toMatch(/Issues live in this Project's GitHub repository/);
    expect(existsSync(join(dir, 'brand.json'))).toBe(false);
  });

  it('runs design-kit apply for an Astryx app', () => {
    const { dir } = stamp('nextjs-app');
    const adr = read(dir, 'docs/adr/0001-ui-stack.md');
    expect(adr).toMatch(/- Template: nextjs-app/);
    expect(adr).toMatch(/- Surface: app/);
    expect(adr).toContain(`ShipKit commit \`${shipkitHead()}\``);
    expect(read(dir, 'AGENTS.md')).toMatch(/<!-- BEGIN:shipkit-ui -->[\s\S]*Astryx[\s\S]*<!-- END:shipkit-ui -->/);
  });
});
