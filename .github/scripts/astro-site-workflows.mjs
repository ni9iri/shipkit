// Writes .github/workflows/astro-site-ci.yml from templates/astro-site/.github/workflows/ci.yml.
// The template copies are the source a new Project keeps; the root copy runs CI in this repo.
// Deploy and preview workflows are intentionally not mirrored to root so ShipKit never deploys the example config.
// `--check` exits 1 when the root copy is out of date or stray deploy/preview mirrors exist.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TEMPLATE = 'templates/astro-site';
const PATHS = `    paths:\n      - ${TEMPLATE}/**\n      - .github/workflows/astro-site-*.yml\n`;
const NAMES = { CI: 'Astro site CI' };
const DISALLOWED_ROOT_WORKFLOWS = [
  '.github/workflows/astro-site-deploy.yml',
  '.github/workflows/astro-site-preview.yml',
];

function applyReplacement(name, text, [from, to]) {
  const next = text.replace(from, to);
  if (next === text) {
    throw new Error(`${TEMPLATE}/.github/workflows/${name}.yml: expected pattern did not match: ${from}`);
  }
  return next;
}

export function mirror(name, source) {
  const replacements = [
    [
      /^name: (.+)$/m,
      (_, n) => {
        if (!Object.hasOwn(NAMES, n)) {
          throw new Error(`${TEMPLATE}/.github/workflows/${name}.yml: unknown workflow name "${n}"`);
        }
        return `name: ${NAMES[n]}`;
      },
    ],
    ['  pull_request:\n', `  pull_request:\n${PATHS}`],
    ['    branches: [main]\n\npermissions', `    branches: [main]\n${PATHS}\npermissions`],
    [/group: (\S+)/g, 'group: astro-site-$1'],
    [
      /\n    env:\n      WRANGLER_SEND_METRICS/g,
      `\n    defaults:\n      run:\n        working-directory: ${TEMPLATE}\n    env:\n      WRANGLER_SEND_METRICS`,
    ],
    [/          cache: npm\n/g, `          cache: npm\n          cache-dependency-path: ${TEMPLATE}/package-lock.json\n`],
  ];
  const body = replacements.reduce((text, replacement) => applyReplacement(name, text, replacement), source);
  return `# Generated from ${TEMPLATE}/.github/workflows/${name}.yml by .github/scripts/astro-site-workflows.mjs.\n# Edit the template copy and rerun the script.\n${body}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  let stale = false;
  const check = process.argv.includes('--check');
  for (const name of ['ci']) {
    const target = `.github/workflows/astro-site-${name}.yml`;
    const expected = mirror(name, readFileSync(`${TEMPLATE}/.github/workflows/${name}.yml`, 'utf8'));
    if (check) {
      let actual = '';
      try {
        actual = readFileSync(target, 'utf8');
      } catch {}
      if (actual !== expected) {
        console.error(`${target} is out of date. Run: node .github/scripts/astro-site-workflows.mjs`);
        stale = true;
      }
    } else {
      writeFileSync(target, expected);
    }
  }
  if (check) {
    for (const disallowed of DISALLOWED_ROOT_WORKFLOWS) {
      if (existsSync(disallowed)) {
        console.error(`${disallowed} must not be mirrored to the ShipKit root (prevents deploying the example config).`);
        stale = true;
      }
    }
  }
  process.exit(stale ? 1 : 0);
}
