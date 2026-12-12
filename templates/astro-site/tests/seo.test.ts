import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseAnalyticsToken, parseSiteEnv } from '../src/lib/env.ts';
import site from '../src/site.config.ts';
import { fetchHtml, fetchPath } from './support/http.ts';
import { indexedPages, localeRoute, pageLocaleAndRoute } from './support/pages.ts';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const OG_LOCALE = /^[a-z]{2,3}_[A-Z]{2}$/;

function headSha(): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

describe('page head SEO metadata', () => {
  const pages = indexedPages();
  const sha = headSha();

  for (const page of pages) {
    it(`${page} emits canonical, hreflang, Open Graph, Twitter, build SHA and JSON-LD`, async () => {
      const { response, $ } = await fetchHtml(page);
      expect(response.status).toBe(200);

      const { locale, route } = pageLocaleAndRoute(page);
      const expectedCanonical = new URL(page, site.url).href;

      const canonicals = $('link[rel="canonical"]');
      expect(canonicals.length).toBe(1);
      expect(canonicals.attr('href')).toBe(expectedCanonical);

      const alternates = $('link[rel="alternate"][hreflang]')
        .toArray()
        .map((el) => [$(el).attr('hreflang'), $(el).attr('href')]);
      const expectedAlternates = [
        ...site.languages.locales.map((target) => [target.lang, new URL(localeRoute(target, route), site.url).href]),
        ['x-default', new URL(localeRoute(site.defaultLocale, route), site.url).href],
      ];
      expect(alternates).toEqual(expectedAlternates);

      const description = $('meta[name="description"]').attr('content');
      expect(description?.trim()).toBeTruthy();

      expect($('meta[property="og:type"]').attr('content')).toBe('website');
      expect($('meta[property="og:site_name"]').attr('content')).toBe(site.brand.name);
      expect($('meta[property="og:title"]').attr('content')?.trim()).toBeTruthy();
      expect($('meta[property="og:description"]').attr('content')).toBe(description);
      expect($('meta[property="og:url"]').attr('content')).toBe(expectedCanonical);

      const htmlLang = $('html').attr('lang');
      const matchedLocale = site.languages.locales.find((l) => l.lang === htmlLang);
      expect(matchedLocale).toBe(locale);

      const ogLocale = $('meta[property="og:locale"]').attr('content');
      expect(ogLocale).toMatch(OG_LOCALE);
      expect(ogLocale).toBe(matchedLocale?.ogLocale);

      const ogLocaleAlternates = $('meta[property="og:locale:alternate"]')
        .toArray()
        .map((el) => $(el).attr('content'));
      expect(ogLocaleAlternates).toEqual(
        site.languages.locales.filter((l) => l.code !== locale.code).map((l) => l.ogLocale),
      );

      const ogImage = $('meta[property="og:image"]').attr('content');
      expect(ogImage).toBe(new URL(site.brand.shareImage, site.url).href);
      const ogImageUrl = new URL(ogImage ?? '');
      expect(ogImageUrl.origin).toBe(site.url.origin);
      const imageResponse = await fetchPath(ogImageUrl.pathname);
      await imageResponse.arrayBuffer();
      expect(imageResponse.status).toBe(200);

      expect($('meta[name="twitter:card"]').attr('content')).toBe('summary_large_image');
      expect($('meta[name="twitter:title"]').attr('content')?.trim()).toBeTruthy();
      expect($('meta[name="twitter:description"]').attr('content')).toBe(description);
      expect($('meta[name="twitter:image"]').attr('content')).toBe(ogImage);

      if (sha !== undefined) {
        expect($('meta[name="build"]').attr('content')).toBe(sha);
      } else {
        expect($('meta[name="build"]').attr('content')).toBeUndefined();
      }

      const jsonLdScripts = $('script[type="application/ld+json"]');
      expect(jsonLdScripts.length).toBe(1);
      const parsed = JSON.parse(jsonLdScripts.text()) as { '@graph': Array<Record<string, unknown>> };
      const business = parsed['@graph'].find((node) => node['@type'] === site.business.type);
      expect(business).toBeDefined();
      expect(business?.name).toBe(site.brand.name);
    });
  }
});

describe('analytics beacon', () => {
  it('omits the analytics beacon from every built HTML file when PUBLIC_CF_ANALYTICS_TOKEN is unset', () => {
    const htmlFiles = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.html'));
    expect(htmlFiles.length).toBeGreaterThan(0);
    for (const file of htmlFiles) {
      const html = readFileSync(join(dist, file), 'utf8');
      expect(html).not.toContain('cloudflareinsights');
      expect(html).not.toContain('data-cf-beacon');
    }
  });

  it('parses PUBLIC_CF_ANALYTICS_TOKEN and rejects malformed values', () => {
    expect(parseAnalyticsToken(undefined)).toBeUndefined();
    expect(parseAnalyticsToken('')).toBeUndefined();
    expect(parseAnalyticsToken('0123456789abcdef0123456789abcdef')).toBe('0123456789abcdef0123456789abcdef');
    expect(() => parseAnalyticsToken('abc')).toThrow(/PUBLIC_CF_ANALYTICS_TOKEN/);
    expect(() => parseAnalyticsToken('0123456789ABCDEF0123456789ABCDEF')).toThrow(/PUBLIC_CF_ANALYTICS_TOKEN/);
  });
});

describe('environment variables', () => {
  it('parses SITE_ENV and rejects unknown values', () => {
    expect(parseSiteEnv(undefined)).toBe('production');
    expect(parseSiteEnv('')).toBe('production');
    expect(parseSiteEnv('production')).toBe('production');
    expect(parseSiteEnv('preview')).toBe('preview');
    expect(() => parseSiteEnv('staging')).toThrow(/SITE_ENV/);
  });
});
