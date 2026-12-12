import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../../src/lib/site.ts';
import site from '../../src/site.config.ts';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

/** A path no page is built at. Requests for it get the 404 page. */
export const UNKNOWN_PATH = '/this-page-does-not-exist/';

/** The URL path of every page in dist/, such as `/` and `/about/`, without the 404 pages or root redirect. */
export function builtPages(): string[] {
  return readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html') && !/(^|\/)404\.html$/.test(file))
    .map((file) => `/${file.replace(/index\.html$/, '')}`)
    .filter((path) => !(site.languages.prefixDefaultLocale && path === '/'))
    .sort();
}

const NOINDEX = /<meta name="robots" content="noindex"/;

/** The built pages search engines may index: every built page that is not `noindex`. */
export function indexedPages(): string[] {
  return builtPages().filter((path) => !NOINDEX.test(readFileSync(`${dist}${path.slice(1)}index.html`, 'utf8')));
}

/** The built pages marked `noindex`, such as the form Primitives demo. */
export function noindexPages(): string[] {
  const indexed = new Set(indexedPages());
  return builtPages().filter((path) => !indexed.has(path));
}

/**
 * The path an href or src points at on this site, or undefined when it leaves the site.
 * Links to the production origin (`site.url`) count as internal: they must exist in the build.
 */
export function internalPath(ref: string, pageUrl: URL): string | undefined {
  if (ref.startsWith('#')) return undefined;
  const url = new URL(ref, pageUrl);
  if (url.origin !== pageUrl.origin && url.origin !== site.url.origin) return undefined;
  return url.pathname + url.search;
}

/** The path of a locale's home page: `/` for an unprefixed default locale, else `/<code>/`. */
export function localeHome(locale: Locale): string {
  return site.prefixedLocales.includes(locale) ? `/${locale.code}/` : '/';
}

/** The path of a locale-free route under a locale, always ending with `/`. */
export function localeRoute(locale: Locale, route: string): string {
  const clean = route.replace(/^\/+|\/+$/g, '');
  return clean === '' ? localeHome(locale) : `${localeHome(locale)}${clean}/`;
}

/** Extracts the locale and locale-free route from a built page path (such as `/` or `/ar/about/`). */
export function pageLocaleAndRoute(page: string): { locale: Locale; route: string } {
  for (const locale of site.prefixedLocales) {
    const prefix = `/${locale.code}/`;
    if (page === prefix || page.startsWith(prefix)) {
      return { locale, route: page.slice(prefix.length).replace(/\/$/, '') };
    }
  }
  return { locale: site.defaultLocale, route: page.slice(1).replace(/\/$/, '') };
}
