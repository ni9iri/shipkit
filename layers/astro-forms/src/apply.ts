import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const layer = fileURLToPath(new URL('..', import.meta.url));
const FILES = join(layer, 'files');
const snippet = (name: string) => readFileSync(join(layer, 'snippets', name), 'utf8');

/** The adapter version the add-on is tested with. */
export const ADAPTER = { name: '@astrojs/cloudflare', version: '14.4.9' } as const;

/** Replaces the one occurrence of `from` in a Project file with `to`. */
export type Edit = { path: string; from: string; to: string };

export class ApplyError extends Error {}

/** Every file under files/, relative to it: the add-on's new files, copied into the Project as they are. */
export function addedFiles(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : [relative(FILES, join(dir, entry.name))],
    );
  return walk(FILES).sort();
}

/** The next free ADR number in a Project's `docs/adr/`, as `0003`. */
export function nextAdr(project: string): string {
  const numbers = readdirSync(join(project, 'docs/adr'))
    .map((file) => /^(\d{4})-/.exec(file)?.[1])
    .filter((number) => number !== undefined)
    .map(Number);
  return String(Math.max(0, ...numbers) + 1).padStart(4, '0');
}

export const adrPath = (number: string) => `docs/adr/${number}-inquiry-form-worker.md`;

/** The edits to the Template's own files, in the order they apply. */
export function edits(adr: string): Edit[] {
  const at = (path: string, from: string, to: string): Edit => ({ path, from, to });
  return [
    at(
      'astro.config.ts',
      "import sitemap from '@astrojs/sitemap';",
      "import cloudflare from '@astrojs/cloudflare';\nimport sitemap from '@astrojs/sitemap';",
    ),
    at(
      'astro.config.ts',
      "import { UNLISTED_PATHS } from './src/seo.ts';",
      "import { inquiryEnvSchema } from './src/lib/inquiry/env-schema.ts';\nimport { UNLISTED_PATHS } from './src/seo.ts';",
    ),
    at(
      'astro.config.ts',
      "  output: 'static',\n",
      [
        "  output: 'static',",
        '  // Pages stay prerendered; only src/pages/api/inquiry.astro runs on the Worker. Images are',
        "  // optimized at build time, and sessions are off, so the Worker needs no binding.",
        "  adapter: cloudflare({ imageService: 'compile' }),",
        '  session: false,',
        '  env: { schema: inquiryEnvSchema },',
        '',
      ].join('\n'),
    ),
    at(
      'astro.config.ts',
      "    format: 'directory',\n",
      [
        "    format: 'directory',",
        "    // dist/ holds only static assets, as before; the Worker's code and its built wrangler.json go",
        '    // to dist-worker/, outside the assets directory.',
        "    client: './',",
        "    server: '../dist-worker/',",
        '',
      ].join('\n'),
    ),
    // Workers static assets answer a navigation request (a browser's form post) itself, with a
    // 405, unless the path runs the Worker first.
    at(
      'scripts/wrangler-config.ts',
      "      not_found_handling: '404-page',\n",
      "      not_found_handling: '404-page',\n      run_worker_first: ['/api/*'],\n",
    ),
    at(
      'wrangler.jsonc',
      '    "not_found_handling": "404-page"\n',
      '    "not_found_handling": "404-page",\n    "run_worker_first": [\n      "/api/*"\n    ]\n',
    ),
    // wrangler.jsonc is generated, with arrays as JSON.stringify writes them, and `npm run check`
    // already holds it to the generator's output.
    at('biome.json', '"includes": ["**", "!**/*.md"]', '"includes": ["**", "!**/*.md", "!wrangler.jsonc"]'),
    at(
      'astro.config.ts',
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;",
      "        if (/\\/404\\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;\n        if (pathname.startsWith('/api/')) return false;",
    ),
    at('tsconfig.json', '"exclude": ["dist", "tests/fixtures"]', '"exclude": ["dist", "dist-worker", "tests/fixtures"]'),
    at('.gitignore', 'dist/\n', 'dist/\ndist-worker/\n'),
    at('.gitignore', '.env\n', '.env\n.dev.vars\n'),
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
      [
        '          PUBLIC_CF_ANALYTICS_TOKEN: ${{ vars.PUBLIC_CF_ANALYTICS_TOKEN }}',
        '          TURNSTILE_SITE_KEY: ${{ vars.TURNSTILE_SITE_KEY }}',
        '          # Builds env.production. The deploy below uses the built config and ignores --env.',
        '          CLOUDFLARE_ENV: production',
        '',
      ].join('\n'),
    ),
    at('.github/workflows/deploy.yml', 'run: npx wrangler deploy --env production', 'run: npx wrangler deploy'),
    at('docs/deploy.md', '## Checks after a deploy\n', `${snippet('deploy.md').replaceAll('{{adr}}', adrPath(adr).slice('docs/adr/'.length))}## Checks after a deploy\n`),
    at(
      'docs/deploy.md',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n',
      '- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.\n- [ ] The contact page\'s form sends a test inquiry, and it arrives at `INQUIRY_TO_EMAIL`.\n',
    ),
    at(
      'AGENTS.md',
      'This is a static Astro site, deployed as Cloudflare Workers static assets.',
      `This is an Astro site, deployed as Cloudflare Workers static assets plus one Worker route, \`POST /api/inquiry\`, for the inquiry form (\`${adrPath(adr)}\`).`,
    ),
    at(
      'AGENTS.md',
      '| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker and for `--env production`. Needs no credentials. |',
      '| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker, then for a build with `CLOUDFLARE_ENV=production`, then rebuilds the preview. Needs no credentials. |',
    ),
    at(
      'AGENTS.md',
      '\n## Commands\n',
      [
        '',
        '## Inquiry form',
        '',
        `The contact page holds an inquiry form (\`src/components/InquiryForm.astro\`) that posts to \`src/pages/api/inquiry.astro\`, the one route with \`prerender = false\`. Keep every other page prerendered: \`tests/inquiry-route.test.ts\` fails when another route opts out. The route validates the fields, checks the honeypot, verifies the Turnstile token with Siteverify and sends the inquiry through Resend (\`src/lib/inquiry/\`). It answers with the contact page re-rendered around the result, so the form works without JavaScript. The variables are in \`.env.example\` and \`docs/deploy.md\`; \`TURNSTILE_SITE_KEY\` is required at build time. \`tests/inquiry.test.ts\` covers the handler with Siteverify and Resend stubbed, \`tests/inquiry-route.test.ts\` the route on \`wrangler dev\`, and \`e2e/inquiry.spec.ts\` the form with and without JavaScript.`,
        '',
        '## Commands',
        '',
      ].join('\n'),
    ),
  ];
}

