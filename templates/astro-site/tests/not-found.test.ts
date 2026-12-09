import { describe, expect, it } from 'vitest';
import site from '../src/site.config.ts';
import { fetchHtml } from './support/http.ts';
import { localeHome, UNKNOWN_PATH } from './support/pages.ts';

describe('unknown URLs', () => {
  for (const path of [UNKNOWN_PATH, '/nope', '/a/b/c/']) {
    it(`${path} returns the 404 page with a link home`, async () => {
      const { response, $ } = await fetchHtml(path);
      expect(response.status).toBe(404);
      expect($('h1').text().trim()).not.toBe('');
      expect($(`main a[href="${localeHome(site.defaultLocale)}"]`).length).toBe(1);
    });
  }

  it('keeps the 404 page out of search indexes', async () => {
    const { $ } = await fetchHtml(UNKNOWN_PATH);
    expect($('meta[name="robots"]').attr('content')).toBe('noindex');
    expect($('link[rel="canonical"]').length).toBe(0);
  });
});
