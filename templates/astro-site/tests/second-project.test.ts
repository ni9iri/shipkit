import { cpSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { changedFiles, copyTemplate, run, template } from './support/project-copy.ts';

const fixture = join(template, 'tests/fixtures/second-project.site.config.ts');

describe('a second Project, configured only through src/site.config.ts', () => {
  const project = copyTemplate('second-project');
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  cpSync(fixture, join(project, 'src/site.config.ts'));

  it('differs from the Template in the parameter file only', () => {
    const changed = changedFiles(template, project);
    console.log(`Files edited to make the second Project: ${changed.join(', ')}`);
    expect(changed).toEqual(['src/site.config.ts']);
  });

  it('builds, typechecks and passes both wrangler dry-runs for the new brand, domain and Worker', {
    timeout: 180_000,
  }, () => {
    run(project, 'npm', ['run', 'build'], {
      PUBLIC_CF_ANALYTICS_TOKEN: '0123456789abcdef0123456789abcdef',
    });
    run(project, 'npm', ['run', 'check']);
    run(project, 'npm', ['run', 'deploy:dry-run']);

    const wrangler = readFileSync(join(project, 'wrangler.jsonc'), 'utf8');
    const html = readFileSync(join(project, 'dist/index.html'), 'utf8');
    const robots = readFileSync(join(project, 'dist/robots.txt'), 'utf8');
    expect(wrangler).toContain('"name": "northwind-atelier-preview"');
    expect(wrangler).toContain('"name": "northwind-atelier"');
    expect(wrangler).toContain('"pattern": "northwind-atelier.test"');
    expect(wrangler).toContain('"pattern": "www.northwind-atelier.test"');
    expect(html).toContain('<title>Northwind Atelier</title>');
    expect(html).toContain('<html lang="en-GB" dir="ltr">');
    expect(html).toContain('property="og:locale" content="en_GB"');
    expect(html).toContain('rel="canonical" href="https://northwind-atelier.test/"');
    expect(html).toContain('https://northwind-atelier.test/');
    expect(html).toContain('0123456789abcdef0123456789abcdef');
    expect(robots).toContain('User-agent: GPTBot\nDisallow: /');
    for (const original of ['example-studio', 'example.com', 'Example Studio']) {
      expect(wrangler).not.toContain(original);
      expect(html).not.toContain(original);
    }

    const generatedFiles = changedFiles(template, project);
    console.log(`Files that differ after the build: ${generatedFiles.join(', ')}`);
    expect(generatedFiles).toEqual(['src/site.config.ts', 'wrangler.jsonc']);

    run(project, 'npm', ['run', 'build'], { SITE_ENV: 'preview' });
    expect(readFileSync(join(project, 'dist/robots.txt'), 'utf8')).toBe('User-agent: *\nDisallow: /\n');
  });
});
