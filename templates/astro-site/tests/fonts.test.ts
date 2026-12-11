import { describe, expect, it } from 'vitest';
import contract from '../brand.json';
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

  it('preload one face of each font role in the Brand contract, as the @font-face rules request it', async () => {
    const { $, css } = await pageWithCss(path);
    const faces = fontFaces(css);
    const preloads = $('link[rel="preload"][as="font"]').toArray();
    const families = preloads.map((el) => {
      const href = $(el).attr('href') ?? '';
      expect($(el).attr('type')).toBe('font/woff2');
      expect($(el).attr('crossorigin'), `${href} is fetched in CORS mode, like @font-face`).toBeDefined();
      return faces.get(href);
    });
    expect(families.sort()).toEqual(
      Object.values(contract.fonts)
        .map((font) => font.family)
        .sort(),
    );
    for (const el of preloads) {
      expect((await fetchPath($(el).attr('href') ?? '')).status).toBe(200);
    }
  });

  it('sets the browser theme colour from the Brand contract', async () => {
    const { $ } = await fetchHtml(path);
    expect($('meta[name="theme-color"]').attr('content')).toBe(contract.themeColor);
  });
});
