import { execFileSync } from 'node:child_process';
import { rename, rmdir } from 'node:fs/promises';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import type { AstroIntegration } from 'astro';
import { defineConfig } from 'astro/config';
import { UNLISTED_PATHS } from './src/seo.ts';
import site from './src/site.config.ts';

function gitSha(): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

const buildSha = gitSha();

/**
 * Workers' `404-page` handling serves the nearest 404.html up the path, but Astro builds
 * `src/pages/[locale]/404.astro` as `<code>/404/index.html`. Move each one to `<code>/404.html`
 * so `/<code>/missing/` gets that locale's 404 page.
 */
const localeNotFoundPages: AstroIntegration = {
  name: 'locale-404-pages',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      for (const { code } of site.prefixedLocales) {
        await rename(new URL(`${code}/404/index.html`, dir), new URL(`${code}/404.html`, dir));
        await rmdir(new URL(`${code}/404/`, dir));
      }
    },
  },
};

export default defineConfig({
  site: site.url.href,
  output: 'static',
  build: {
    format: 'directory',
  },
  i18n: {
    defaultLocale: site.defaultLocale.code,
    locales: site.languages.locales.map((locale) => locale.code),
    routing: {
      prefixDefaultLocale: site.languages.prefixDefaultLocale,
      redirectToDefaultLocale: site.languages.prefixDefaultLocale,
    },
  },
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: site.defaultLocale.code,
        locales: Object.fromEntries(site.languages.locales.map((locale) => [locale.code, locale.lang])),
      },
      filter: (page) => {
        const { pathname } = new URL(page);
        if (/\/404\/?$/.test(pathname) || UNLISTED_PATHS.includes(pathname)) return false;
        if (site.languages.prefixDefaultLocale && pathname === '/') return false;
        return true;
      },
      serialize: (item) => {
        const links =
          item.links && item.links.length > 0 ? [...item.links] : [{ lang: site.defaultLocale.lang, url: item.url }];
        const defaultLink = links.find((link) => link.lang === site.defaultLocale.lang);
        if (defaultLink && !links.some((link) => link.lang === 'x-default')) {
          links.push({ lang: 'x-default', url: defaultLink.url });
        }
        item.links = links;
        return item;
      },
    }),
    localeNotFoundPages,
  ],
  vite: {
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.BUILD_SHA': JSON.stringify(buildSha ?? ''),
    },
  },
});
