# Astro small admin add-on

An opt-in Layer for the astro-site Template: `--admin small`, at most three admin screens inside the site, deployed as the same Worker (`layers/design-kit/src/rules.ts`). `/admin/` renders on the Worker behind Cloudflare Access, with its data in Cloudflare D1. Every public page stays prerendered, and the base Template stays static assets with no Worker script; a Project takes the Worker only when it applies an add-on.

- **Access check.** `src/middleware.ts` gates every `/admin` request. It verifies the `Cf-Access-Jwt-Assertion` token with WebCrypto: RS256 against the team's keys at `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`, the issuer, the audience (the application's AUD tag), `exp` and `nbf`. It caches the keys for an hour and fetches them once more for an unknown key id, at most every 30 seconds. With no AUD tag, or keys it can't fetch, it refuses (503); any failed check is a 403. It trusts no other header for who is signed in.
- **Dev sign-in.** Under `astro dev`, a request to a loopback host is signed in as `dev-bypass@localhost`. The middleware reaches that code only through `__ADMIN_DEV_SIGN_IN__`, which `src/lib/admin/integration.ts` sets from Astro's command: `true` for `astro dev`, `false` for every build, so the bundler drops it. (Not `import.meta.env.DEV`: Vite sets that in a build too when `NODE_ENV` is `development` or `test`.) The Project's `tests/admin-route.test.ts` checks the built Worker holds none of it, and that it refuses a token-less request from `127.0.0.1`.
- **CSRF.** A request that isn't GET or HEAD must carry the site's own `Origin`.
- **D1.** A `DB` binding per Worker and a `migrations/` folder for `wrangler d1 migrations`. Queries live in `src/lib/admin/` and bind every value; a test fails on a query built from strings.
- **Screens.** Notes (`/admin/`, list and add) and one note (`/admin/notes/<id>/`, edit and delete), built with the form Primitives (`src/components/form/`). With the inquiry form add-on, a third: inquiries (`/admin/inquiries/`). Every screen is `noindex`, sent with `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`, and left out of the sitemap and `llms.txt`.

## Apply it

```sh
node layers/astro-admin/bin/apply.ts <project-dir>
```

