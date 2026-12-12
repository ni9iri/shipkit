import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApplyError, applyAddOn, type Change, type Edit, filesUnder, nextAdr } from '../../astro-worker/src/worker.ts';

export { ADAPTER, ApplyError } from '../../astro-worker/src/worker.ts';

const layer = fileURLToPath(new URL('..', import.meta.url));
const FILES = join(layer, 'files');
const WITH_FORMS = join(layer, 'with-forms');
const snippet = (name: string) => readFileSync(join(layer, 'snippets', name), 'utf8');

/** The add-on's new files, relative to the Project: always, and when the inquiry form is there too. */
export const addedFiles = () => filesUnder(FILES);
export const inquiryFiles = () => filesUnder(WITH_FORMS);

export const adrPath = (number: string) => `docs/adr/${number}-small-admin.md`;

export const hasAdmin = (project: string) => existsSync(join(project, 'src/admin.config.ts'));
/** The inquiry form add-on (layers/astro-forms). Checked by file, so neither Layer imports the other's state. */
export const hasForms = (project: string) => existsSync(join(project, 'src/pages/api/inquiry.astro'));

/** The next migration number after the Project's `migrations/` and those about to be added, as `0002`. */
export function nextMigration(project: string, adding: readonly string[] = []): string {
  const dir = join(project, 'migrations');
  const numbers = [...(existsSync(dir) ? readdirSync(dir) : []), ...adding.map((path) => path.split('/').pop() ?? '')]
    .map((file) => /^(\d{4})_/.exec(file)?.[1])
    .filter((number) => number !== undefined)
    .map(Number);
  return String(Math.max(0, ...numbers) + 1).padStart(4, '0');
}

const at = (path: string, from: string, to: string): Edit => ({ path, from, to });

/** The edits to the Project's own files, in the order they apply. */
export function edits(adr: string): Edit[] {
  const adrFile = adrPath(adr).slice('docs/adr/'.length);
  return [
    at(
      'astro.config.ts',
      "import { defineConfig } from 'astro/config';\n",
      "import { defineConfig } from 'astro/config';\nimport { smallAdmin } from './src/lib/admin/integration.ts';\n",
    ),
    at('astro.config.ts', '    localeNotFoundPages,\n  ],\n', '    localeNotFoundPages,\n    smallAdmin(),\n  ],\n'),
    at(
      'astro.config.ts',
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;",
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;\n        if (/^\\/admin(\\/|$)/.test(pathname)) return false;",
    ),
    at(
      'scripts/wrangler-config.ts',
      "import type { Site } from '../src/lib/site.ts';\n",
      "import admin from '../src/admin.config.ts';\nimport { adminWorkerConfig } from '../src/lib/admin/config.ts';\nimport type { Site } from '../src/lib/site.ts';\n",
    ),
    at('scripts/wrangler-config.ts', '    preview_urls: true,\n', "    preview_urls: true,\n    ...adminWorkerConfig(admin, 'preview'),\n"),
    at(
      'scripts/wrangler-config.ts',
      '        preview_urls: false,\n',
      "        preview_urls: false,\n        ...adminWorkerConfig(admin, 'production'),\n",
    ),
    at(
      '.github/workflows/deploy.yml',
      '      - name: Deploy the production Worker\n',
      [
        '      # Additive migrations run before the code that needs them. See docs/deploy.md, "Small admin".',
        '      - name: Apply D1 migrations to the production database',
        '        run: npx wrangler d1 migrations apply DB --remote --env production',
        '        env:',
        '          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}',
        '          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
        '      - name: Deploy the production Worker',
        '',
      ].join('\n'),
    ),
    at(
      '.github/workflows/preview.yml',
      '      - name: Upload a preview version\n',
      [
        '      - name: Apply D1 migrations to the preview database',
        '        run: npx wrangler d1 migrations apply DB --remote --env=""',
        '        env:',
        '          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}',
        '          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}',
        '      - name: Upload a preview version',
        '',
      ].join('\n'),
    ),
    at('docs/deploy.md', '## Checks after a deploy\n', `${snippet('deploy.md').replaceAll('{{adr}}', adrFile)}## Checks after a deploy\n`),
    at(
      'docs/deploy.md',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n- [ ] `https://<domain>/admin/` asks you to sign in through Cloudflare Access, then shows the notes.\n',
    ),
    at(
      'AGENTS.md',
      '\n## Commands\n',
      `\n${snippet('agents.md').replaceAll('{{adr}}', adrPath(adr))}\n## Commands\n`,
    ),
    at(
      'AGENTS.md',
      '| `npm run verify` |',
      '| `npm run db:migrate:local` | Applies `migrations/` to the local D1 database that `npm run dev` and `wrangler dev` use. Run it once, and after adding a migration. |\n| `npm run verify` |',
    ),
  ];
}

