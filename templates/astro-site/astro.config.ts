import { rename, rmdir } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';
import { defineConfig } from 'astro/config';
import site from './src/site.config.ts';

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
  integrations: [localeNotFoundPages],
});