It copies `files/` into the Project, writes the next-numbered ADR (`docs/adr/<n>-small-admin.md`), applies the edits below, regenerates `wrangler.jsonc`, then runs `npm install`. It checks every edit, and that none of its new files exists yet (such as a Project's own `src/middleware.ts`), before changing anything, so a Project that drifted fails with every problem named and is left as it was. It refuses a Project that already has the admin.

Then follow the Project's `docs/deploy.md`, "Small admin", for the one-time Cloudflare setup below.

### With the inquiry form

Apply the two add-ons in either order. Whichever runs second adds the connection, checked with the rest of its change: a migration for the `inquiries` table (the next number in `migrations/`), the files in `with-forms/` (`src/lib/admin/inquiries.ts`, the inquiries screen and `tests/admin-inquiries.test.ts`), `store: inquiryStore(env)` in `src/pages/api/inquiry.astro`, and the screen in the admin's navigation. `handleInquiry` calls `store` with each verified inquiry before it emails it, so an email failure loses nothing; a Worker without its `DB` binding answers the form with "unavailable" and sends no email. The two orders give the same Project but for the ADR numbers and the order of the docs' sections; `tests/apply.test.ts` checks that.

## What it changes

New files (`files/`): `src/middleware.ts`; `src/admin.config.ts`, the settings; `src/admin-env.d.ts`, the types for `cloudflare:workers` and `Astro.locals.admin`; `src/lib/admin/` (`access.ts` the token check, `guard.ts` the gate, `integration.ts` the dev sign-in switch, `config.ts`, `database.ts`, `notes.ts`, `nav.ts`); `src/components/admin/` (`AdminLayout.astro`, `NoteForm.astro`); `src/pages/admin/`; `migrations/0001_notes.sql`; and `tests/admin-access.test.ts`, `tests/admin-notes.test.ts`, `tests/admin-route.test.ts` with `tests/support/access-token.ts` and `tests/support/local-d1.ts`.

Edits, all in `edits()` in `src/apply.ts`, after the Worker switch below:

| File | Edit |
| --- | --- |
| `scripts/wrangler-config.ts` (and so `wrangler.jsonc`) | each Worker's `vars` (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`) and `d1_databases` from `src/admin.config.ts`; `run_worker_first` gains `/admin` and `/admin/*` |
| `astro.config.ts` | the `smallAdmin()` integration; `/admin` out of the sitemap |
| `package.json` | `db:migrate:local` |
| `.github/workflows/deploy.yml`, `preview.yml` | `wrangler d1 migrations apply DB --remote` before each deploy |
| `docs/deploy.md`, `AGENTS.md` | the setup below and a post-deploy check; the admin's place in the Project and the new command |

### The Worker switch (`layers/astro-worker`)

Both this add-on and `layers/astro-forms` need the Project on the Cloudflare adapter. `layers/astro-worker/src/worker.ts` holds that switch and the edit machinery both use; whichever add-on runs first makes the switch:

- `@astrojs/cloudflare` with `imageService: 'compile'` and `session: false`; `build.client: './'` and `build.server: '../dist-worker/'`, so `dist/` stays static assets only;
- `run_worker_first` in the generator, kept sorted, so each add-on adds its paths in any order;
- `deploy.yml` builds with `CLOUDFLARE_ENV=production` and deploys without `--env`; `deploy:dry-run` builds and dry-runs both Workers;
- `biome.json`, `tsconfig.json`, `.gitignore` ignore `wrangler.jsonc`, `dist-worker/` and `.dev.vars`; `AGENTS.md` and `docs/deploy.md` describe the Worker.

## One-time Cloudflare setup

The Project's `docs/deploy.md` carries these steps; in short:

1. **D1.** `npx wrangler d1 create <worker>-admin` and `npx wrangler d1 create <worker>-preview-admin`; put each name and id in `src/admin.config.ts`. Give the deploy token D1 Edit, since the workflows apply migrations with `wrangler d1 migrations apply DB --remote --env production` (or `--env=""` for the preview database). Locally, `npm run db:migrate:local`. A new migration is `npx wrangler d1 migrations create DB <name>`; keep each additive across one deploy, because it runs before the code that needs it.
2. **Access application.** In Zero Trust → Access → Applications, a self-hosted application for `<domain>/admin` and `www.<domain>/admin`, with an Allow policy for the site's owners (emails or an email list) and one sign-in method (one-time PIN needs no identity provider). Copy its AUD tag into `access.aud.production`, and the team domain, `https://<team>.cloudflareaccess.com`, into `access.teamDomain`.
3. **Previews.** On the preview Worker, Settings → Domains & Routes → Enable Cloudflare Access for `workers.dev` and Preview URLs; copy the AUD tag the dialog shows into `access.aud.preview`.

None of these values is a secret: `npm run wrangler:config` writes them into `wrangler.jsonc` per Worker (`vars` and `d1_databases` don't inherit into `env.production`, so each is set for both). Until a Worker's AUD tag is set, its `/admin/` answers 503 to everyone.

## Wiring `bootstrap init --admin small`

`bootstrap init` accepts `--admin small` but exits 2 with "not available yet" (`refuseUnbuiltOptIns` in `layers/bootstrap/src/commands/init.ts`). Wiring it is one step, shaped like `--forms`:

- In `layers/bootstrap/src/templates.ts`, give `Template` an optional `admin?: (project: Project) => void`, and give astro-site one that runs `applyAdmin(project.dir)` (turning an `ApplyError` into a `CheckError` prefixed `--admin small:`), then `npm install --no-audit --no-fund` in the Project.
- In `init.ts`, drop the refusal and its help note, refuse `--admin small` for a Template without `admin`, and call `template.admin?.(project)` after `template.forms?.(project)` and before the design kit; the add-ons work in either order. `--admin small` also becomes a design kit flag there, as the refusal's comment says.
- Add an init test that an `--admin small` Project has `src/admin.config.ts`, and an e2e case that one runs `npm ci && npm run verify`.

## Proving it works

```sh
cd layers/astro-admin && npm ci && npm run typecheck && npm test
```

`tests/apply.test.ts` checks the add-on changes exactly the files it lists, writes both Workers' D1 binding and Access settings, numbers its ADR, fails cleanly on a drifted Template or a clashing file, and connects to the inquiry form in either order. `tests/project.test.ts` copies the Template as `bootstrap init` would, applies the add-on through the CLI and runs the copy's whole `npm run verify`, then checks the production build's Worker config and the local migrations; then it does the same for a copy with the inquiry form applied first. The copies' own tests cover the token checks with a generated RSA key pair and a stub of the certs endpoint, the queries on a local D1 (`wrangler dev`), and the gate on the built Worker. It needs the Playwright browser and network access for `npm install`. `.github/workflows/astro-admin.yml` runs it on every change to this Layer, `layers/astro-worker`, `layers/astro-forms` or the Template.
