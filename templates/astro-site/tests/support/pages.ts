import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../../src/lib/site.ts';
import site from '../../src/site.config.ts';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

/** A path no page is built at. Requests for it get the 404 page. */
export const UNKNOWN_PATH = '/this-page-does-not-exist/';

/** The URL path of every page in dist/, such as `/` and `/about/`, without the 404 pages. */
export function builtPages(): string[] {
  return readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html') && !/(^|\/)404\.html$/.test(file))
    .map((file) => `/${file.replace(/index\.html$/, '')}`)
    .sort();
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
