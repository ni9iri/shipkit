const CF_ANALYTICS_TOKEN = /^[0-9a-f]{32}$/;

/** Validates a Cloudflare Web Analytics token: unset or empty disables analytics; malformed values fail the build. */
export function parseAnalyticsToken(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (!CF_ANALYTICS_TOKEN.test(value)) {
    throw new Error('PUBLIC_CF_ANALYTICS_TOKEN must be a 32-character lowercase hexadecimal string');
  }
  return value;
}

export type SiteEnv = 'production' | 'preview';

/** Validates `SITE_ENV`: unset, empty, or `'production'` builds production robots; `'preview'` disallows crawling. */
export function parseSiteEnv(value: string | undefined): SiteEnv {
  if (value === undefined || value === '' || value === 'production') return 'production';
  if (value === 'preview') return 'preview';
  throw new Error(`SITE_ENV must be "production" or "preview", got ${JSON.stringify(value)}`);
}

/** The validated build target from `import.meta.env.SITE_ENV`. */
export function siteEnv(): SiteEnv {
  return parseSiteEnv(import.meta.env.SITE_ENV);
}

/** The validated Cloudflare Web Analytics token from `import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN`. */
export function analyticsToken(): string | undefined {
  return parseAnalyticsToken(import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN);
}
