import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogMarkdown, fixtureProject } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

const ASTRO_CLIENT_SITE = ['decide', '--template', 'astro-site', '--surface', 'content-site', '--look', 'client'];

const STAGESHOW = (status: string) =>
  `| Stageshow | skill | ${status} | Faux UI visuals. | https://example.com/stageshow | MIT | 2026-11-21 |`;

describe('decide for an Astro content site with a client look', () => {
  it('prints the Template tokens and primitives decision with its reason', () => {
    const result = runCli(ASTRO_CLIENT_SITE);

    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/stack\s+astro-site tokens and primitives/);
    expect(result.stdout).toMatch(/adapter\s+tailwind-theme/);
    expect(result.stdout).toMatch(/catalog entries\s+Stageshow/);
    expect(result.stdout).toMatch(/^Reason: .*Stageshow \(adopted\).*Adapter: tailwind-theme\./m);
  });

  it('prints the same decision as JSON with --json', () => {
    const result = runCli([...ASTRO_CLIENT_SITE, '--json']);

    expect(result.code).toBe(0);
    const decision = JSON.parse(result.stdout);
    expect(decision.surfaces).toEqual([
      {
        surface: 'content-site',
        stack: 'astro-site tokens and primitives',
        adapter: 'tailwind-theme',
        catalogEntries: ['Stageshow'],
      },
    ]);
    expect(decision.reason).toContain('Stageshow (adopted)');
    expect(decision.reason).toContain('Adapter: tailwind-theme');
  });

  it('reads the Catalog given with --catalog', () => {
    const project = fixtureProject({ 'catalog.md': catalogMarkdown([STAGESHOW('adopted')]) });

    const result = runCli([...ASTRO_CLIENT_SITE, '--catalog', join(project, 'catalog.md'), '--json']);

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).surfaces[0].catalogEntries).toEqual(['Stageshow']);
  });

  it('refuses a Catalog entry that is not adopted', () => {
    const project = fixtureProject({ 'catalog.md': catalogMarkdown([STAGESHOW('watch')]) });

    const result = runCli([...ASTRO_CLIENT_SITE, '--catalog', join(project, 'catalog.md')]);

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('"Stageshow", which is watch in the Catalog');
  });

  it('rejects a malformed Catalog, naming the line and field', () => {
    const project = fixtureProject({ 'catalog.md': catalogMarkdown([STAGESHOW('beta')]) });

    const result = runCli([...ASTRO_CLIENT_SITE, '--catalog', join(project, 'catalog.md')]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('line 5 (Stageshow): unknown status "beta"');
  });
});

describe('decide usage errors', () => {
  it.each([
    ['a missing --template', ['decide', '--surface', 'content-site', '--look', 'client'], /Missing --template\. Allowed values: astro-site, nextjs-app, none\./],
    ['an unknown --surface', ['decide', '--template', 'astro-site', '--surface', 'blog', '--look', 'client'], /Unknown --surface "blog"\. Allowed values: content-site, app, server-rendered\./],
    ['a missing --look', ['decide', '--template', 'astro-site', '--surface', 'content-site'], /Missing --look\. Allowed values: client, own-brand, internal\./],
    ['an unknown --admin', [...ASTRO_CLIENT_SITE, '--admin', 'huge'], /Unknown --admin "huge"\. Allowed values: none, small, large\./],
    ['an --allow-trial that is not a trial entry', [...ASTRO_CLIENT_SITE, '--allow-trial', 'DaisyUI'], /Unknown --allow-trial "DaisyUI"\. Allowed values \(trial entries in the Catalog\): Astryx\./],
    ['an unknown option', [...ASTRO_CLIENT_SITE, '--colour', 'red'], /Unknown option '--colour'/],
    ['a malformed --today', [...ASTRO_CLIENT_SITE, '--today', '2026-02-30'], /--today "2026-02-30" is not a YYYY-MM-DD date/],
    ['a repeated --template', [...ASTRO_CLIENT_SITE, '--template', 'nextjs-app'], /--template was given more than once/],
    ['a repeated --today', [...ASTRO_CLIENT_SITE, '--today', '2026-12-01', '--today=2026-12-02'], /--today was given more than once/],
    ['a missing --catalog file', [...ASTRO_CLIENT_SITE, '--catalog', 'no-such-catalog.md'], /--catalog: cannot read no-such-catalog\.md/],
    ['an unknown command', ['choose'], /Unknown command "choose"/],
    ['no command', [], /Missing command/],
  ])('exits 2 for %s', (_, args, message) => {
    const result = runCli(args);

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(message);
  });
});
