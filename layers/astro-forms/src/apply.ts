import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAdmin, inquiriesChange } from '../../astro-admin/src/apply.ts';
import { ApplyError, applyAddOn, type Edit, filesUnder, nextAdr } from '../../astro-worker/src/worker.ts';

export { ADAPTER, ApplyError } from '../../astro-worker/src/worker.ts';

const layer = fileURLToPath(new URL('..', import.meta.url));
const FILES = join(layer, 'files');
const snippet = (name: string) => readFileSync(join(layer, 'snippets', name), 'utf8');

/** Every file under files/, relative to it: the add-on's new files, copied into the Project as they are. */
export const addedFiles = () => filesUnder(FILES);

/** Whether a Project already has the inquiry form. */
export const hasForms = (project: string) => existsSync(join(project, 'src/pages/api/inquiry.astro'));

export const adrPath = (number: string) => `docs/adr/${number}-inquiry-form-worker.md`;

/** The edits to the Template's own files, in the order they apply. */
export function edits(adr: string): Edit[] {
  const at = (path: string, from: string, to: string): Edit => ({ path, from, to });
  return [
    at(
      'astro.config.ts',
      "import { UNLISTED_PATHS } from './src/seo.ts';",
      "import { inquiryEnvSchema } from './src/lib/inquiry/env-schema.ts';\nimport { UNLISTED_PATHS } from './src/seo.ts';",
    ),
    at('astro.config.ts', '  session: false,\n', '  session: false,\n  env: { schema: inquiryEnvSchema },\n'),
    at(
      'astro.config.ts',
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;",
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;\n        if (pathname.startsWith('/api/')) return false;",
    ),
    at('.env.example', 'PUBLIC_CF_ANALYTICS_TOKEN=\n', `PUBLIC_CF_ANALYTICS_TOKEN=\n${snippet('env-example.txt')}`),
    at(
      'src/i18n/types.ts',
      '  /** Read by screen readers after the text of a link that opens in a new tab. */\n',
      `${snippet('dictionary-type.ts')}  /** Read by screen readers after the text of a link that opens in a new tab. */\n`,
    ),
    at('src/i18n/dictionaries/en.ts', "  newTab: '(opens in a new tab)',\n", `${snippet('dictionary-en.ts')}  newTab: '(opens in a new tab)',\n`),
    at(
      'src/views/Contact.astro',
      "import ContactLinks from '../components/ContactLinks.astro';\n",
      "import ContactLinks from '../components/ContactLinks.astro';\nimport InquiryForm from '../components/InquiryForm.astro';\n",
    ),
    at(
      'src/views/Contact.astro',
      "import type { Locale } from '../lib/site.ts';\n",
      "import type { InquiryResult } from '../lib/inquiry/handle.ts';\nimport type { Locale } from '../lib/site.ts';\n",
    ),
    at(
      'src/views/Contact.astro',
      '  locale: Locale;\n}\n',
      '  locale: Locale;\n  /** The inquiry form\'s state, when `/api/inquiry` renders this page after a submission. */\n  inquiry?: InquiryResult;\n}\n',
    ),
    at('src/views/Contact.astro', 'const { locale } = Astro.props;', 'const { locale, inquiry } = Astro.props;'),
    at(
      'src/views/Contact.astro',
      '  </Section>\n</BaseLayout>',
      '  </Section>\n  <InquiryForm locale={locale} state={inquiry} />\n</BaseLayout>',
    ),
    at(
      '.github/workflows/ci.yml',
      '      WRANGLER_SEND_METRICS: "false"\n',
      '      WRANGLER_SEND_METRICS: "false"\n      # Turnstile\'s test site key: CI builds the form but never serves visitors.\n      TURNSTILE_SITE_KEY: 1x00000000000000000000AA\n',
    ),
    at(
      '.github/workflows/preview.yml',
      '          SITE_ENV: preview\n',
      '          SITE_ENV: preview\n          TURNSTILE_SITE_KEY: ${{ vars.TURNSTILE_SITE_KEY }}\n',
    ),
    at(
      '.github/workflows/deploy.yml',
      '          PUBLIC_CF_ANALYTICS_TOKEN: ${{ vars.PUBLIC_CF_ANALYTICS_TOKEN }}\n',
      '          PUBLIC_CF_ANALYTICS_TOKEN: ${{ vars.PUBLIC_CF_ANALYTICS_TOKEN }}\n          TURNSTILE_SITE_KEY: ${{ vars.TURNSTILE_SITE_KEY }}\n',
    ),
    at('docs/deploy.md', '## Checks after a deploy\n', `${snippet('deploy.md').replaceAll('{{adr}}', adrPath(adr).slice('docs/adr/'.length))}## Checks after a deploy\n`),
    at(
      'docs/deploy.md',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n- [ ] The contact page\'s form sends a test inquiry, and it arrives at `INQUIRY_TO_EMAIL`.\n',
    ),
    at(
      'AGENTS.md',
      '\n## Commands\n',
      [
        '',
        '## Inquiry form',
        '',
        `The contact page holds an inquiry form (\`src/components/InquiryForm.astro\`) that posts to \`src/pages/api/inquiry.astro\`, a Worker route (\`${adrPath(adr)}\` records why). Keep the public pages prerendered: \`tests/inquiry-route.test.ts\` fails when another route outside \`/admin/\` opts out. The route validates the fields, checks the honeypot, verifies the Turnstile token with Siteverify and sends the inquiry through Resend (\`src/lib/inquiry/\`). It answers with the contact page re-rendered around the result, so the form works without JavaScript. The variables are in \`.env.example\` and \`docs/deploy.md\`; \`TURNSTILE_SITE_KEY\` is required at build time. \`tests/inquiry.test.ts\` covers the handler with Siteverify and Resend stubbed, \`tests/inquiry-route.test.ts\` the route on \`wrangler dev\`, and \`e2e/inquiry.spec.ts\` the form with and without JavaScript.`,
        '',
        '## Commands',
        '',
      ].join('\n'),
    ),
  ];
}

/**
 * Adds the inquiry form to an astro-site Project: copies files/, writes the ADR and applies the
 * edits, moving the Project onto a Worker first when no other add-on has (layers/astro-worker).
 * Every edit runs against a check first, so a Template that drifted fails before any file changes.
 * With the small admin already applied, it also stores each inquiry in the admin's D1 database
 * (layers/astro-admin, `inquiriesChange`).
 * Run `npm install` afterwards to add the adapter to the lockfile.
 */
export function applyForms(project: string): { adr: string } {
  if (hasForms(project)) throw new ApplyError(`${project} already has the inquiry form.`);
  const adr = nextAdr(project);
  const admin = hasAdmin(project) ? inquiriesChange(project) : undefined;
  applyAddOn(project, {
    source: 'layers/astro-forms/src/apply.ts',
    copy: [FILES, ...(admin?.copy ?? [])],
    write: { [adrPath(adr)]: snippet('adr.md').replaceAll('{{number}}', String(Number(adr))), ...admin?.write },
    edits: [...edits(adr), ...(admin?.edits ?? [])],
    workerFirst: ['/api/*'],
  });
  return { adr: adrPath(adr) };
}
