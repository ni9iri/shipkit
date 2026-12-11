import { describe, expect, it } from 'vitest';
import contract from '../brand.json';
import { type FontRole, resolveFontPreloads } from '../src/lib/brand.ts';
import { fetchHtml, fetchPath } from './support/http.ts';
import { builtPages } from './support/pages.ts';

const FONT_CDN = /fonts\.googleapis|fonts\.gstatic|use\.typekit|fonts\.bunny|cdn\.jsdelivr|unpkg\.com/i;

/** The page and every stylesheet it loads, which must all be same-origin. */
async function pageWithCss(path: string) {
  const { response, $ } = await fetchHtml(path);
  expect(response.status).toBe(200);
  let css = $('style')
    .toArray()
    .map((el) => $(el).text())
    .join('\n');
  for (const href of $('link[rel="stylesheet"]')
    .toArray()
    .map((el) => $(el).attr('href') ?? '')) {
    expect(href.startsWith('/'), `stylesheet ${href} is same-origin`).toBe(true);
    css += `\n${await (await fetchPath(href)).text()}`;
  }
  return { $, css };
}

/** The family each `@font-face` file URL in the CSS belongs to. */
function fontFaces(css: string): Map<string, string> {
  const faces = new Map<string, string>();
  for (const [face] of css.matchAll(/@font-face\s*{[^}]*}/g)) {
    const family = face.match(/font-family:\s*["']?([^;"'}]+)/)?.[1]?.trim() ?? '';
    for (const [, url] of face.matchAll(/url\(["']?([^)"']+)["']?\)/g)) faces.set(url ?? '', family);
  }
  return faces;
}

describe.each(builtPages())('fonts on %s', (path) => {
  it('are self-hosted: no font CDN, and every font file is served by the site', async () => {
    const { $, css } = await pageWithCss(path);
    expect($.html() + css).not.toMatch(FONT_CDN);
    const files = [...fontFaces(css).keys()];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(file.startsWith('/'), `${file} is same-origin`).toBe(true);
      expect((await fetchPath(file)).status, file).toBe(200);
    }
  });

  it('preload the declared font files in the Brand contract, as the @font-face rules request them', async () => {
    const { $, css } = await pageWithCss(path);
    const faces = fontFaces(css);
    const preloads = $('link[rel="preload"][as="font"]').toArray();
    const families = preloads.map((el) => {
      const href = $(el).attr('href') ?? '';
      expect($(el).attr('type')).toBe('font/woff2');
      expect($(el).attr('crossorigin'), `${href} is fetched in CORS mode, like @font-face`).toBeDefined();
      return faces.get(href);
    });
    const expectedFamilies = Object.values(contract.fonts as Record<string, FontRole>).flatMap((font) => {
      if (font.source.type === 'fontsource') {
        const count = font.source.preload ? font.source.preload.length : 1;
        return Array.from({ length: count }, () => font.family);
      }
      const files = font.source.files ?? [];
      const hasExplicit = files.some((file) => file.preload !== undefined);
      const count = hasExplicit ? files.filter((file) => file.preload === true).length : Math.min(files.length, 1);
      return Array.from({ length: count }, () => font.family);
    });
    expect(families.sort()).toEqual(expectedFamilies.sort());
    for (const el of preloads) {
      expect((await fetchPath($(el).attr('href') ?? '')).status).toBe(200);
    }
  });

  it('sets the browser theme colour from the Brand contract', async () => {
    const { $ } = await fetchHtml(path);
    expect($('meta[name="theme-color"]').attr('content')).toBe(contract.themeColor);
  });
});

describe('resolveFontPreloads', () => {
  const mockFontsource = {
    '/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2': '/_astro/inter-latin.woff2',
    '/node_modules/@fontsource-variable/inter/files/inter-vietnamese-wght-normal.woff2': '/_astro/inter-vi.woff2',
  };

  it('preloads multiple declared fontsource and self-hosted subsets', () => {
    const preloads = resolveFontPreloads(
      {
        body: {
          family: 'Inter Variable',
          source: {
            type: 'fontsource',
            package: '@fontsource-variable/inter',
            preload: ['inter-latin-wght-normal.woff2', 'inter-vietnamese-wght-normal.woff2'],
          },
        },
        heading: {
          family: 'Display',
          source: {
            type: 'self-hosted',
            files: [
              { url: '/fonts/display-latin.woff2', preload: true },
              { url: '/fonts/display-vi.woff2', preload: true },
              { url: '/fonts/display-bold.woff2', preload: false },
            ],
          },
        },
      },
      mockFontsource,
    );
    expect(preloads).toEqual([
      { role: 'body', family: 'Inter Variable', href: '/_astro/inter-latin.woff2' },
      { role: 'body', family: 'Inter Variable', href: '/_astro/inter-vi.woff2' },
      { role: 'heading', family: 'Display', href: '/fonts/display-latin.woff2' },
      { role: 'heading', family: 'Display', href: '/fonts/display-vi.woff2' },
    ]);
  });

  it('allows opting out of preloads with preload: false or preload: []', () => {
    const preloads = resolveFontPreloads(
      {
        body: {
          family: 'Inter Variable',
          source: { type: 'fontsource', package: '@fontsource-variable/inter', preload: [] },
        },
        heading: {
          family: 'Display',
          source: {
            type: 'self-hosted',
            files: [{ url: '/fonts/display.woff2', preload: false }],
          },
        },
      },
      mockFontsource,
    );
    expect(preloads).toEqual([]);
  });

  it('falls back to the default latin/first face when preload is omitted', () => {
    const preloads = resolveFontPreloads(
      {
        body: {
          family: 'Inter Variable',
          source: { type: 'fontsource', package: '@fontsource-variable/inter' },
        },
        heading: {
          family: 'Display',
          source: {
            type: 'self-hosted',
            files: [{ url: '/fonts/display-400.woff2' }, { url: '/fonts/display-700.woff2' }],
          },
        },
      },
      mockFontsource,
    );
    expect(preloads).toEqual([
      { role: 'body', family: 'Inter Variable', href: '/_astro/inter-latin.woff2' },
      { role: 'heading', family: 'Display', href: '/fonts/display-400.woff2' },
    ]);
  });

  it('throws a clear error when a declared fontsource file is unavailable', () => {
    expect(() =>
      resolveFontPreloads(
        {
          body: {
            family: 'Inter Variable',
            source: {
              type: 'fontsource',
              package: '@fontsource-variable/inter',
              preload: ['inter-latin-wght-italic.woff2'],
            },
          },
        },
        mockFontsource,
      ),
    ).toThrow(/default-weight normal \.woff2/);
  });
});
