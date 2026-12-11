import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalogMarkdown, fixtureProject, readTree } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

const EXAMPLE_BRAND = fileURLToPath(new URL('../brand.example.json', import.meta.url));
const ENV = { SHIPKIT_COMMIT: '0123456789abcdef0123456789abcdef01234567' };
const DECISION = ['--template', 'astro-site', '--surface', 'content-site', '--look', 'client'];

const BEGIN = '<!-- BEGIN:shipkit-ui -->';
const END = '<!-- END:shipkit-ui -->';
const DESIGN_FILES = ['AGENTS.md', 'docs/adr/0002-ui-stack.md', 'docs/adr/0004-ui-stack.md', 'src/styles/brand.css'];

const apply = (project: string, extra: string[]) =>
  runCli(['apply', '--project', project, ...DECISION, ...extra], { env: ENV });

const outsideMarkers = (agents = '') => agents.slice(0, agents.indexOf(BEGIN)) + agents.slice(agents.indexOf(END));

function without(tree: Record<string, string>, paths: readonly string[]) {
  return Object.fromEntries(Object.entries(tree).filter(([path]) => !paths.includes(path)));
}

function redBrand(project: string): string {
  const brand = JSON.parse(readFileSync(EXAMPLE_BRAND, 'utf8'));
  brand.colors.light.primary = '#dc2626';
  const path = join(project, 'redesign/brand.json');
  writeFileSync(path, JSON.stringify(brand));
  return path;
}

function liveSite(): string {
  const project = fixtureProject({
    'docs/adr/0001-hosting-and-ownership.md': '# 1. Hosting\n\nStatus: accepted\n',
    'AGENTS.md': '# Agents\n\nRead the glossary first.\n',
    'src/pages/index.astro': '---\nimport Layout from "../layouts/Layout.astro";\n---\n<Layout><h1>Home</h1></Layout>\n',
    'src/styles/global.css': '@import "tailwindcss";\n@import "./brand.css";\n',
    'src/content/posts/hello.md': '---\ntitle: Hello\n---\nFirst post.\n',
    'wrangler.jsonc': '{ "name": "site" }\n',
    'package.json': '{ "name": "site", "private": true }\n',
    'redesign/.keep': '',
  });
  expect(apply(project, ['--brand', EXAMPLE_BRAND, '--today', '2026-06-01']).code).toBe(0);
  writeFileSync(join(project, 'docs/adr/0003-content-model.md'), '# 3. Content model\n\nStatus: accepted\n');
  writeFileSync(join(project, 'AGENTS.md'), `${readTree(project)['AGENTS.md']}\n## Deploy\n\nOnly from CI.\n`);
  return project;
}

