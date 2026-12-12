import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { applyForms } from '../../astro-forms/src/apply.ts';
import { changedFiles, copyTemplate, template } from '../../astro-worker/tests/template.ts';
import { workerEdits } from '../../astro-worker/src/worker.ts';
import { ADAPTER, ApplyError, addedFiles, adrPath, applyAdmin, edits, inquiryFiles } from '../src/apply.ts';

const projects: string[] = [];
afterAll(() => {
  for (const project of projects) rmSync(project, { recursive: true, force: true });
});
function project(name: string) {
  const dir = copyTemplate(name);
  projects.push(dir);
  return dir;
}

const read = (dir: string, path: string) => readFileSync(join(dir, path), 'utf8');
/** wrangler.jsonc as JSON: its only comments are whole lines. */
const wrangler = (dir: string) => JSON.parse(read(dir, 'wrangler.jsonc').replace(/^\/\/.*$/gm, ''));

describe('applyAdmin', () => {
  it('adds its files and an ADR, and edits only the files it lists', () => {
    const dir = project('apply');
    const { adr } = applyAdmin(dir);
    expect(adr).toBe(adrPath('0003'));
    const edited = [
      ...new Set(
        [...workerEdits(), ...edits('0003')]
          .map((edit) => edit.path)
          .concat('package.json', 'scripts/wrangler-config.ts', 'wrangler.jsonc'),
      ),
    ];
    console.log(`Edited: ${edited.sort().join(', ')}\nAdded: ${[...addedFiles(), adr].join(', ')}`);
    expect(changedFiles(template, dir)).toEqual([...edited, ...addedFiles(), adr].sort());
  });

  it('adds the adapter, the local migration script, and both Workers’ D1 binding and Access settings', () => {
    const dir = project('config');
    applyAdmin(dir);
    const json = JSON.parse(read(dir, 'package.json'));
    expect(json.dependencies[ADAPTER.name]).toBe(ADAPTER.version);
    expect(Object.keys(json.dependencies)).toEqual(Object.keys(json.dependencies).sort());
    expect(json.scripts['db:migrate:local']).toBe('wrangler d1 migrations apply DB --local');
    expect(json.scripts['deploy:dry-run']).toContain('CLOUDFLARE_ENV=production astro build');

    const config = wrangler(dir);
    expect(config.assets.run_worker_first).toEqual(['/admin', '/admin/*']);
    const vars = { CF_ACCESS_TEAM_DOMAIN: 'https://example.cloudflareaccess.com', CF_ACCESS_AUD: '' };
    const database = (name: string) => [
      { binding: 'DB', database_name: name, database_id: '00000000-0000-0000-0000-000000000000', migrations_dir: 'migrations' },
    ];
    expect(config).toMatchObject({ vars, d1_databases: database('example-studio-preview-admin') });
    expect(config.env.production).toMatchObject({ vars, d1_databases: database('example-studio-admin') });
    expect(read(dir, '.github/workflows/deploy.yml')).toContain('npx wrangler d1 migrations apply DB --remote --env production');
    expect(read(dir, '.github/workflows/preview.yml')).toContain('npx wrangler d1 migrations apply DB --remote --env=""');
  });

  it('numbers its ADR after the Project’s highest one', () => {
    const dir = project('adr');
    writeFileSync(join(dir, 'docs/adr/0007-something-else.md'), '# 7. Something else\n');
    const { adr } = applyAdmin(dir);
    expect(adr).toBe('docs/adr/0008-small-admin.md');
    expect(read(dir, adr)).toMatch(/^# 8\. Small admin behind Cloudflare Access, with D1/);
    expect(read(dir, 'AGENTS.md')).toContain(adr);
    expect(read(dir, 'docs/deploy.md')).toContain('0008-small-admin.md');
  });

  it('refuses a Project that already has the admin', () => {
    const dir = project('twice');
    applyAdmin(dir);
    expect(() => applyAdmin(dir)).toThrow(ApplyError);
  });

  it('changes nothing and names every drifted edit when the Template no longer matches', () => {
    const dir = project('drift');
    const before = project('drift-before');
    for (const target of [dir, before]) {
      writeFileSync(join(target, 'scripts/wrangler-config.ts'), read(target, 'scripts/wrangler-config.ts').replace('    preview_urls: true,\n', ''));
    }
    expect(() => applyAdmin(dir)).toThrow(/scripts\/wrangler-config\.ts holds "    preview_urls: true,\\n" 0 times/);
    expect(changedFiles(before, dir)).toEqual([]);
  });

  it('changes nothing when the Project already has a file it would add, such as its own middleware', () => {
    const dir = project('clash');
    const before = project('clash-before');
    for (const target of [dir, before]) writeFileSync(join(target, 'src/middleware.ts'), 'export const onRequest = undefined;\n');
    expect(() => applyAdmin(dir)).toThrow(/src\/middleware\.ts already exists/);
    expect(changedFiles(before, dir)).toEqual([]);
  });
});

describe('the admin with the inquiry form', () => {
  it('after the form: stores inquiries in D1 and lists them, on one Worker', () => {
    const dir = project('forms-admin');
    applyForms(dir);
    applyAdmin(dir);
    for (const file of [...inquiryFiles(), 'migrations/0001_notes.sql', 'migrations/0002_inquiries.sql']) {
      expect(read(dir, file), file).not.toBe('');
    }
    expect(read(dir, 'migrations/0002_inquiries.sql')).toContain('CREATE TABLE inquiries');
    const route = read(dir, 'src/pages/api/inquiry.astro');
    expect(route).toContain("import { env } from 'cloudflare:workers';");
    expect(route).toContain('store: inquiryStore(env),');
    expect(read(dir, 'src/lib/admin/nav.ts')).toContain("{ href: '/admin/inquiries/', label: 'Inquiries' }");
    expect(wrangler(dir).assets.run_worker_first).toEqual(['/admin', '/admin/*', '/api/*']);
    expect(JSON.parse(read(dir, 'package.json')).dependencies[ADAPTER.name]).toBe(ADAPTER.version);
  });

  it('before the form: ends with the same Project, but for the ADR numbers and the order of the docs’ sections', () => {
    const formsFirst = project('order-forms-admin');
    applyForms(formsFirst);
    applyAdmin(formsFirst);
    const adminFirst = project('order-admin-forms');
    applyAdmin(adminFirst);
    applyForms(adminFirst);
    expect(changedFiles(formsFirst, adminFirst)).toEqual([
      'AGENTS.md',
      'astro.config.ts',
      'docs/adr/0003-inquiry-form-worker.md',
      'docs/adr/0003-small-admin.md',
      'docs/adr/0004-inquiry-form-worker.md',
      'docs/adr/0004-small-admin.md',
      'docs/deploy.md',
    ]);
    const sorted = (dir: string, path: string) => read(dir, path).split('\n').sort();
    expect(sorted(adminFirst, 'astro.config.ts')).toEqual(sorted(formsFirst, 'astro.config.ts'));
  });

  it('changes nothing when the form’s route no longer matches the connection’s edits', () => {
    const dir = project('forms-drift');
    applyForms(dir);
    const route = join(dir, 'src/pages/api/inquiry.astro');
    writeFileSync(route, read(dir, 'src/pages/api/inquiry.astro').replace('  locale: locale.code,\n});\n', '  locale: locale.code });\n'));
    const before = project('forms-drift-before');
    applyForms(before);
    writeFileSync(join(before, 'src/pages/api/inquiry.astro'), read(dir, 'src/pages/api/inquiry.astro'));

    expect(() => applyAdmin(dir)).toThrow(/src\/pages\/api\/inquiry\.astro holds/);
    expect(changedFiles(before, dir)).toEqual([]);
  });
});
