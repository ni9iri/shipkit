import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { copyTemplate, run } from '../../astro-worker/tests/template.ts';

const bin = new URL('../bin/apply.ts', import.meta.url).pathname;

// What CI's ci.yml sets in an applied Project: Turnstile's test site key.
const CI_ENV = { TURNSTILE_SITE_KEY: '1x00000000000000000000AA' };

/** The Worker config a build wrote for wrangler to deploy. */
const builtWorker = (dir: string) => JSON.parse(readFileSync(join(dir, 'dist-worker/wrangler.json'), 'utf8'));

describe('a Project with the inquiry form', () => {
  const dir = copyTemplate('project', { projectFilesOnly: true });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('installs, and passes its whole verify: check, lint, build, tests, browser tests and dry-runs', {
    timeout: 900_000,
  }, () => {
    run(process.cwd(), process.execPath, [bin, dir]);
    run(dir, 'npm', ['run', 'verify'], CI_ENV);
  });

  it('builds the production Worker only with CLOUDFLARE_ENV=production', { timeout: 240_000 }, () => {
    expect(builtWorker(dir)).toMatchObject({ name: 'example-studio-preview', workers_dev: true });
    run(dir, 'npx', ['astro', 'build'], { ...CI_ENV, CLOUDFLARE_ENV: 'production' });
    expect(builtWorker(dir)).toMatchObject({
      name: 'example-studio',
      workers_dev: false,
      routes: [
        { pattern: 'example.com', custom_domain: true },
        { pattern: 'www.example.com', custom_domain: true },
      ],
      assets: { directory: '../dist', run_worker_first: ['/api/*'] },
    });
    expect(builtWorker(dir).kv_namespaces ?? []).toEqual([]);
  });

  it('fails the build without TURNSTILE_SITE_KEY', { timeout: 240_000 }, () => {
    expect(() => run(dir, 'npx', ['astro', 'build'], { TURNSTILE_SITE_KEY: '' })).toThrow(/TURNSTILE_SITE_KEY/);
  });
});
