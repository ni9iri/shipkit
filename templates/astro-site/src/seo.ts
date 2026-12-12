import type { Dictionary } from './i18n/types.ts';
import type { Locale, Site } from './lib/site.ts';

export interface AiTrainingCrawler {
  readonly userAgent: string;
  readonly operator: string;
  readonly docs: string;
}

/** AI-training crawlers blocked when `site.robots` is `'block-ai-training'`. */
export const AI_TRAINING_CRAWLERS: readonly AiTrainingCrawler[] = [
  {
    userAgent: 'GPTBot',
    operator: 'OpenAI',
    docs: 'https://platform.openai.com/docs/bots',
  },
  {
    userAgent: 'ClaudeBot',
    operator: 'Anthropic',
    docs: 'https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler',
  },
  {
    userAgent: 'Google-Extended',
    operator: 'Google',
    docs: 'https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers#google-extended',
  },
  {
    userAgent: 'Applebot-Extended',
    operator: 'Apple',
    docs: 'https://support.apple.com/en-us/119829',
  },
  {
    userAgent: 'CCBot',
    operator: 'Common Crawl',
    docs: 'https://commoncrawl.org/ccbot',
  },
  {
    userAgent: 'meta-externalagent',
    operator: 'Meta',
    docs: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/',
  },
];

export interface PageEntry {
  /** Locale-free route, such as `''` for home or `'about'`. */
  readonly route: string;
  readonly title: (site: Site, t: Dictionary) => string;
  readonly description: (t: Dictionary) => string;
}

/** Registry of indexable pages for `llms.txt`. Every built page must appear here. */
export const PAGES: readonly PageEntry[] = [
  {
    route: '',
    title: (site) => site.brand.name,
    description: (t) => t.home.description,
  },
  {
    route: 'contact',
    title: (site, t) => `${t.contact.title} · ${site.brand.name}`,
    description: (t) => t.contact.description,
  },
];

/** Built pages marked `noindex` and left out of the sitemap and `llms.txt`: the form Primitives demo. */
export const UNLISTED_PATHS: readonly string[] = ['/primitives/forms/'];

/** Absolute URL for a locale and locale-free route, always ending with `/`. */
export function pageUrl(site: Site, locale: Locale, route: string): string {
  const prefix = site.prefixedLocales.some((l) => l.code === locale.code) ? `/${locale.code}/` : '/';
  const clean = route.replace(/^\/+|\/+$/g, '');
  const path = clean === '' ? prefix : `${prefix}${clean}/`;
  return new URL(path, site.url).href;
}

export interface PageMeta {
  readonly url: string;
  readonly title: string;
  readonly description: string;
}

/** Builds the schema.org `@graph` (WebSite, business, WebPage) for an indexable page. */
export function structuredData(site: Site, locale: Locale, page: PageMeta): Record<string, unknown> {
  const shareImageUrl = new URL(site.brand.shareImage, site.url).href;
  const websiteId = `${site.url.href}#website`;
  const businessId = `${site.url.href}#business`;

  const businessNode: Record<string, unknown> = {
    '@type': site.business.type,
    '@id': businessId,
    name: site.brand.name,
    url: site.url.href,
    logo: shareImageUrl,
    image: shareImageUrl,
  };

  if (site.business.email !== undefined) {
    businessNode.email = site.business.email;
  }
  if (site.business.telephone !== undefined) {
    businessNode.telephone = site.business.telephone;
  }
  if (site.business.address !== undefined) {
    businessNode.address = {
      '@type': 'PostalAddress',
      streetAddress: site.business.address.streetAddress,
      addressLocality: site.business.address.addressLocality,
      ...(site.business.address.postalCode !== undefined ? { postalCode: site.business.address.postalCode } : {}),
      addressCountry: site.business.address.addressCountry,
    };
  }
  if (site.business.sameAs !== undefined && site.business.sameAs.length > 0) {
    businessNode.sameAs = [...site.business.sameAs];
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: site.url.href,
        name: site.brand.name,
        inLanguage: locale.lang,
        publisher: { '@id': businessId },
      },
      businessNode,
      {
        '@type': 'WebPage',
        '@id': `${page.url}#webpage`,
        url: page.url,
        name: page.title,
        description: page.description,
        inLanguage: locale.lang,
        isPartOf: { '@id': websiteId },
        about: { '@id': businessId },
      },
    ],
  };
}

export interface RobotsOptions {
  /** Disallow all crawlers (used on preview Workers so staging URLs are not indexed). */
  readonly preview?: boolean;
}

/** Renders `robots.txt` for a site. */
export function renderRobotsTxt(site: Site, options: RobotsOptions = {}): string {
  if (options.preview) {
    return 'User-agent: *\nDisallow: /\n';
  }
  const blocks = ['User-agent: *\nAllow: /'];
  if (site.robots === 'block-ai-training') {
    for (const crawler of AI_TRAINING_CRAWLERS) {
      blocks.push(`User-agent: ${crawler.userAgent}\nDisallow: /`);
    }
  }
  blocks.push(`Sitemap: ${new URL('sitemap-index.xml', site.url).href}`);
  return `${blocks.join('\n\n')}\n`;
}

/** Renders `llms.txt` for a site from the page registry and locale dictionaries. */
export function renderLlmsTxt(site: Site, getDictionary: (locale: Locale) => Dictionary): string {
  const defaultDictionary = getDictionary(site.defaultLocale);
  const sections = [`# ${site.brand.name}\n\n> ${defaultDictionary.home.description}`];

  for (const locale of site.languages.locales) {
    const t = getDictionary(locale);
    const items = PAGES.map(
      (page) => `- [${page.title(site, t)}](${pageUrl(site, locale, page.route)}): ${page.description(t)}`,
    );
    sections.push(`## ${locale.name}\n\n${items.join('\n')}`);
  }

  return `${sections.join('\n\n')}\n`;
}
