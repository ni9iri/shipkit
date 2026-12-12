# {{number}}. Inquiry form on one Worker route

Status: accepted. Amends [ADR 0001](0001-hosting-and-ownership.md), which deployed static assets with no Worker script.

## Context

The site needs a spam-protected inquiry form. A static site can't verify a Turnstile token or hold an email API key, so something has to run on a server. Moving the whole site to on-demand rendering would give up what ADR 0001 chose static assets for: every page served from Cloudflare's cache, with nothing to break at request time.

## Decision

- The Project uses the `@astrojs/cloudflare` adapter with `output: 'static'`. Every page stays prerendered; only `src/pages/api/inquiry.astro` sets `prerender = false` and runs on the Worker. Static assets are served before the Worker runs, so pages never touch it.
- `POST /api/inquiry` validates the fields, verifies the Turnstile token with Siteverify, and sends the inquiry to `INQUIRY_TO_EMAIL` through Resend's HTTP API. It stores nothing and needs no binding.
- It answers with the contact page rendered around the form's new state, so the form works without JavaScript. With JavaScript it posts with `fetch` and swaps in the same markup.
- Spam protection is Turnstile plus a honeypot field. There is no rate limit in code: every submission already costs a solved challenge and a single-use token, and a zone rate-limiting rule on `/api/inquiry` can be added without a deploy (see `docs/deploy.md`).
- The build chooses the Worker it targets: `CLOUDFLARE_ENV=production` builds `env.production`. `wrangler deploy` then deploys the built config, and ignores `--env`.

## Consequences

- The secrets `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY` and `INQUIRY_TO_EMAIL` live on each Worker; `TURNSTILE_SITE_KEY` is a build variable. A Worker without its secrets serves the site and answers the form with "not working right now".
- Visitors without JavaScript can't pass Turnstile, so the form tells them to use the contact channels instead.
- The Worker's response carries the page security headers itself, because `public/_headers` covers static assets only.
- A later store, such as D1 for a small admin, plugs into `store` in `handleInquiry` (`src/lib/inquiry/handle.ts`) and runs before the email.
