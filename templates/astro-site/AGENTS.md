# Agent guide

This is a static Astro site, deployed as Cloudflare Workers static assets. It was started from the ShipKit Astro site Template. Read `GLOSSARY.md` before naming anything, and `docs/adr/` before changing hosting or domains.

## The parameter file

`src/site.config.ts` holds everything that differs between Projects: the brand name and share image (`brand.shareImage`, a site-root path to a 1200×630 PNG such as `public/share.png`), the domain, the Worker name, the `robots` policy, the `business` structured-data facts, the languages, and the contact channels with their order per locale. Change those values there and nowhere else.

The brand's look lives in the Brand contract, `brand.json`. `src/styles/brand.css` is generated from it by the ShipKit design kit (see the UI stack section below and the README's Brand section). Components take every colour, radius, font family and spacing from the token utilities it defines; `tests/tokens.test.ts` fails on a hard-coded one. `defineSite` in `src/lib/site.ts` rejects malformed values when the config loads.

## Environment and analytics

`PUBLIC_CF_ANALYTICS_TOKEN` (documented in `.env.example`) is optional. When unset or empty, no analytics beacon is emitted. When set, `parseAnalyticsToken` in `src/lib/env.ts` requires a 32-character lowercase hex string and fails the build otherwise. Only `.github/workflows/deploy.yml` passes `vars.PUBLIC_CF_ANALYTICS_TOKEN`; previews and CI run without it.

## Head, SEO and crawl

`BaseLayout.astro` emits canonical, `hreflang` (every locale plus `x-default`), Open Graph, Twitter cards, JSON-LD (`JsonLd.astro` + `structuredData` in `src/seo.ts`), `<link rel="sitemap">`, and `<meta name="build">` (the git `HEAD` SHA when built in a git checkout). `noindex` pages (such as the per-locale 404s) omit all indexing metadata.

`src/pages/robots.txt.ts` and `src/pages/llms.txt.ts` are prerendered from `src/seo.ts`. Add every new indexable page to `PAGES` in `src/seo.ts` so `llms.txt` stays in sync (`tests/sitemap.test.ts` fails otherwise). A built page that is not indexed, such as the form Primitives demo at `/primitives/forms/`, renders `BaseLayout` with `noindex` and goes in `UNLISTED_PATHS` instead, which keeps it out of the sitemap.

Setting `robots: 'block-ai-training'` adds a `Disallow: /` group for each crawler in `AI_TRAINING_CRAWLERS` (`src/seo.ts`): `GPTBot` (OpenAI), `ClaudeBot` (Anthropic), `Google-Extended` (Google), `Applebot-Extended` (Apple), `CCBot` (Common Crawl), and `meta-externalagent` (Meta).

## Languages

`languages` in the parameter file lists the locales, each with its URL code, `lang`, OG locale, text direction (`ltr` or `rtl`) and native name, plus the default locale and the prefix policy. With `prefixDefaultLocale: false` the default locale is served at `/` and every other locale at `/<code>/`.

To add a language, add one entry to `languages.locales` and one dictionary, `src/i18n/dictionaries/<code>.ts`, with the same keys as the default locale's. Its pages, language switch entry and 404 page follow with no other edits. `npm run check:i18n` fails when a locale has no dictionary or a dictionary's keys differ from the default locale's. Pages live in `src/views/`; the files in `src/pages/` only pick the locale. A new route goes in `src/pages/[...locale]/` with `getStaticPaths = everyLocaleStaticPaths`, which builds it for every locale; only home and 404 use `src/pages/` plus `src/pages/[locale]/`. Per-language line heights are `:lang()` rules in `src/styles/global.css`.

`wrangler.jsonc` is generated from the parameter file. `npm run build` regenerates it. Never edit it by hand: `npm run check` fails when the committed copy is out of date.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server. |
| `npm run build` | Regenerates `wrangler.jsonc`, then builds the site into `dist/`. |
| `npm run check` | Checks `wrangler.jsonc` is current, runs `check:i18n` (dictionary key parity), then `astro check` (types). |
| `npm run lint` | Biome lint and format check. `npm run format` applies the fixes. |
| `npm test` | Vitest: unit tests, and HTTP tests against `wrangler dev` serving `dist/` as Workers would. Needs a build first. |
| `npm run test:e2e` | Playwright on `dist/`: smoke with a console-error collector, axe, rendered links. Needs a build first. |
| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker and for `--env production`. Needs no credentials. |
| `npm run verify` | All of the above in CI order: check, lint, build, test, test:e2e, deploy:dry-run. |

The first time on a machine, install the browser: `npx playwright install chromium`.

`npm ci` installs a Husky pre-commit hook that runs Biome on the staged files. Its pre-push hook hands over to a global `core.hooksPath` pre-push hook when one is set.

## Proving a change works

CI installs the browser and runs `npm run verify`, with no other checks. Run it yourself and paste the output into the PR:

```sh
npm ci
npm run verify
```

HTTP tests live in `tests/`, one file per concern, and use `tests/support/http.ts` against the preview server that `tests/support/global-setup.ts` starts. Browser checks live in `e2e/`. Both read the list of pages from `dist/` through `tests/support/pages.ts`, so a new page is covered without editing a test.

A change to `public/_headers` must keep `tests/headers.test.ts` passing. Head metadata and JSON-LD escaping are covered by `tests/seo.test.ts` and `tests/json-ld.test.ts`; sitemap, `robots.txt` and `llms.txt` are covered by `tests/sitemap.test.ts`. A change to the parameter file's shape must keep `tests/second-project.test.ts` passing: it copies the site, swaps only `src/site.config.ts` for `tests/fixtures/second-project.site.config.ts`, and builds and dry-runs the copy. `tests/second-locale.test.ts` copies the site, adds a right-to-left locale through one config entry and `tests/fixtures/ar.dictionary.ts`, and runs the locale, 404, link, SEO, sitemap and browser checks on the copy. `tests/rebrand.test.ts` swaps in a second Brand contract, its generated `brand.css` and the second Project's contact config, checks no other file changed, and runs the brand, font and contact tests on the copy. `e2e/header-menu.spec.ts` drives the mobile menu from the keyboard. Forms use the Primitives in `src/components/form/` (see the README's Forms section); `tests/form-primitives.test.ts` checks their markup and `e2e/form-primitives.spec.ts` drives them from the keyboard and runs axe in light, dark and right-to-left.

Deploys run only from GitHub Actions. See `docs/deploy.md`.

## Agent skills

### Issue tracker

Issues live in this Project's GitHub repository, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root and `docs/adr/` for ADRs. See `docs/agents/domain.md`.

<!-- BEGIN:shipkit-ui -->

## UI stack

The ShipKit design kit writes this section and `design-kit apply` replaces it. The decision and its reason are in [UI ADR 0002](docs/adr/0002-ui-stack.md).

- **content-site**: astro-site tokens and primitives. Tokens: `src/styles/brand.css`, generated from the Brand contract by the `tailwind-theme` Adapter. Change the contract and run `design-kit apply --redesign`; edits to the file are overwritten.

Build UI with these tools, and read their docs before using one:

- [Stageshow](https://github.com/benjitaylor/skills/tree/main/stageshow) (skill): Faux product UI for marketing visuals: hero and feature-card stills and cursor demos, rendered in a separate React sandbox into static images or video (do not add React to an Astro site).

Add no other UI library. Changing the stack takes `design-kit apply --redesign`, which writes a new UI ADR.

<!-- END:shipkit-ui -->
