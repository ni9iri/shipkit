import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GIT_ENV, tempDir } from './support/dirs.ts';
import { runCli } from './support/run-cli.ts';

// Each case installs a stamped Project and runs its own checks: minutes, and the network for npm ci.
// Skipped unless BOOTSTRAP_E2E=1 (npm run test:e2e sets it; CI runs it).
const E2E = process.env.BOOTSTRAP_E2E === '1';
const TIMEOUT = 20 * 60_000;

// Run outside Vitest's environment, so the Project's own Vitest and Next.js see a clean process.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'NODE_ENV'));

function sh(cwd: string, command: string, env: Record<string, string> = {}): void {
  try {
    execFileSync('sh', ['-c', command], { cwd, env: { ...ENV, ...GIT_ENV, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const { stdout, stderr } = error as { stdout: Buffer; stderr: Buffer };
    throw new Error(`${command} failed in ${cwd}\n${stdout}\n${stderr}`);
  }
}

function stamp(template: string, extra: string[] = []): string {
  const dir = join(tempDir(`bootstrap-e2e-${template}-`), 'project');
  const result = runCli(['init', '--template', template, '--name', 'Acme Studio', '--look', 'client', '--dir', dir, '--git-init', ...extra], {
    env: GIT_ENV,
  });
  expect(result.stderr).toBe('');
  expect(result.code).toBe(0);
  return dir;
}

describe.runIf(E2E)('a stamped Project passes its own checks', () => {
  it(
    'astro-site: npm ci && npm run verify',
    () => {
      const dir = stamp('astro-site');
      sh(dir, 'npm ci && npx playwright install chromium && npm run verify', { WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: '' });
    },
    TIMEOUT,
  );

  it(
    'astro-site --forms: the inquiry form is in, and npm ci && npm run verify',
    () => {
      const dir = stamp('astro-site', ['--forms']);
      expect(existsSync(join(dir, 'src/pages/api/inquiry.astro'))).toBe(true);
      expect(readdirSync(join(dir, 'docs/adr')).sort()).toEqual([
        '0001-hosting-and-ownership.md',
        '0002-inquiry-form-worker.md',
        '0003-ui-stack.md',
      ]);
      sh(dir, 'npm ci && npx playwright install chromium && npm run verify', {
        WRANGLER_SEND_METRICS: 'false',
        CLOUDFLARE_API_TOKEN: '',
        CLOUDFLARE_ACCOUNT_ID: '',
        // Turnstile's always-pass test site key; the build requires one.
        TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      });
    },
    TIMEOUT,
  );

  it(
    'astro-site --forms --admin small: both add-ons, and npm ci && npm run verify',
    () => {
      const dir = stamp('astro-site', ['--forms', '--admin', 'small']);
      expect(existsSync(join(dir, 'src/admin.config.ts'))).toBe(true);
      expect(existsSync(join(dir, 'src/pages/api/inquiry.astro'))).toBe(true);
      expect(readdirSync(join(dir, 'docs/adr')).sort()).toEqual([
        '0001-hosting-and-ownership.md',
        '0002-inquiry-form-worker.md',
        '0003-small-admin.md',
        '0004-ui-stack.md',
      ]);
      expect(readFileSync(join(dir, 'docs/adr/0004-ui-stack.md'), 'utf8')).toMatch(/^- Admin: small$/m);
      sh(dir, 'npm ci && npx playwright install chromium && npm run verify', {
        WRANGLER_SEND_METRICS: 'false',
        CLOUDFLARE_API_TOKEN: '',
        CLOUDFLARE_ACCOUNT_ID: '',
        TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      });
    },
    TIMEOUT,
  );

  it(
    'nextjs-app: npm ci && npm run lint && npm test && npm run build',
    () => {
      const dir = stamp('nextjs-app');
      // The placeholders the ShipKit root's CI builds with; the build connects to no service.
      sh(dir, 'npm ci && npx prisma generate --config prisma7.config.ts && npm run lint && npm test && npm run build', {
        NEXT_TELEMETRY_DISABLED: '1',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
        DATABASE_URL: 'postgresql://ci:ci@localhost:5432/project',
        AUTH_SECRET: 'e2e-placeholder-auth-secret-not-for-production',
        STRIPE_PRICE_STARTER: 'price_e2e_starter',
        STRIPE_PRICE_ALLIN: 'price_e2e_allin',
      });
    },
    TIMEOUT,
  );
});
