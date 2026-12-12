import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { copyTemplate, run } from '../../astro-worker/tests/template.ts';

const bin = new URL('../bin/apply.ts', import.meta.url).pathname;
const formsBin = new URL('../../astro-forms/bin/apply.ts', import.meta.url).pathname;

// What CI's ci.yml sets in a Project with the inquiry form: Turnstile's test site key.
const FORMS_CI_ENV = { TURNSTILE_SITE_KEY: '1x00000000000000000000AA' };

/** The Worker config a build wrote for wrangler to deploy. */
const builtWorker = (dir: string) => JSON.parse(readFileSync(join(dir, 'dist-worker/wrangler.json'), 'utf8'));

describe('a Project with the small admin', () => {
  const dir = copyTemplate('admin-project', { projectFilesOnly: true });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('installs, and passes its whole verify: check, lint, build, tests, browser tests and dry-runs', {
    timeout: 900_000,
  }, () => {
    run(process.cwd(), process.execPath, [bin, dir]);
    run(dir, 'npm', ['run', 'verify']);
  });

  it('builds the production Worker, with its own database, only with CLOUDFLARE_ENV=production', {
    timeout: 240_000,
  }, () => {
    expect(builtWorker(dir)).toMatchObject({
      name: 'example-studio-preview',
      d1_databases: [{ binding: 'DB', database_name: 'example-studio-preview-admin' }],
    });
    run(dir, 'npx', ['astro', 'build'], { CLOUDFLARE_ENV: 'production' });
    expect(builtWorker(dir)).toMatchObject({
      name: 'example-studio',
      workers_dev: false,
      assets: { directory: '../dist', run_worker_first: ['/admin', '/admin/*'] },
      vars: { CF_ACCESS_TEAM_DOMAIN: 'https://example.cloudflareaccess.com', CF_ACCESS_AUD: '' },
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'example-studio-admin',
          database_id: '00000000-0000-0000-0000-000000000000',
          migrations_dir: '../migrations',
        },
      ],
    });
    expect(builtWorker(dir).kv_namespaces ?? []).toEqual([]);
  });

  it('keeps the dev sign-in out of a build even with NODE_ENV=development, which sets import.meta.env.DEV', {
    timeout: 240_000,
  }, () => {
    run(dir, 'npx', ['astro', 'build'], { NODE_ENV: 'development' });
    const worker = join(dir, 'dist-worker');
    const files = readdirSync(worker, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.mjs'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(readFileSync(join(worker, file), 'utf8'), file).not.toContain('dev-bypass@localhost');
  });

  it('applies its migrations to the local database', { timeout: 120_000 }, () => {
    expect(run(dir, 'npm', ['run', 'db:migrate:local'])).toMatch(/0001_notes\.sql/);
  });
});

describe('a Project with the inquiry form, then the small admin', () => {
  const dir = copyTemplate('forms-admin-project', { projectFilesOnly: true });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('installs, and passes its whole verify, inquiries in D1 included', { timeout: 900_000 }, () => {
    run(process.cwd(), process.execPath, [formsBin, dir]);
    run(process.cwd(), process.execPath, [bin, dir]);
    run(dir, 'npm', ['run', 'verify'], FORMS_CI_ENV);
    expect(builtWorker(dir).assets.run_worker_first).toEqual(['/admin', '/admin/*', '/api/*']);
  });
});
