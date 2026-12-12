# {{number}}. Small admin behind Cloudflare Access, with D1

Status: accepted. Amends [ADR 0001](0001-hosting-and-ownership.md), which deployed static assets with no Worker script.

## Context

The site needs a few admin screens (`--admin small`: three at most) to keep data the owners edit, such as notes or the inquiry form's submissions. A separate admin app would be a second deploy, a second domain and a second login to run. The site is already on Cloudflare, and Cloudflare Access can put a login in front of any path on the zone.

## Decision

- The admin lives in the same Worker, under `/admin/`. Its pages set `prerender = false` and run on the Worker; every public page stays prerendered. `run_worker_first` sends `/admin` and `/admin/*` to the Worker before static assets.
- Cloudflare Access does the login. The Worker trusts no request on that: `src/middleware.ts` verifies the `Cf-Access-Jwt-Assertion` token's RS256 signature against the team's published keys (cached for an hour, fetched again for an unknown key id), its issuer, its audience (the application's AUD tag), `exp` and `nbf`. With no AUD tag, or keys it can't fetch, it refuses. No other header counts as an identity.
- A request that changes something must carry the site's own `Origin`.
- `astro dev` signs a localhost request in as `dev-bypass@localhost`. The check is `__ADMIN_DEV_SIGN_IN__`, which the admin's integration sets from Astro's command: `false` for every build, whatever `NODE_ENV` says (unlike `import.meta.env.DEV`), so a deployed Worker holds no bypass; a test checks the built Worker.
- Data lives in D1, one database per Worker, with its schema in `migrations/`. The deploy workflows apply migrations before deploying. Every query binds its values.
- The admin's settings are identifiers, not secrets, so they live in `src/admin.config.ts` and the generated `wrangler.jsonc`.

## Consequences

- Each Worker needs an Access application and a D1 database; `docs/deploy.md` lists the one-time setup. Until its AUD tag is set, a Worker's `/admin/` answers 503.
- The API token needs D1 Edit, for the migrations.
- Migrations must stay additive across one deploy, because they run before the new code goes live.
- The admin pages are `noindex`, sent with `X-Robots-Tag: noindex` and `Cache-Control: no-store`, and left out of the sitemap and `llms.txt`.
