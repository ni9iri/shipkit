import { type Contact, checkContact } from './contact-channels.ts';

/** `block-ai-training` adds a Disallow group for the AI-training crawlers in `AI_TRAINING_CRAWLERS`. */
export type RobotsPolicy = 'default' | 'block-ai-training';

export interface BusinessAddress {
  readonly streetAddress: string;
  readonly addressLocality: string;
  readonly postalCode?: string;
  readonly addressCountry: string;
}

/** schema.org facts for the business node in every page's JSON-LD. */
export interface Business {
  readonly type: string;
  readonly email?: string;
  readonly telephone?: string;
  readonly address?: BusinessAddress;
  readonly sameAs?: readonly string[];
}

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
  readonly brand: {
    readonly name: string;
    /** Site-root path of the 1200x630 PNG share image, such as `/share.png`. */
    readonly shareImage: string;
  };
  readonly domain: string;
  readonly worker: string;
  readonly robots: RobotsPolicy;
  readonly business: Business;
  readonly languages: Languages;
  /** The contact channels and their order per locale, rendered by `ContactLinks.astro`. */
  readonly contact: Contact;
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
const SHARE_IMAGE = /^\/\S+$/;
const SCHEMA_TYPE = /^[A-Z][A-Za-z]+$/;
const COUNTRY_CODE = /^[A-Z]{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkBusiness(business: Business): void {
  if (!SCHEMA_TYPE.test(business.type)) {
    throw new Error(`site.config: business.type "${business.type}" must be a PascalCase schema.org type`);
  }
  if (business.email !== undefined && !EMAIL.test(business.email)) {
    throw new Error(`site.config: business.email "${business.email}" is not a valid email address`);
  }
  if (business.telephone !== undefined && business.telephone.trim() === '') {
    throw new Error('site.config: business.telephone is empty');
  }
  if (business.address !== undefined) {
    if (business.address.streetAddress.trim() === '') {
      throw new Error('site.config: business.address.streetAddress is empty');
    }
    if (business.address.addressLocality.trim() === '') {
      throw new Error('site.config: business.address.addressLocality is empty');
    }
    if (business.address.postalCode !== undefined && business.address.postalCode.trim() === '') {
      throw new Error('site.config: business.address.postalCode is empty');
    }
    if (!COUNTRY_CODE.test(business.address.addressCountry)) {
      throw new Error(
        `site.config: business.address.addressCountry "${business.address.addressCountry}" must be an ISO 3166-1 alpha-2 code`,
      );
    }
  }
  if (business.sameAs !== undefined) {
    for (const entry of business.sameAs) {
      let parsed: URL;
      try {
        parsed = new URL(entry);
      } catch {
        throw new Error(`site.config: business.sameAs "${entry}" must be an absolute https URL`);
      }
      if (parsed.protocol !== 'https:') {
        throw new Error(`site.config: business.sameAs "${entry}" must be an absolute https URL`);
      }
    }
  }
}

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
  if (!SHARE_IMAGE.test(params.brand.shareImage)) {
    throw new Error(`site.config: brand.shareImage "${params.brand.shareImage}" must start with "/"`);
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
  if (params.robots !== 'default' && params.robots !== 'block-ai-training') {
    throw new Error(`site.config: robots "${String(params.robots)}" must be "default" or "block-ai-training"`);
  }
  checkBusiness(params.business);
  checkContact(
    params.contact,
    params.languages.locales.map((locale) => locale.code),
  );
  return {
    ...params,
    ...parseLanguages(params.languages),
    url: new URL(`https://${params.domain}`),
    previewWorker: `${params.worker}${PREVIEW_SUFFIX}`,
  };
}
