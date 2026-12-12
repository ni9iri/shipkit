/**
 * The `/*` headers from `public/_headers`. Cloudflare applies that file to static assets only, so
 * the Worker route sets them itself. `tests/inquiry-route.test.ts` fails when the two drift apart.
 */
export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Strict-Transport-Security': 'max-age=31536000',
};