describe('apply --redesign', () => {
  it('replaces the UI ADR and the tokens, leaving every other file byte-identical', () => {
    const project = liveSite();
    const brand = redBrand(project);
    const before = readTree(project);

    const result = apply(project, ['--brand', brand, '--today', '2026-12-10', '--redesign']);

    expect(result.code).toBe(0);
    const after = readTree(project);
    expect(without(after, DESIGN_FILES)).toEqual(without(before, DESIGN_FILES));
    expect(outsideMarkers(after['AGENTS.md'])).toBe(outsideMarkers(before['AGENTS.md']));
    expect(Object.keys(after).filter((path) => !(path in before))).toEqual(['docs/adr/0004-ui-stack.md']);

    expect(after['docs/adr/0004-ui-stack.md']).toMatch(/^# 4\. UI stack\n\nStatus: accepted\n\nDate: 2026-12-10\n/);
    expect(after['docs/adr/0004-ui-stack.md']).toContain('This redesign replaces [UI ADR 0002](0002-ui-stack.md).');
    expect(after['docs/adr/0002-ui-stack.md']).toBe(
      (before['docs/adr/0002-ui-stack.md'] ?? '').replace(
        'Status: accepted',
        'Status: replaced by [UI ADR 0004](0004-ui-stack.md)',
      ),
    );
    expect(after['src/styles/brand.css']).toContain('--color-primary: #dc2626;');
    expect(after['AGENTS.md']).toContain('[UI ADR 0004](docs/adr/0004-ui-stack.md)');
  });

  it('records a brand change that plain apply refused', () => {
    const project = liveSite();
    const brand = redBrand(project);

    expect(apply(project, ['--brand', brand]).code).toBe(1);
    const result = apply(project, ['--brand', brand, '--redesign']);

    expect(result.code).toBe(0);
    const after = readTree(project);
    expect(after['docs/adr/0004-ui-stack.md']).toContain('This redesign replaces [UI ADR 0002](0002-ui-stack.md).');
    expect(after['src/styles/brand.css']).toContain('--color-primary: #dc2626;');
  });

  it('changes nothing when run again', () => {
    const project = liveSite();
    const brand = redBrand(project);
    apply(project, ['--brand', brand, '--redesign']);
    const once = readTree(project);

    const result = apply(project, ['--brand', brand, '--redesign']);

    expect(result.code).toBe(0);
    expect(readTree(project)).toEqual(once);
  });

  it('records a different decision that plain apply refuses', () => {
    const project = liveSite();
    writeFileSync(join(project, 'redesign/catalog.md'), catalogMarkdown([
      '| Stageshow | skill | trial | Faux UI visuals. | https://example.com/stageshow | MIT | 2026-11-21 |',
    ]));
    const trial = ['--brand', EXAMPLE_BRAND, '--catalog', join(project, 'redesign/catalog.md'), '--allow-trial', 'Stageshow'];
    const before = readTree(project);

    const refused = apply(project, trial);
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain('docs/adr/0002-ui-stack.md already records a different UI decision. Rerun with --redesign');
    expect(readTree(project)).toEqual(before);

    const result = apply(project, [...trial, '--redesign']);

    expect(result.code).toBe(0);
    const after = readTree(project);
    expect(after['docs/adr/0004-ui-stack.md']).toContain('Stageshow (trial)');
    expect(after['docs/adr/0002-ui-stack.md']).toContain('Status: replaced by [UI ADR 0004](0004-ui-stack.md)');
    expect(after['src/styles/brand.css']).toBe(before['src/styles/brand.css']);
  });

  it('behaves like a normal apply when the Project has no UI ADR', () => {
    const files = { 'docs/adr/0001-hosting-and-ownership.md': '# 1. Hosting\n', 'AGENTS.md': '# Agents\n' };
    const plain = fixtureProject(files);
    const redesigned = fixtureProject(files);

    expect(apply(plain, ['--brand', EXAMPLE_BRAND]).code).toBe(0);
    expect(apply(redesigned, ['--brand', EXAMPLE_BRAND, '--redesign']).code).toBe(0);

    expect(readTree(redesigned)).toEqual(readTree(plain));
  });

  it('refuses a previous UI ADR with no status line, writing nothing', () => {
    const project = liveSite();
    const adr = 'docs/adr/0002-ui-stack.md';
    writeFileSync(join(project, adr), (readTree(project)[adr] ?? '').replace('Status: accepted\n\n', ''));
    const before = readTree(project);

    const result = apply(project, ['--brand', redBrand(project), '--redesign']);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`${adr} has no "Status:" line`);
    expect(without(readTree(project), ['redesign/brand.json'])).toEqual(before);
  });

  it('records the canonical Brand contract hash in the UI ADR and ignores JSON formatting changes', () => {
    const project = liveSite();
    const adr = readTree(project)['docs/adr/0002-ui-stack.md'] ?? '';
    expect(adr).toMatch(/^- Name: Example Studio$/m);
    expect(adr).toMatch(/^- Hash: `sha256:[0-9a-f]{64}`$/m);

    const parsed = JSON.parse(readFileSync(EXAMPLE_BRAND, 'utf8'));
    const reordered = {
      spacing: parsed.spacing,
      radii: parsed.radii,
      fonts: parsed.fonts,
      colors: { dark: parsed.colors.dark, light: parsed.colors.light },
      themeColor: parsed.themeColor,
      name: parsed.name,
    };
    const reformattedPath = join(project, 'redesign/reformatted.json');
    writeFileSync(reformattedPath, JSON.stringify(reordered));

    const result = apply(project, ['--brand', reformattedPath]);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/^unchanged +docs\/adr\/0002-ui-stack\.md$/m);
    expect(result.stdout).toMatch(/^unchanged +src\/styles\/brand\.css$/m);
  });

  it('restores a hand-edited token file with plain apply instead of claiming the Brand contract changed', () => {
    const project = liveSite();
    const expectedCss = readTree(project)['src/styles/brand.css'] ?? '';
    writeFileSync(
      join(project, 'src/styles/brand.css'),
      expectedCss.replace('Edit the contract', 'Old header comment').replace('#1d4ed8', '#000000'),
    );

    const result = apply(project, ['--brand', EXAMPLE_BRAND]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('restored   src/styles/brand.css (differs from what this contract generates)');
    expect(result.stdout).toMatch(/^unchanged +docs\/adr\/0002-ui-stack\.md$/m);
    expect(readTree(project)['src/styles/brand.css']).toBe(expectedCss);
    expect(readTree(project)['docs/adr/0004-ui-stack.md']).toBeUndefined();
  });

  it('refuses a changed Brand contract without --redesign even when the token file was deleted', () => {
    const project = liveSite();
    const brand = redBrand(project);
    rmSync(join(project, 'src/styles/brand.css'));
    const before = readTree(project);

    const result = apply(project, ['--brand', brand]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('The Brand contract changed. Rerun with --redesign so a new UI ADR records it.');
    expect(readTree(project)).toEqual(before);
  });

  it('recreates a deleted token file with plain apply when the Brand contract hash matches the UI ADR', () => {
    const project = liveSite();
    const expectedCss = readTree(project)['src/styles/brand.css'] ?? '';
    rmSync(join(project, 'src/styles/brand.css'));

    const result = apply(project, ['--brand', EXAMPLE_BRAND]);

    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/^created +src\/styles\/brand\.css$/m);
    expect(result.stdout).toMatch(/^unchanged +docs\/adr\/0002-ui-stack\.md$/m);
    expect(readTree(project)['src/styles/brand.css']).toBe(expectedCss);
  });

  function legacySite(): { project: string; adrPath: string } {
    const project = liveSite();
    const adrPath = join(project, 'docs/adr/0002-ui-stack.md');
    const legacyAdr = readFileSync(adrPath, 'utf8').replace(/\n## Brand\n[\s\S]*?(?=\n## Source\n)/, '');
    writeFileSync(adrPath, legacyAdr);
    return { project, adrPath };
  }

  it('records the contract hash in a legacy UI ADR when its tokens match, then changes nothing', () => {
    const { project, adrPath } = legacySite();

    const first = apply(project, ['--brand', EXAMPLE_BRAND]);
    expect(first.code).toBe(0);
    expect(first.stdout).toMatch(/^updated +docs\/adr\/0002-ui-stack\.md$/m);
    const adr = readFileSync(adrPath, 'utf8');
    expect(adr).toMatch(/\n## Brand\n\n- Name: Example Studio\n[\s\S]*^- Hash: `sha256:[0-9a-f]{64}`$[\s\S]*\n## Source\n/m);
    expect(adr).toMatch(/^- Contract: `/m);
    expect(adr).toMatch(/^Status: accepted$/m);
    expect(readTree(project)['docs/adr/0004-ui-stack.md']).toBeUndefined();

    const second = apply(project, ['--brand', EXAMPLE_BRAND]);
    expect(second.code).toBe(0);
    expect(second.stdout).not.toMatch(/^(created|updated|restored) /m);
  });

  it('restores a token file whose only difference is the generated header comment on a legacy UI ADR', () => {
    const { project, adrPath } = legacySite();
    const expectedCss = readTree(project)['src/styles/brand.css'] ?? '';
    writeFileSync(join(project, 'src/styles/brand.css'), expectedCss.replace(/^\/\*.*\*\//, '/* Older generator wording. */'));

    const result = apply(project, ['--brand', EXAMPLE_BRAND]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('restored   src/styles/brand.css (differs from what this contract generates)');
    expect(readTree(project)['src/styles/brand.css']).toBe(expectedCss);
    expect(readFileSync(adrPath, 'utf8')).toMatch(/^- Hash: `sha256:[0-9a-f]{64}`$/m);
  });

  it('refuses a changed Brand contract on a legacy UI ADR, writing nothing', () => {
    const { project } = legacySite();
    const brand = redBrand(project);
    const before = readTree(project);

    const changed = apply(project, ['--brand', brand]);

    expect(changed.code).toBe(1);
    expect(changed.stderr).toContain('The Brand contract changed. Rerun with --redesign');
    expect(readTree(project)).toEqual(before);
  });

  it('refuses a UI ADR whose Brand section has a malformed hash line, writing nothing', () => {
    const project = liveSite();
    const adrPath = join(project, 'docs/adr/0002-ui-stack.md');
    writeFileSync(adrPath, readFileSync(adrPath, 'utf8').replace(/- Hash: `sha256:[0-9a-f]{64}`/, '- Hash: `sha256:ABC`'));
    const before = readTree(project);

    const result = apply(project, ['--brand', EXAMPLE_BRAND]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('docs/adr/0002-ui-stack.md has a Brand section without a valid "- Hash:" line');
    expect(readTree(project)).toEqual(before);
  });

  it('summarises added, removed, and changed Brand tokens in the redesign ADR even after in-place edits', () => {
    const project = fixtureProject({ 'brand.json': readFileSync(EXAMPLE_BRAND, 'utf8') });
    expect(apply(project, ['--today', '2026-06-01']).code).toBe(0);

    const edited = JSON.parse(readFileSync(join(project, 'brand.json'), 'utf8'));
    edited.name = 'Northwind Studio';
    edited.colors.light.primary = '#dc2626';
    edited.colors.light.highlight = '#fde047';
    edited.colors.dark.highlight = '#ca8a04';
    delete edited.radii.full;
    writeFileSync(join(project, 'brand.json'), JSON.stringify(edited, null, 2));

    const result = apply(project, ['--today', '2026-12-10', '--redesign']);
    expect(result.code).toBe(0);

    const adr = readTree(project)['docs/adr/0002-ui-stack.md'] ?? '';
    expect(adr).toContain('### Brand changes');
    expect(adr).toContain('Brand contract `brand.json` ("Northwind Studio"):');
    expect(adr).toContain('- Renamed brand: "Example Studio" -> "Northwind Studio"');
    expect(adr).toContain('- Added `colors.light.highlight`: `#fde047`');
    expect(adr).toContain('- Added `colors.dark.highlight`: `#ca8a04`');
    expect(adr).toContain('- Removed `radii.full` (was `9999px`)');
    expect(adr).toContain('- Changed `colors.light.primary`: `#1d4ed8` -> `#dc2626`');

    const rerun = apply(project, ['--today', '2026-12-11', '--redesign']);
    expect(rerun.code).toBe(0);
    expect(rerun.stdout).toMatch(/^unchanged +docs\/adr\/0002-ui-stack\.md$/m);
  });

  it('handles redesigning from a legacy UI ADR without a Brand token snapshot', () => {
    const project = liveSite();
    const adrPath = join(project, 'docs/adr/0002-ui-stack.md');
    writeFileSync(adrPath, readFileSync(adrPath, 'utf8').replace(/\n## Brand\n[\s\S]*?(?=\n## Source\n)/, ''));

    const result = apply(project, ['--brand', redBrand(project), '--today', '2026-12-10', '--redesign']);
    expect(result.code).toBe(0);
    const adr = readTree(project)['docs/adr/0004-ui-stack.md'] ?? '';
    expect(adr).toContain('### Brand changes');
    expect(adr).toContain('Previous UI ADR did not record a Brand token snapshot.');
  });

  it('omits Brand changes on a stack-only redesign where the Brand contract did not change', () => {
    const project = liveSite();
    writeFileSync(join(project, 'redesign/catalog.md'), catalogMarkdown([
      '| Stageshow | skill | trial | Faux UI visuals. | https://example.com/stageshow | MIT | 2026-11-21 |',
    ]));
    const trial = ['--brand', EXAMPLE_BRAND, '--catalog', join(project, 'redesign/catalog.md'), '--allow-trial', 'Stageshow'];

    const result = apply(project, [...trial, '--redesign']);
    expect(result.code).toBe(0);
    expect(readTree(project)['docs/adr/0004-ui-stack.md']).not.toContain('### Brand changes');
  });
});