/**
 * Adds the small admin to an astro-site Project: Cloudflare Access in front of /admin/, D1 behind
 * it, and the notes screen. It moves the Project onto a Worker first when no other add-on has
 * (layers/astro-worker). With the inquiry form already applied, it also stores and lists
 * inquiries. Every edit runs against a check first, so a Project that drifted fails before any
 * file changes. Run `npm install` afterwards.
 */
export function applyAdmin(project: string): { adr: string } {
  if (hasAdmin(project)) throw new ApplyError(`${project} already has the small admin.`);
  const adr = nextAdr(project);
  const inquiries = hasForms(project)
    ? inquiriesChange(project, addedFiles().filter((path) => path.startsWith('migrations/')))
    : undefined;
  applyAddOn(project, {
    source: 'layers/astro-admin/src/apply.ts',
    copy: [FILES, ...(inquiries?.copy ?? [])],
    write: { [adrPath(adr)]: snippet('adr.md').replaceAll('{{number}}', String(Number(adr))), ...inquiries?.write },
    edits: [...edits(adr), ...(inquiries?.edits ?? [])],
    workerFirst: ['/admin', '/admin/*'],
    packageJson: (json) => {
      json.scripts['db:migrate:local'] = 'wrangler d1 migrations apply DB --local';
    },
  });
  return { adr: adrPath(adr) };
}

/** The edits that store the inquiry form's submissions and list them in the admin. */
export function inquiryEdits(): Edit[] {
  return [
    at(
      'src/pages/api/inquiry.astro',
      "import { INQUIRY_FROM_EMAIL, INQUIRY_TO_EMAIL, RESEND_API_KEY, TURNSTILE_SECRET_KEY } from 'astro:env/server';\n",
      "import { INQUIRY_FROM_EMAIL, INQUIRY_TO_EMAIL, RESEND_API_KEY, TURNSTILE_SECRET_KEY } from 'astro:env/server';\nimport { env } from 'cloudflare:workers';\n",
    ),
    at(
      'src/pages/api/inquiry.astro',
      "import { readFormCapped } from '../../lib/inquiry/body.ts';\n",
      "import { inquiryStore } from '../../lib/admin/inquiries.ts';\nimport { readFormCapped } from '../../lib/inquiry/body.ts';\n",
    ),
    at(
      'src/pages/api/inquiry.astro',
      '  locale: locale.code,\n});\n',
      '  locale: locale.code,\n  // Kept in D1 before the email is sent, and listed at /admin/inquiries/.\n  store: inquiryStore(env),\n});\n',
    ),
    at(
      'src/lib/admin/nav.ts',
      "[{ href: '/admin/', label: 'Notes' }];",
      "[\n  { href: '/admin/', label: 'Notes' },\n  { href: '/admin/inquiries/', label: 'Inquiries' },\n];",
    ),
  ];
}

/**
 * What connects the inquiry form to the small admin: a migration for the `inquiries` table, the
 * form's `store`, and the inquiries screen. Whichever of the two add-ons is applied second makes it
 * part of its own change, so it is checked with the rest. `adding` names migrations that change
 * adds too.
 */
export function inquiriesChange(project: string, adding: readonly string[] = []): Required<Pick<Change, 'copy' | 'write' | 'edits'>> {
  const number = nextMigration(project, adding);
  return {
    copy: [WITH_FORMS],
    write: { [`migrations/${number}_inquiries.sql`]: snippet('inquiries.sql').replaceAll('{{number}}', number) },
    edits: inquiryEdits(),
  };
}
