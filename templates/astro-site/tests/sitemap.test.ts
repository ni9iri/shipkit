import * as cheerio from 'cheerio';
import { describe, expect, it } from 'vitest';
import { defineSite } from '../src/lib/site.ts';
import { AI_TRAINING_CRAWLERS, renderRobotsTxt } from '../src/seo.ts';
import site from '../src/site.config.ts';
import { fetchPath } from './support/http.ts';
import { indexedPages, localeRoute, noindexPages, pageLocaleAndRoute } from './support/pages.ts';

describe('sitemap, robots.txt and llms.txt', () => {
  const pages = indexedPages();

  it('serves robots.txt with the sitemap URL and policy matching site.config', async () => {
    const response = await fetchPath('/robots.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const body = await response.text();
    expect(body).toContain(`Sitemap: ${new URL('sitemap-index.xml', site.url).href}`);
    if (site.robots === 'default') {
      for (const crawler of AI_TRAINING_CRAWLERS) {
        expect(body).not.toContain(crawler.userAgent);
      }
    }
  });

  it('serves sitemap-index.xml pointing to sitemap files covering every built page with hreflang alternates', async () => {
    const indexResponse = await fetchPath('/sitemap-index.xml');
    expect(indexResponse.status).toBe(200);
    expect(indexResponse.headers.get('content-type')).toContain('xml');
    const $index = cheerio.load(await indexResponse.text(), { xml: true });
    const sitemapLocs = $index('sitemap > loc')
      .toArray()
      .map((el) => $index(el).text().trim());
    expect(sitemapLocs.length).toBeGreaterThan(0);

    const locs: string[] = [];
    for (const sitemapLoc of sitemapLocs) {
      const sitemapUrl = new URL(sitemapLoc);
      expect(sitemapUrl.origin).toBe(site.url.origin);
      const response = await fetchPath(sitemapUrl.pathname);
      expect(response.status).toBe(200);
      const $map = cheerio.load(await response.text(), { xml: true });
      for (const urlEl of $map('url').toArray()) {
        const loc = $map(urlEl).children('loc').text().trim();
        locs.push(loc);

        const pathname = new URL(loc).pathname;
        const { route } = pageLocaleAndRoute(pathname);
        const links = $map(urlEl)
          .find('xhtml\\:link')
          .toArray()
          .map((link) => [$map(link).attr('hreflang'), $map(link).attr('href')])
          .sort(([a], [b]) => (a ?? '').localeCompare(b ?? ''));
        const expectedLinks = [
          ...site.languages.locales.map((target) => [target.lang, new URL(localeRoute(target, route), site.url).href]),
          ['x-default', new URL(localeRoute(site.defaultLocale, route), site.url).href],
        ].sort(([a], [b]) => (a ?? '').localeCompare(b ?? ''));
        expect(links).toEqual(expectedLinks);
      }
    }

    expect(locs.sort()).toEqual(pages.map((page) => new URL(page, site.url).href).sort());
  });

  it('serves llms.txt linking every built page', async () => {
    const response = await fetchPath('/llms.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const body = await response.text();
    for (const page of pages) {
      expect(body).toContain(`(${new URL(page, site.url).href})`);
    }
  });

  it('leaves every noindex page out of the sitemap and llms.txt', async () => {
    const unlisted = noindexPages();
    expect(unlisted).toContain('/primitives/forms/');
    const sitemaps = await Promise.all(
      ['/sitemap-index.xml', '/sitemap-0.xml', '/llms.txt'].map(async (path) => (await fetchPath(path)).text()),
    );
    for (const page of unlisted) {
      for (const body of sitemaps) expect(body).not.toContain(new URL(page, site.url).href);
    }
  });
});

describe('renderRobotsTxt', () => {
  const base = {
    brand: { name: 'Example Studio', shareImage: '/share.png' },
    domain: 'example.com',
    worker: 'example-studio',
    business: { type: 'Organization' },
    languages: {
      defaultLocale: 'en',
      prefixDefaultLocale: false,
      locales: [{ code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr' as const, name: 'English' }],
    },
    contact: { channels: { email: { address: 'hello@example.com' } }, order: ['email' as const] },
  };

  it('adds a Disallow group for every AI training crawler when robots is block-ai-training', () => {
    const body = renderRobotsTxt(defineSite({ ...base, robots: 'block-ai-training' }));
    for (const crawler of AI_TRAINING_CRAWLERS) {
      expect(body).toContain(`User-agent: ${crawler.userAgent}\nDisallow: /`);
    }
    expect(body).toContain('Sitemap: https://example.com/sitemap-index.xml');
  });

  it('omits AI training crawler blocks when robots is default', () => {
    const body = renderRobotsTxt(defineSite({ ...base, robots: 'default' }));
    for (const crawler of AI_TRAINING_CRAWLERS) {
      expect(body).not.toContain(crawler.userAgent);
    }
    expect(body).toContain('User-agent: *\nAllow: /');
  });

  it('disallows all crawlers and omits Sitemap on preview builds regardless of robots policy', () => {
    for (const robots of ['default', 'block-ai-training'] as const) {
      const body = renderRobotsTxt(defineSite({ ...base, robots }), { preview: true });
      expect(body).toBe('User-agent: *\nDisallow: /\n');
    }
  });
});
