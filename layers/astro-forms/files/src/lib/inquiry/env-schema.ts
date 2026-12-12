import { envField } from 'astro/config';

/**
 * The inquiry form's variables, for `env.schema` in `astro.config.ts`. The site key is public and
 * inlined into the prerendered form at build time. The rest are Worker secrets, read per request;
 * they are optional here so that a missing one makes the form answer "not set up" instead of
 * failing the whole route. See `.env.example` and `docs/deploy.md`.
 */
export const inquiryEnvSchema = {
  TURNSTILE_SITE_KEY: envField.string({ context: 'client', access: 'public', min: 1 }),
  TURNSTILE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
  RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
  INQUIRY_TO_EMAIL: envField.string({ context: 'server', access: 'secret', optional: true }),
  INQUIRY_FROM_EMAIL: envField.string({ context: 'server', access: 'secret', optional: true }),
};
