// Writes .github/workflows/astro-site-*.yml from templates/astro-site/.github/workflows/*.yml.
// The template copies are the source a new Project keeps; the root copies run them in this repo.
// `--check` exits 1 when a root copy is out of date.
import { readFileSync, writeFileSync } from 'node:fs';

const TEMPLATE = 'templates/astro-site';
const PATHS = `    paths:\n      - ${TEMPLATE}/**\n      - .github/workflows/astro-site-*.yml\n`;
const NAMES = { CI: 'Astro site CI', 'Deploy production': 'Astro site deploy production', Preview: 'Astro site preview' };

function mirror(name, source) {
  const replacements = [
    [/^name: (.+)$/m, (_, n) => `name: ${NAMES[n]}`],
    ['workflows: [CI]', `workflows: [${NAMES.CI}]`],
    ['  pull_request:\n', `  pull_request:\n${PATHS}`],
    ['    branches: [main]\n\npermissions', `    branches: [main]\n${PATHS}\npermissions`],
    [/group: (\S+)/g, 'group: astro-site-$1'],
    [/environment: (\S+)/g, 'environment: astro-site-$1'],
    [/See docs\/deploy\.md/g, `See ${TEMPLATE}/docs/deploy.md`],
    [/\n    env:\n      WRANGLER_SEND_METRICS/g, `\n    defaults:\n      run:\n        working-directory: ${TEMPLATE}\n    env:\n      WRANGLER_SEND_METRICS`],
    [/          cache: npm\n/g, `          cache: npm\n          cache-dependency-path: ${TEMPLATE}/package-lock.json\n`],
  ];
  const body = replacements.reduce((text, [from, to]) => text.replace(from, to), source);
  return `# Generated from ${TEMPLATE}/.github/workflows/${name}.yml by .github/scripts/astro-site-workflows.mjs.\n# Edit the template copy and rerun the script.\n${body}`;
}

let stale = false;
for (const name of ['ci', 'deploy', 'preview']) {
  const target = `.github/workflows/astro-site-${name}.yml`;
  const expected = mirror(name, readFileSync(`${TEMPLATE}/.github/workflows/${name}.yml`, 'utf8'));
  if (process.argv.includes('--check')) {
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
process.exit(stale ? 1 : 0);
