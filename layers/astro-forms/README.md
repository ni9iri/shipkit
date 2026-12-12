# Astro forms add-on

An opt-in Layer for the astro-site Template: a spam-protected inquiry form on the contact page, posting to one Cloudflare Worker route, `POST /api/inquiry`. Every page stays prerendered. The base Template stays static assets with no Worker script (its ADR 0001); a Project takes the Worker only when it applies this add-on or the small admin (`layers/astro-admin`).

The route validates the fields, checks a honeypot, verifies the Turnstile token with Siteverify, and emails the inquiry through Resend's HTTP API. On its own it stores nothing and needs no binding; with the small admin it also keeps each inquiry in D1. It answers with the contact page rendered around the result, so the form works without JavaScript; with JavaScript it posts with `fetch` and swaps in the same markup, and loads Turnstile only when the visitor first reaches the form.

## Apply it

```sh
node layers/astro-forms/bin/apply.ts <project-dir>
```

It copies `files/` into the Project, writes the next-numbered ADR (`docs/adr/<n>-inquiry-form-worker.md`), applies the edits below, regenerates `wrangler.jsonc`, then runs `npm install` to add `@astrojs/cloudflare` to the lockfile. It checks every edit, and that none of its new files exists yet, before changing anything, so a Template that drifted fails with every problem named and leaves the Project as it was.

Then set the variables in `.env.example` and `docs/deploy.md`: `TURNSTILE_SITE_KEY` (build), `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `INQUIRY_TO_EMAIL` and optionally `INQUIRY_FROM_EMAIL` (Worker secrets).

## What it changes

New files (`files/`): `src/pages/api/inquiry.astro`, `src/components/InquiryForm.astro`, `src/lib/inquiry/` (fields, Turnstile, Resend, the handler, the env schema, the page headers), `tests/inquiry.test.ts` (handler, with Siteverify and Resend stubbed), `tests/inquiry-route.test.ts` (the route on `wrangler dev`) and `e2e/inquiry.spec.ts` (with and without JavaScript).

First, when no add-on has done so yet, the Worker switch it shares with the small admin (`workerEdits()` in `layers/astro-worker/src/worker.ts`):

| File | Edit |
| --- | --- |
| `astro.config.ts` | `@astrojs/cloudflare` with `imageService: 'compile'` and `session: false`; `build.client: './'` and `build.server: '../dist-worker/'`, so `dist/` stays static assets only |
| `package.json` | the adapter dependency; `deploy:dry-run` builds and dry-runs both Workers |
| `biome.json`, `tsconfig.json`, `.gitignore` | ignore the generated `wrangler.jsonc` and `dist-worker/`; ignore `.dev.vars` |
| `.github/workflows/deploy.yml` | production builds with `CLOUDFLARE_ENV=production` and deploys without `--env` |
| `docs/deploy.md`, `AGENTS.md` | the Worker, and the new `deploy:dry-run` |

The adapter builds one Worker config per build. `CLOUDFLARE_ENV=production` picks `env.production`; `wrangler deploy` then uses the built config and ignores `--env`, which is why `deploy.yml` changes.

Then the form's own edits, all in `edits()` in `src/apply.ts`:

| File | Edit |
| --- | --- |
| `astro.config.ts` | the env schema, and `/api/` out of the sitemap |
| `scripts/wrangler-config.ts`, `wrangler.jsonc` | `/api/*` in `run_worker_first`: static assets answer a browser's form post (a navigation request) with a 405 otherwise |
| `.env.example`, `docs/deploy.md`, `AGENTS.md` | the variables, with Turnstile's test keys for local dev; setup and secrets; the form's place in the Project |
| `src/i18n/types.ts`, `src/i18n/dictionaries/en.ts` | the form's copy, under `inquiry` |
| `src/views/Contact.astro` | renders `InquiryForm`, and takes the state `/api/inquiry` passes |
| `.github/workflows/ci.yml`, `preview.yml`, `deploy.yml` | `TURNSTILE_SITE_KEY` for each build |

## `bootstrap init --forms`

`bootstrap init --template astro-site --forms` (`layers/bootstrap`) runs `applyForms` on the stamped Project after its seed, then `npm install` to update the lockfile, all before the design kit writes the UI ADR. The forms ADR therefore takes 0002 and the UI ADR 0003. A drifted Template or a failed install leaves `--dir` untouched. The edits anchor on Template text that the astro-site seed steps don't touch.

## With the small admin

`handleInquiry` (`src/lib/inquiry/handle.ts`) takes an optional `store`, called with each verified inquiry before the email is sent. The small admin (`layers/astro-admin`) plugs its D1 insert in there, in `src/pages/api/inquiry.astro`, and lists the inquiries at `/admin/inquiries/`. Apply the two in either order: whichever runs second adds that connection (`inquiriesChange` in `layers/astro-admin/src/apply.ts`) as part of its own checked change. `tests/inquiry-route.test.ts` allows the admin's on-demand routes besides `api/inquiry.astro`.

## Proving it works

```sh
cd layers/astro-forms && npm ci && npm run typecheck && npm test
```

`tests/apply.test.ts` checks the add-on changes exactly the files it lists, numbers its ADR, and fails cleanly on a drifted Template. `tests/project.test.ts` copies the Template as `bootstrap init` would (without its Template-only proofs), applies the add-on through the CLI, and runs the copy's whole `npm run verify`; then it checks that only a `CLOUDFLARE_ENV=production` build targets the production Worker, and that a build without `TURNSTILE_SITE_KEY` fails. It needs the Playwright browser and network access for `npm install`. `.github/workflows/astro-forms.yml` runs it on every change to this Layer or the Template.
