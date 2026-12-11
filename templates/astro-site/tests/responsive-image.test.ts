import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { IMAGE_LAYOUTS, layoutSizes, layoutWidths } from '../src/lib/image-layout.ts';
import { fetchHtml } from './support/http.ts';
import { copyTemplate } from './support/project-copy.ts';

const frame = { maxWidth: 1024, gutter: 24 };

describe('image layout', () => {
  it('sizes a full-width image by the viewport until the frame stops growing', () => {
    expect(layoutSizes(IMAGE_LAYOUTS.hero, frame)).toBe('(min-width: 1072px) 1024px, calc(100vw - 48px)');
  });

  it('sizes a card by its column count at each breakpoint, less the gutters between columns', () => {
    expect(layoutSizes(IMAGE_LAYOUTS.card, frame)).toBe(
      '(min-width: 1072px) 326px, (min-width: 1024px) calc((100vw - 96px) / 3), (min-width: 768px) calc((100vw - 72px) / 2), calc(100vw - 48px)',
    );
  });

  it('offers widths for common screens up to 2x, smaller for cards than for heroes', () => {
    const hero = layoutWidths(IMAGE_LAYOUTS.hero, frame);
    const card = layoutWidths(IMAGE_LAYOUTS.card, frame);
    expect(hero.at(-1)).toBe(2560);
    expect(card.at(-1)).toBeLessThan(hero.at(-1) as number);
    expect(card).toEqual([...card].sort((a, b) => a - b));
  });

  it('renders on the home page with those sizes and an alt', async () => {
    const { $ } = await fetchHtml('/');
    const img = $('picture img').first();
    expect(img.attr('alt')?.trim()).not.toBe('');
    expect(img.attr('sizes')).toMatch(/^\(min-width: \d+px\) \d+px, calc\(100vw - \d+px\)$/);
    expect($('picture source[type="image/avif"]').attr('sizes')).toBe(img.attr('sizes'));
  });
});

describe('ResponsiveImage without alt', () => {
  const project = copyTemplate('no-alt');
  afterAll(() => rmSync(project, { recursive: true, force: true }));

  it('fails the build', { timeout: 120_000 }, () => {
    const home = join(project, 'src/views/Home.astro');
    const source = readFileSync(home, 'utf8');
    const withoutAlt = source.replace(/ alt=\{[^}]+\}/, '');
    expect(withoutAlt).not.toBe(source);
    writeFileSync(home, withoutAlt);

    let failure: { status: number; stdout: string; stderr: string } | undefined;
    try {
      execFileSync('npx', ['astro', 'build'], { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      failure = error as { status: number; stdout: string; stderr: string };
    }
    expect(failure?.status).toBe(1);
    expect(`${failure?.stdout}${failure?.stderr}`).toContain('alt text is required');
  });
});
