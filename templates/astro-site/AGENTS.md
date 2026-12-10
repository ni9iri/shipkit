# Agent guide

This is a static Astro site, deployed as Cloudflare Workers static assets. It was started from the ShipKit Astro site Template. Read `GLOSSARY.md` before naming anything, and `docs/adr/` before changing hosting or domains.

## The parameter file

`src/site.config.ts` holds everything that differs between Projects: the brand name, the domain, the Worker name and the analytics setting. Change those values there and nowhere else. `defineSite` in `src/lib/site.ts` rejects malformed values when the config loads.

`wrangler.jsonc` is generated from the parameter file. `npm run build` regenerates it. Never edit it by hand: `npm run check` fails when the committed copy is out of date.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server. |
| `npm run build` | Regenerates `wrangler.jsonc`, then builds the site into `dist/`. |
| `npm run check` | Checks `wrangler.jsonc` is current, then runs `astro check` (types). |
| `npm test` | Vitest. Needs a build first: the header test reads `dist/_headers`. |
| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker and for `--env production`. Needs no credentials. |

## Proving a change works

Run what CI runs, in this order, and paste the output into the PR:

```sh
npm ci
npm run check
npm run build
npm test
npm run deploy:dry-run
```

A change to `public/_headers` must keep `tests/headers.test.ts` passing. A change to the parameter file's shape must keep `tests/second-project.test.ts` passing: it copies the site, swaps only `src/site.config.ts` for `tests/fixtures/second-project.site.config.ts`, and builds and dry-runs the copy.

Deploys run only from GitHub Actions. See `docs/deploy.md`.

## Agent skills

### Issue tracker

Issues live in this Project's GitHub repository, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root and `docs/adr/` for ADRs. See `docs/agents/domain.md`.
