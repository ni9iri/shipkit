import { describe, expect, it } from 'vitest';
import site from '../src/site.config.ts';
import { fetchHtml } from './support/http.ts';
import { localeHome, localeRoute, UNKNOWN_PATH } from './support/pages.ts';

const { locales } = site.languages;

describe.each(locales)('locale $code', (locale) => {
  const home = localeHome(locale);
  const unknown = `${home}${UNKNOWN_PATH.slice(1)}`;

  it(`serves its home page at ${home} with its lang and text direction`, async () => {
    const { response, $ } = await fetchHtml(home);
    expect(response.status).toBe(200);
    expect($('html').attr('lang')).toBe(locale.lang);
    expect($('html').attr('dir')).toBe(locale.dir);
  });

  it(`answers ${unknown} with its own 404 page`, async () => {
    const { response, $ } = await fetchHtml(unknown);
    expect(response.status).toBe(404);
    expect($('html').attr('lang')).toBe(locale.lang);
    expect($('html').attr('dir')).toBe(locale.dir);
    expect($('meta[name="robots"]').attr('content')).toBe('noindex');
    expect($(`main a[href="${home}"]`).length).toBe(1);
  });

  it.runIf(locales.length > 1)(
    'links to every locale from the language switch, preserving the current route',
    async () => {
      const cases = [
        { path: home, targetRoute: '' },
        { path: localeRoute(locale, 'contact'), targetRoute: 'contact' },
        { path: unknown, targetRoute: '' },
      ];
      for (const { path, targetRoute } of cases) {
        const { $ } = await fetchHtml(path);
        const links = $('nav a[hreflang]')
          .toArray()
          .map((a) => ({ href: $(a).attr('href'), lang: $(a).attr('lang'), current: $(a).attr('aria-current') }));
        expect(links).toEqual(
          locales.map((other) => ({
            href: localeRoute(other, targetRoute),
            lang: other.lang,
            current: other === locale ? 'true' : undefined,
          })),
        );
      }
    },
  );
});
