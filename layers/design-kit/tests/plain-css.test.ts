import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fixtureProject, readTree } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

const EXAMPLE_BRAND = fileURLToPath(new URL('../brand.example.json', import.meta.url));
const ENV = { SHIPKIT_COMMIT: '0123456789abcdef0123456789abcdef01234567' };
const SERVER_RENDERED = ['--template', 'none', '--surface', 'server-rendered', '--look', 'internal'];
const CONTENT_SITE = ['--template', 'astro-site', '--surface', 'content-site', '--look', 'client'];
const PLAIN_CSS = 'public/brand.css';
const TAILWIND_CSS = 'src/styles/brand.css';

const EXAMPLE = JSON.parse(readFileSync(EXAMPLE_BRAND, 'utf8'));
const SELF_HOSTED_BODY = {
  type: 'self-hosted',
  files: [{ url: '/fonts/inter-variable.woff2', weight: '100 900', style: 'normal' }],
};

const brandFile = (brand: unknown) => join(fixtureProject({ 'brand.json': JSON.stringify(brand) }), 'brand.json');

const SELF_HOSTED = { ...EXAMPLE, fonts: { ...EXAMPLE.fonts, body: { ...EXAMPLE.fonts.body, source: SELF_HOSTED_BODY } } };

const apply = (project: string, decision: string[], brand = brandFile(SELF_HOSTED)) =>
  runCli(['apply', '--project', project, ...decision, '--today', '2026-12-10', '--brand', brand], { env: ENV });

function appliedCss(decision: string[], output: string): string {
  const project = fixtureProject();
  const result = apply(project, decision);
  expect(result.stderr).toBe('');
  expect(result.code).toBe(0);
  return readTree(project)[output] ?? '';
}

function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {\n`);
  expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
}

const customProperties = (text: string) =>
  Object.fromEntries([...text.matchAll(/^\s*(--[\w-]+): (.+);$/gm)].map(([, name, value]) => [name, value]));

function contractTokenNames(): string[] {
  return [
    '--theme-color',
    ...Object.keys(EXAMPLE.colors.light).map((name) => `--color-${name}`),
    ...Object.keys(EXAMPLE.fonts).map((name) => `--font-${name}`),
    ...Object.keys(EXAMPLE.radii).map((name) => `--radius-${name}`),
    ...Object.keys(EXAMPLE.spacing).map((name) => `--spacing-${name}`),
  ].sort();
}

describe('apply for a server-rendered tool', () => {
  it('writes every Brand contract token as a custom property on :root, plus the dark blocks', () => {
    const css = appliedCss(SERVER_RENDERED, PLAIN_CSS);
    const colors = Object.keys(EXAMPLE.colors.dark).map((name) => `--color-${name}`).sort();

    expect(Object.keys(customProperties(block(css, ':root'))).sort()).toEqual(contractTokenNames());
    expect(css).toContain('@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n    color-scheme: dark;');
    expect(Object.keys(customProperties(block(css, '  :root:not([data-theme="light"])'))).sort()).toEqual(colors);
    expect(Object.keys(customProperties(block(css, ':root[data-theme="dark"]'))).sort()).toEqual(colors);
  });

  it('gives the same token values as the tailwind-theme Adapter for the same contract', () => {
    const plain = appliedCss(SERVER_RENDERED, PLAIN_CSS);
    const tailwind = appliedCss(CONTENT_SITE, TAILWIND_CSS);

    expect(customProperties(block(plain, ':root'))).toEqual(customProperties(block(tailwind, '@theme static')));
    expect(customProperties(block(plain, ':root[data-theme="dark"]'))).toEqual(
      customProperties(block(tailwind, ':root[data-theme="dark"]')),
    );
    expect(customProperties(plain)).toEqual(customProperties(tailwind));
  });

  it('loads the contract fonts like the tailwind-theme Adapter', () => {
    const plain = appliedCss(SERVER_RENDERED, PLAIN_CSS);

    expect(plain).toContain('src: url("/fonts/inter-variable.woff2") format("woff2");');
    expect(plain).toContain('src: url("/fonts/example-display-700.woff2") format("woff2");');
  });

  it('adds a base stylesheet that only reads the tokens', () => {
    const css = appliedCss(SERVER_RENDERED, PLAIN_CSS);
    const defined = new Set(Object.keys(customProperties(css)));
    const used = [...css.matchAll(/var\((--[\w-]+)\)/g)].flatMap(([, name]) => name ?? []);

    expect(block(css, 'body')).toContain('background-color: var(--color-background);');
    expect(block(css, 'body')).toContain('color: var(--color-foreground);');
    expect(block(css, 'body')).toContain('font-family: var(--font-body);');
    expect(block(css, ':focus-visible')).toContain('outline: 2px solid var(--color-primary);');
    expect(block(css, 'a')).toContain('color: var(--color-primary);');
    expect(css).toContain('@media (prefers-reduced-motion: reduce) {');
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });

  it('records public/brand.css in the UI ADR and AGENTS.md', () => {
    const project = fixtureProject();
    apply(project, SERVER_RENDERED);
    const tree = readTree(project);

    expect(tree['docs/adr/0001-ui-stack.md']).toContain('`public/brand.css`, generated from the Brand contract by the `plain-css` Adapter');
    expect(tree['AGENTS.md']).toContain('Tokens: `public/brand.css`, generated from the Brand contract by the `plain-css` Adapter');
  });

  it('lists no Catalog tools in AGENTS.md when the decision uses none', () => {
    const project = fixtureProject();
    apply(project, SERVER_RENDERED);
    const agents = readTree(project)['AGENTS.md'] ?? '';

    expect(agents).not.toContain('Build UI with these tools');
    expect(agents).toContain('generated from the Brand contract by the `plain-css` Adapter. Change the contract');
    expect(agents).toContain('\n\nAdd no other UI library.');
  });

  it('adds no Tailwind or component library to the Project', () => {
    const packageJson = `${JSON.stringify({ name: 'tool', private: true, dependencies: { express: '5.1.0' } }, null, 2)}\n`;
    const project = fixtureProject({ 'package.json': packageJson });

    expect(apply(project, SERVER_RENDERED).code).toBe(0);

    const tree = readTree(project);
    expect(Object.keys(tree).sort()).toEqual(['AGENTS.md', 'docs/adr/0001-ui-stack.md', 'package.json', PLAIN_CSS]);
    expect(tree['package.json']).toBe(packageJson);
    expect(Object.entries(tree).filter(([, content]) => /tailwind|daisyui|astryx/i.test(content))).toEqual([]);
  });

  it('refuses a Fontsource font source, writing nothing', () => {
    const project = fixtureProject({ 'package.json': '{ "name": "tool" }\n' });
    const before = readTree(project);

    const result = apply(project, SERVER_RENDERED, EXAMPLE_BRAND);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      'fonts.body.source: a fontsource source needs a bundler; the plain-css Adapter writes public/brand.css as-is. Use "self-hosted".',
    );
    expect(readTree(project)).toEqual(before);
  });

  it('writes nothing new on a rerun', () => {
    const project = fixtureProject();
    apply(project, SERVER_RENDERED);
    const before = readTree(project);

    const result = apply(project, SERVER_RENDERED);

    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/^unchanged +public\/brand\.css$/m);
    expect(readTree(project)).toEqual(before);
  });
});
