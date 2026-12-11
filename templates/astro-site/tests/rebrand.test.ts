import { cpSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { changedFiles, copyTemplate, run, template } from './support/project-copy.ts';

const SWAPS = {
  'brand.json': 'tests/fixtures/rebrand/brand.json',
  'src/styles/brand.css': 'tests/fixtures/rebrand/brand.css',
  'src/site.config.ts': 'tests/fixtures/second-project.site.config.ts',
} as const;

describe('a re-brand: a second Brand contract and contact config, with no component edits', () => {
  const project = copyTemplate('rebrand');
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  for (const [target, source] of Object.entries(SWAPS)) cpSync(join(template, source), join(project, target));

  it('differs from the Template in the contract, its generated tokens and the parameter file only', () => {
    expect(changedFiles(template, project)).toEqual(Object.keys(SWAPS).sort());
  });

  it('builds pages that take the new tokens, fonts, theme colour and contact order', {
    timeout: 240_000,
  }, () => {
    run(project, 'npm', ['run', 'build']);
    run(project, 'npm', ['run', 'check']);

    const html = readFileSync(join(project, 'dist/index.html'), 'utf8');
    expect(html).toContain('<meta name="theme-color" content="#9a3412">');
    const css = readdirSync(join(project, 'dist/_astro'))
      .filter((file) => file.endsWith('.css'))
      .map((file) => readFileSync(join(project, 'dist/_astro', file), 'utf8'))
      .join('\n');
    expect(css).toContain('--color-primary:#9a3412');
    expect(`${html}${css}`).not.toContain('#1d4ed8');

    run(project, 'npx', [
      'vitest',
      'run',
      'tests/brand.test.ts',
      'tests/fonts.test.ts',
      'tests/contact-channels.test.ts',
    ]);
  });
});
