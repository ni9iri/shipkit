import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalogMarkdown, fixtureProject, readTree } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const ENV = { SHIPKIT_COMMIT: COMMIT };

const BEGIN = '<!-- BEGIN:shipkit-ui -->';
const END = '<!-- END:shipkit-ui -->';

const DECISION = ['--template', 'astro-site', '--surface', 'content-site', '--look', 'client'];

const EXAMPLE_BRAND = fileURLToPath(new URL('../brand.example.json', import.meta.url));

const apply = (project: string, extra: string[] = [], env: Record<string, string> = ENV, today = '2026-12-10') =>
  runCli(['apply', '--project', project, ...DECISION, '--today', today, '--brand', EXAMPLE_BRAND, ...extra], { env });

const STAGESHOW_TRIAL = `| Stageshow | skill | trial | Faux UI visuals. | https://example.com/stageshow | MIT | 2026-11-21 |`;

describe('apply writes the UI ADR', () => {
  it('numbers the UI ADR after the existing ADRs', () => {
    const project = fixtureProject({
      'docs/adr/0001-hosting-and-ownership.md': '# 1. Hosting\n',
      'docs/adr/0002-content-model.md': '# 2. Content model\n',
    });

    const result = apply(project);

    expect(result.code).toBe(0);
    expect(Object.keys(readTree(join(project, 'docs/adr')))).toEqual([
      '0001-hosting-and-ownership.md',
      '0002-content-model.md',
      '0003-ui-stack.md',
    ]);
    expect(result.stdout).toMatch(/^created +docs\/adr\/0003-ui-stack\.md$/m);
  });

  it('starts at 0001 in a Project with no ADRs', () => {
    const project = fixtureProject();

    expect(apply(project).code).toBe(0);

    expect(Object.keys(readTree(join(project, 'docs/adr')))).toEqual(['0001-ui-stack.md']);
  });

  it('records the decision, reason, Catalog entries and ShipKit commit', () => {
    const project = fixtureProject();

    apply(project);

    const adr = readTree(project)['docs/adr/0001-ui-stack.md'];
    expect(adr).toMatch(/^# 1\. UI stack\n\nStatus: accepted\n\nDate: 2026-12-10\n/);
    expect(adr).toContain('| content-site | astro-site tokens and primitives | tailwind-theme |');
    expect(adr).toMatch(/^Reason: A content site .*Stageshow \(adopted\)/m);
    expect(adr).toContain(
      '| Stageshow | skill | adopted | https://github.com/benjitaylor/skills/tree/main/stageshow |',
    );
    expect(adr).toContain(`ShipKit commit \`${COMMIT}\``);
  });

  it('reads the ShipKit commit from git when SHIPKIT_COMMIT is unset', () => {
    const project = fixtureProject();
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();

    expect(apply(project, [], { SHIPKIT_COMMIT: '' }).code).toBe(0);

    expect(readTree(project)['docs/adr/0001-ui-stack.md']).toContain(`ShipKit commit \`${head}\``);
  });

  it('leaves the existing UI ADR when the decision is the same', () => {
    const project = fixtureProject({ 'docs/adr/0001-hosting-and-ownership.md': '# 1. Hosting\n' });
    apply(project);
    const before = readTree(project);

    const result = apply(project, [], { SHIPKIT_COMMIT: 'fedcba9' }, '2027-01-15');

    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/^unchanged +docs\/adr\/0002-ui-stack\.md$/m);
    expect(readTree(project)).toEqual(before);
  });

  it('refuses a different decision when the Project already has a UI ADR, writing nothing', () => {
    const project = fixtureProject({ 'catalog.md': catalogMarkdown([STAGESHOW_TRIAL]) });
    apply(project);
    const before = readTree(project);

    const result = apply(project, ['--catalog', join(project, 'catalog.md'), '--allow-trial', 'Stageshow']);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('docs/adr/0001-ui-stack.md already records a different UI decision');
    expect(readTree(project)).toEqual(before);
  });
});

describe('apply writes the UI section in AGENTS.md', () => {
  it('creates AGENTS.md holding only the UI section', () => {
    const project = fixtureProject();

    apply(project);

    const agents = readTree(project)['AGENTS.md'] ?? '';
    expect(agents.startsWith(`${BEGIN}\n`)).toBe(true);
    expect(agents.endsWith(`${END}\n`)).toBe(true);
    expect(agents).toContain('[UI ADR 0001](docs/adr/0001-ui-stack.md)');
    expect(agents).toContain('- **content-site**: astro-site tokens and primitives');
    expect(agents).toContain('[Stageshow](https://github.com/benjitaylor/skills/tree/main/stageshow) (skill)');
    expect(agents).toContain('do not install React or any component library into this Astro site');
  });

  it('keeps one section across runs and leaves the text outside the markers unchanged', () => {
    const before = '# Agents\n\n<!-- BEGIN:nextjs-agent-rules -->\nrules\n<!-- END:nextjs-agent-rules -->\n';
    const after = '\n## Agent skills\n\nKeep this.\n';
    const project = fixtureProject({ 'AGENTS.md': `${before}${BEGIN}\nstale section\n${END}${after}` });

    apply(project);
    const once = readTree(project);
    apply(project);

    const agents = readTree(project)['AGENTS.md'] ?? '';
    expect(readTree(project)).toEqual(once);
    expect(agents.split(BEGIN)).toHaveLength(2);
    expect(agents.startsWith(`${before}${BEGIN}\n`)).toBe(true);
    expect(agents.endsWith(`${END}${after}`)).toBe(true);
    expect(agents).not.toContain('stale section');
  });

  it('appends the section to an AGENTS.md that has none', () => {
    const existing = '# Agents\n\nKeep this.\n';
    const project = fixtureProject({ 'AGENTS.md': existing });

    apply(project);

    const agents = readTree(project)['AGENTS.md'] ?? '';
    expect(agents.startsWith(`${existing}\n${BEGIN}\n`)).toBe(true);
    expect(agents.endsWith(`${END}\n`)).toBe(true);
  });

  it.each([
    ['a begin marker with no end marker', `# Agents\n${BEGIN}\n`],
    ['two sections', `${BEGIN}\n${END}\n${BEGIN}\n${END}\n`],
    ['an end marker before the begin marker', `${END}\n${BEGIN}\n`],
  ])('refuses %s, writing nothing', (_, agents) => {
    const project = fixtureProject({ 'AGENTS.md': agents });

    const result = apply(project);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('AGENTS.md: expected one');
    expect(readTree(project)).toEqual({ 'AGENTS.md': agents });
  });
});

describe('apply usage errors', () => {
  it.each([
    ['a missing --project', ['apply', ...DECISION], ENV, /Missing --project/],
    ['a --project that is not a directory', ['apply', '--project', 'no-such-project', ...DECISION], ENV, /--project: no-such-project is not a directory/],
    ['a malformed SHIPKIT_COMMIT', ['apply', '--project', '.', ...DECISION], { SHIPKIT_COMMIT: 'main' }, /SHIPKIT_COMMIT "main" is not a git commit hash/],
    ['a missing --look', ['apply', '--project', '.', '--template', 'astro-site', '--surface', 'content-site'], ENV, /Missing --look/],
  ])('exits 2 for %s and writes nothing', (_, args, env, message) => {
    const project = fixtureProject({ 'README.md': 'hi\n' });

    const result = runCli(args, { cwd: project, env });

    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(message);
    expect(readTree(project)).toEqual({ 'README.md': 'hi\n' });
  });
});
