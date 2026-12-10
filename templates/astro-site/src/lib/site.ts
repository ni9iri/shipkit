export type Analytics = { readonly provider: 'off' } | { readonly provider: 'cloudflare'; readonly token: string };

/** One language the site is published in. */
export interface Locale {
  /** The URL segment, such as `en` or `pt-br`, and the name of its dictionary file in `src/i18n/dictionaries/`. */
  readonly code: string;
  /** The BCP 47 tag for `<html lang>`, such as `en` or `pt-BR`. */
  readonly lang: string;
  /** The Open Graph locale, such as `en_US`. */
  readonly ogLocale: string;
  readonly dir: 'ltr' | 'rtl';
  /** The language's name in that language, as the language switch shows it. */
  readonly name: string;
}

export interface Languages {
  readonly defaultLocale: string;
  /** false: the default locale is served at `/`, the others at `/<code>/`. true: every locale gets a prefix. */
  readonly prefixDefaultLocale: boolean;
  readonly locales: readonly Locale[];
}

export interface SiteParams {
  readonly brand: { readonly name: string };
  readonly domain: string;
  readonly worker: string;
  readonly analytics: Analytics;
  readonly languages: Languages;
}

export interface Site extends SiteParams {
  readonly url: URL;
  readonly previewWorker: string;
  readonly defaultLocale: Locale;
  /** The locales served under a `/<code>/` prefix, built from `src/pages/[locale]/`. */
  readonly prefixedLocales: readonly Locale[];
}

const HOSTNAME = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;
const PREVIEW_SUFFIX = '-preview';
const WORKER_NAME = new RegExp(`^(?!-)[a-z0-9-]{1,${63 - PREVIEW_SUFFIX.length}}(?<!-)$`);
const LOCALE_CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/;
const OG_LOCALE = /^[a-z]{2,3}_[A-Z]{2}$/;

function checkLocale(locale: Locale): void {
  if (!LOCALE_CODE.test(locale.code)) {
    throw new Error(`site.config: locale code "${locale.code}" must be a lowercase language tag, such as en or pt-br`);
  }
  let canonical: string[] = [];
  try {
    canonical = Intl.getCanonicalLocales(locale.lang);
  } catch {}
  if (canonical[0] !== locale.lang) {
    throw new Error(`site.config: locale "${locale.code}" lang "${locale.lang}" must be a canonical BCP 47 tag`);
  }
  if (!OG_LOCALE.test(locale.ogLocale)) {
    throw new Error(`site.config: locale "${locale.code}" ogLocale "${locale.ogLocale}" must look like en_US`);
  }
  if (locale.dir !== 'ltr' && locale.dir !== 'rtl') {
    throw new Error(`site.config: locale "${locale.code}" dir must be ltr or rtl`);
  }
  if (locale.name.trim() === '') {
    throw new Error(`site.config: locale "${locale.code}" name is empty`);
  }
}

function parseLanguages(languages: Languages): Pick<Site, 'defaultLocale' | 'prefixedLocales'> {
  const codes = languages.locales.map((locale) => locale.code);
  const duplicate = codes.find((code, index) => codes.indexOf(code) !== index);
  if (duplicate !== undefined) {
    throw new Error(`site.config: locale "${duplicate}" is listed twice`);
  }
  languages.locales.forEach(checkLocale);
  const defaultLocale = languages.locales.find((locale) => locale.code === languages.defaultLocale);
  if (defaultLocale === undefined) {
    throw new Error(`site.config: defaultLocale "${languages.defaultLocale}" is not in locales`);
  }
  return {
    defaultLocale,
    prefixedLocales: languages.locales.filter((locale) => languages.prefixDefaultLocale || locale !== defaultLocale),
  };
}

export function defineSite(params: SiteParams): Site {
  if (params.brand.name.trim() === '') {
    throw new Error('site.config: brand.name is empty');
  }
  if (!HOSTNAME.test(params.domain) || params.domain.startsWith('www.')) {
    throw new Error(
      `site.config: domain "${params.domain}" must be a bare lowercase apex hostname, such as example.com`,
    );
  }
  if (!WORKER_NAME.test(params.worker)) {
    throw new Error(
      `site.config: worker "${params.worker}" must be lowercase letters, digits and inner hyphens, at most ${63 - PREVIEW_SUFFIX.length} characters`,
    );
  }
  if (params.analytics.provider === 'cloudflare' && !/^[0-9a-f]{32}$/.test(params.analytics.token)) {
    throw new Error('site.config: analytics.token must be the 32-character Cloudflare Web Analytics token');
  }
  return {
    ...params,
    ...parseLanguages(params.languages),
    url: new URL(`https://${params.domain}`),
    previewWorker: `${params.worker}${PREVIEW_SUFFIX}`,
  };
}