const occurrences = (project: string, { path, from }: Edit) =>
  readFileSync(join(project, path), 'utf8').split(from).length - 1;

function drift(project: string, edit: Edit): string {
  return `${edit.path} holds ${JSON.stringify(edit.from)} ${occurrences(project, edit)} times, not once.`;
}

function replaceOnce(project: string, edit: Edit): void {
  if (occurrences(project, edit) !== 1) throw new ApplyError(drift(project, edit));
  const file = join(project, edit.path);
  writeFileSync(file, readFileSync(file, 'utf8').replace(edit.from, () => edit.to));
}

function editPackageJson(project: string): void {
  const file = join(project, 'package.json');
  const json = JSON.parse(readFileSync(file, 'utf8'));
  json.dependencies = Object.fromEntries(
    Object.entries({ ...json.dependencies, [ADAPTER.name]: ADAPTER.version }).sort(([a], [b]) => a.localeCompare(b)),
  );
  json.scripts['deploy:dry-run'] =
    'wrangler deploy --dry-run && CLOUDFLARE_ENV=production astro build && wrangler deploy --dry-run && astro build';
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}

/**
 * Adds the inquiry form to a copy of the astro-site Template: copies files/, writes the ADR and
 * applies the edits. Every edit runs against a check first, so a Template that drifted fails
 * before any file changes. Run `npm install` afterwards to add the adapter to the lockfile.
 */
export function applyForms(project: string): { adr: string } {
  if (existsSync(join(project, 'src/pages/api/inquiry.astro'))) {
    throw new ApplyError(`${project} already has the inquiry form.`);
  }
  const adr = nextAdr(project);
  const all = edits(adr);
  const drifted = all.filter((edit) => occurrences(project, edit) !== 1).map((edit) => drift(project, edit));
  if (drifted.length > 0) {
    throw new ApplyError(
      `The Template no longer matches the add-on's edits in layers/astro-forms/src/apply.ts:\n${drifted.join('\n')}`,
    );
  }

  cpSync(FILES, project, { recursive: true });
  writeFileSync(join(project, adrPath(adr)), snippet('adr.md').replaceAll('{{number}}', String(Number(adr))));
  for (const edit of all) replaceOnce(project, edit);
  editPackageJson(project);
  return { adr: adrPath(adr) };
}
