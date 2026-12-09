import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { changedFiles, copyTemplate, run, template } from './support/project-copy.ts';

// The two edits the Template promises are enough to add a language: one entry in the parameter
// file's locale list, and one dictionary file. The new locale is right-to-left.
const ENTRY = "{ code: 'ar', lang: 'ar', ogLocale: 'ar_SA', dir: 'rtl', name: 'العربية' }";
const DICTIONARY = 'src/i18n/dictionaries/ar.ts';
const LOCALE_TESTS = [
  'tests/locales.test.ts',
  'tests/not-found.test.ts',
  'tests/links.test.ts',
  'tests/seo.test.ts',
  'tests/sitemap.test.ts',
];

function addLocaleEntry(config: string): string {
  const added = config.replace(/(locales: \[[\s\S]*?\})(,?\s*\])/, `$1, ${ENTRY}$2`);
  if (added === config) throw new Error('no locales list found in src/site.config.ts');
  return added;
}

describe('a second locale, added through one config entry and one dictionary file', () => {
  const project = copyTemplate('second-locale');
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  const configPath = join(project, 'src/site.config.ts');
  const config = addLocaleEntry(readFileSync(configPath, 'utf8'));
  writeFileSync(configPath, config);
  cpSync(join(template, 'tests/fixtures/ar.dictionary.ts'), join(project, DICTIONARY));

  it('differs from the Template in those two files only', () => {
    const changed = changedFiles(template, project);
    console.log(`Files edited to add the locale: ${changed.join(', ')}`);
    expect(changed).toEqual([DICTIONARY, 'src/site.config.ts']);
  });

  it('builds its home page, 404 page and switcher, right to left, and passes the HTTP and browser checks', {
    timeout: 240_000,
  }, () => {
    run(project, 'npm', ['run', 'build']);
    run(project, 'npm', ['run', 'check']);

    const home = readFileSync(join(project, 'dist/ar/index.html'), 'utf8');
    const notFound = readFileSync(join(project, 'dist/ar/404.html'), 'utf8');
    console.log(`dist/ar/index.html: ${home.match(/<html[^>]*>/)?.[0]}`);
    console.log(`dist/ar/404.html: ${notFound.match(/<html[^>]*>/)?.[0]}`);
    expect(home).toContain('<html lang="ar" dir="rtl">');
    expect(notFound).toContain('<html lang="ar" dir="rtl">');

    run(project, 'npx', ['vitest', 'run', ...LOCALE_TESTS]);
    run(project, 'npx', ['playwright', 'test']);
  });

  it('serves every locale under a prefix when the prefix policy says so', { timeout: 120_000 }, () => {
    writeFileSync(configPath, config.replace('prefixDefaultLocale: false', 'prefixDefaultLocale: true'));
    try {
      run(project, 'npm', ['run', 'build']);
      expect(readFileSync(join(project, 'dist/en/index.html'), 'utf8')).toContain('<html lang="en" dir="ltr">');
      expect(readFileSync(join(project, 'dist/index.html'), 'utf8')).toContain('url=/en/');
      run(project, 'npx', [
        'vitest',
        'run',
        'tests/locales.test.ts',
        'tests/not-found.test.ts',
        'tests/seo.test.ts',
        'tests/sitemap.test.ts',
      ]);
    } finally {
      writeFileSync(configPath, config);
    }
  });

  it('fails `npm run check`, and so verify, when the new dictionary misses a key', () => {
    const dictionaryPath = join(project, DICTIONARY);
    const dictionary = readFileSync(dictionaryPath, 'utf8');
    writeFileSync(dictionaryPath, dictionary.replace(/^\s*body: .*\n/m, ''));
    try {
      let failure: { status: number; stderr: string } | undefined;
      try {
        execFileSync('npm', ['run', 'check'], { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (error) {
        failure = error as { status: number; stderr: string };
      }
      console.log(`npm run check exited ${failure?.status}:\n${failure?.stderr}`);
      expect(failure?.status).toBe(1);
      expect(failure?.stderr).toContain('ar.ts is missing keys that en.ts has: notFound.body');
    } finally {
      writeFileSync(dictionaryPath, dictionary);
    }
  });
});
