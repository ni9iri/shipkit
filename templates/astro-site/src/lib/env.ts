const CF_ANALYTICS_TOKEN = /^[0-9a-f]{32}$/;

/** Validates a Cloudflare Web Analytics token: unset or empty disables analytics; malformed values fail the build. */
export function parseAnalyticsToken(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (!CF_ANALYTICS_TOKEN.test(value)) {
    throw new Error('PUBLIC_CF_ANALYTICS_TOKEN must be a 32-character lowercase hexadecimal string');
  }
  return value;
}

/** The validated Cloudflare Web Analytics token from `import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN`. */
export function analyticsToken(): string | undefined {
  return parseAnalyticsToken(import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN);
}
