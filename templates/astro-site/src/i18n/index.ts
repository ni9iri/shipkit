import type { Locale } from '../lib/site.ts';
import site from '../site.config.ts';
import type { Dictionary } from './types.ts';

export type { Dictionary } from './types.ts';

const dictionaries = import.meta.glob<Dictionary>('./dictionaries/*.ts', { eager: true, import: 'default' });

/** The dictionary for a locale from the parameter file. A missing file is a build error. */
export function useTranslations(locale: Locale): Dictionary {
  const dictionary = dictionaries[`./dictionaries/${locale.code}.ts`];
  if (dictionary === undefined) {
    throw new Error(`No dictionary for locale "${locale.code}": add src/i18n/dictionaries/${locale.code}.ts`);
  }
  return dictionary;
}

/** `getStaticPaths` for `src/pages/[locale]/`: one page per prefixed locale. */
export function localizedStaticPaths() {
  return site.prefixedLocales.map((locale) => ({ params: { locale: locale.code }, props: { locale } }));
}

/**
 * `getStaticPaths` for `src/pages/[...locale]/`: one page per locale, the default locale's at the
 * site root unless it is prefixed. Use it for every route except home and 404.
 */
export function everyLocaleStaticPaths() {
  return site.languages.locales.map((locale) => ({
    params: { locale: site.prefixedLocales.includes(locale) ? locale.code : undefined },
    props: { locale },
  }));
}

/** The parameter file's locale for `Astro.currentLocale`: the default locale for a page outside every prefix. */
export function localeFor(code: string | undefined): Locale {
  return site.languages.locales.find((locale) => locale.code === code) ?? site.defaultLocale;
}
