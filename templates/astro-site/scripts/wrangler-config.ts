import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Site } from '../src/lib/site.ts';
import site from '../src/site.config.ts';

const COMPATIBILITY_DATE = '2026-11-01';

export function renderWranglerConfig(site: Site): string {
  const config = {
    $schema: './node_modules/wrangler/config-schema.json',
    name: site.previewWorker,
    compatibility_date: COMPATIBILITY_DATE,
    assets: {
      directory: './dist',
      html_handling: 'auto-trailing-slash',
      not_found_handling: '404-page',
    },
    workers_dev: true,
    preview_urls: true,
    env: {
      production: {
        name: site.worker,
        workers_dev: false,
        preview_urls: false,
        routes: [
          { pattern: site.domain, custom_domain: true },
          { pattern: `www.${site.domain}`, custom_domain: true },
        ],
      },
    },
  };
  return [
    '// Generated from src/site.config.ts by `npm run wrangler:config`. Edit that file, not this one.',
    '// Top level: the preview Worker, workers.dev only, used by the PR preview workflow.',
    '// env.production: the production Worker on the apex and www custom domains.',
    JSON.stringify(config, null, 2),
    '',
  ].join('\n');
}

const path = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const expected = renderWranglerConfig(site);

if (process.argv.includes('--check')) {
  let actual = '';
  try {
    actual = readFileSync(path, 'utf8');
  } catch {}
  if (actual !== expected) {
    console.error(
      'wrangler.jsonc is out of date with src/site.config.ts. Run `npm run wrangler:config` and commit the result.',
    );
    process.exit(1);
  }
} else {
  writeFileSync(path, expected);
}
