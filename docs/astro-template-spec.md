# Astro site Template: spec draft

Status: draft, 2026-11-16. Nothing is built. Source: a read-only comparison of four shipped Astro sites (two client sites, two brand sites) on `origin/main`. Terms follow `GLOSSARY.md`.

Site labels: **Site A** to **Site D** are the four source sites (two client sites, two brand sites). The mapping to repositories is kept privately by the Operator.

## Decision needed first

The four sites split two and two: Site B and Site C deploy as Cloudflare Workers static assets; Site A and Site D deploy to Cloudflare Pages. The Template needs one target. This draft assumes **Workers static assets**, following Site C, which has the only CI-gated deploy and a preview/production environment split.

**Decided at triage (2026-11-20):** Workers static assets. See #2.

All four are `output: static` on Astro 7.3.8 with Tailwind 4, so version drift does not block extraction.

## Layers

### 1. Design kit

- **Keep**: Site C's token and type-style structure in one `global.css` `@theme`, with its header comment mapping tokens to utilities; Site C `Section.astro`; Site D `Link.astro` and `Button.astro`; Site B `ResponsiveImage.astro` with `image-layout.ts` (the only one that derives `sizes` from layout); Site A's alt-required guard; Fontsource with preload (Site C) by default and Site D's subset recipe for Vietnamese; Site B's `:lang()` line-height rules.
- **Diverged today**: four button systems, three image pipelines, four font-loading methods.
- **Missing everywhere**: spacing tokens, a documented token contract a new brand fills in, working dark mode, form-control styles, an icon strategy, RTL.

### 2. Architecture

- **Keep**: Site D's i18n routing (`astro.config.ts` i18n block, `src/i18n/`, `pages/[locale]/` sharing `src/views/`, `LanguageSwitch.astro`), the only one where adding a language is two edits; Site D's head, `JsonLd.astro` (escapes `<`), `seo.ts`, sitemap config and robots endpoint; Site C's env-driven analytics token and build-SHA meta; Site B's per-locale 404 build hook; Site D's single contact config with its check; Site A's contact-channel module with Site B's prefilled WhatsApp message; Site C's content collection as the example; Site B's i18n key-parity check.
- **Diverged today**: SEO plumbing, sitemap, robots, llms.txt and the locale path helper were each written three or four ways.
- **Missing everywhere**: a working form path (spam protection, failure handling, destination), a consent and analytics policy, CSP, env schema validation.

### 3. Deployment

- **Keep**: Site C `wrangler.jsonc` shape (top level without routes for previews, `env.production` for domains); Site C's deploy workflow gated on CI success; Site D's header set (nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy, HSTS) with immutable caching for `/_astro/*`; Site A's deploy runbook as the skeleton; a domain and hosting ownership statement as the first ADR.
- **Missing everywhere**: automatic PR preview deploys, a staging environment, a rollback note, one www policy, one pinned wrangler version.

### 4. Quality

- **Keep**: Site C's HTTP test harness against `astro preview` with its seo, sitemap, links, fonts and not-found tests; Site B's axe a11y and crawl-hygiene specs; Site B's Biome config and pre-commit hook; the Playwright smoke with a console-error collector (it exists three times).
- **Missing everywhere**: one `verify` script that runs everything CI runs, a security-header test, a performance budget, dependency update automation.

### 5. Agent workflow

- **Keep**: the `docs/agents/` set (issue tracker, triage labels, domain docs), already byte-identical in three repos; `AGENTS.md` with `CLAUDE.md` as an include; a glossary in the `GLOSSARY.md` format; Site C's README structure for a cold-start agent.
- **Missing everywhere**: a documented way for an agent to prove a change works, and an ADR recording the hosting choice.

## File tree

```
templates/astro-site/
  AGENTS.md  CLAUDE.md  GLOSSARY.md  README.md
  docs/adr/0001-hosting-and-ownership.md
  docs/agents/{domain,issue-tracker,triage-labels}.md
  docs/deploy.md
  astro.config.ts  wrangler.jsonc  biome.json  tsconfig.json
  .env.example  .gitignore  .husky/pre-commit
  .github/workflows/{ci,deploy,preview}.yml
  public/{_headers,favicon.svg,site.webmanifest}
  src/site.config.ts
  src/i18n/{index,types,en}.ts
  src/lib/{contact-channels,image-layout}.ts
  src/seo.ts  src/content.config.ts
  src/styles/global.css
  src/components/{BaseLayout,JsonLd,Link,Button,LanguageSwitch,Section,ResponsiveImage,Header,Footer}.astro
  src/views/{Home,Contact,Legal}.astro
  src/pages/{index,contact,privacy,404}.astro
  src/pages/[locale]/{index,contact,privacy}.astro
  src/pages/{robots.txt,llms.txt}.ts
  scripts/{check-i18n-keys.ts,check-copy.mjs}
  tests/support/{preview-server,http,global-setup}.ts
  tests/{seo,sitemap,links,fonts,not-found,headers}.test.ts
  e2e/{smoke,a11y,crawl-hygiene}.spec.ts
  playwright.config.ts  vitest.config.ts
```

## Parameters per Project

- **Brand**: name, legal name, color tokens, fonts, radii, theme color, favicon, share image.
- **Domain**: site URL, apex and www policy, Worker name, routes, Cloudflare account.
- **Languages**: locale list, default locale, prefix policy, `lang` and OG locale per language, text direction.
- **Contact**: channels and their order per locale, booking URL, email, phone.
- **Forms**: none, or recipient, sender and spam-check keys.
- **Analytics**: token, or off.
- **Robots**: default, or block AI training crawlers.
- **Structured data**: business type and facts.
- **Issue tracker**: GitHub repo or local markdown.

Left out on purpose: PWA and native app shells, and copy rules specific to one brand.

## Next Project fit

The next client build fits the core (static Astro on Cloudflare, content as files, developer-owned hosting). It needs these beyond the Template: an RTL language, content published as JSON, a request form with no payment, a cross-origin agent widget, PR preview deploys, and a holding-page mode.

## Extraction order

1. Template skeleton with deployment and agent layers (M)
2. Head, SEO and crawl module (M)
3. Quality harness (M)
4. i18n core, including text direction (M)
5. Design kit primitives and contact channels (L)

## Second Template

The Next.js paid-access code stays as a second Template. It is not ready for a paid product: the Stripe webhook has no event idempotency, access is one flag per user with one Stripe customer id, delayed payments and disputes are unhandled, and there are no tests or deployment story. No extraction work is planned for it yet.
