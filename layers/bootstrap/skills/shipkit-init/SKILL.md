---
name: shipkit-init
description: Starts a new Project from a ShipKit Template with ShipKit's bootstrap CLI, which copies the Template without its template-only proofs, seeds the Project's name and config, runs the design kit, and can create the GitHub repository with its triage labels. Use when starting, creating, scaffolding or bootstrapping a new website, site or web app from ShipKit, or when asked to stamp the Astro site or Next.js app Template into a folder.
---

# shipkit-init

Bootstrap is a ShipKit Layer. This skill drives its CLI; the CLI copies, seeds and writes. Read `GLOSSARY.md` in ShipKit for the terms used here (Project, Template, Layer, Brand contract, UI ADR).

## Setup

Bootstrap is two folders above this skill's real path. Resolve it once per session:

```sh
BK="$(realpath "<this skill folder>/../..")"
bk() { node "$BK/bin/bootstrap.ts" "$@"; }
```

The CLI needs Node 22.18 or later, git, and no install. `bk init --help` lists every flag. `$BK/README.md` says what each Template's stamp copies, strips and seeds.

## Start a Project

1. **Read the brief.** It is whatever the user gave you: an issue, a README, a message.

2. **Ask only what the brief leaves open, in one message.**
   - **Which Template?** `--template astro-site` for a content site, `--template nextjs-app` for an app with sign-in and payments. A content site with a large admin is two Projects: stamp the admin from `nextjs-app` separately.
   - **What is it called?** `--name` as people read it. The CLI derives the package and Worker name from it; pass `--slug` when the user names one or the name has no letters or digits.
   - **Whose look is it?** `--look client`, `own-brand` or `internal`, as in the `shipkit-ui` skill.
   - **Where?** `--dir`, a folder that does not exist yet or is empty. For an Astro site, `--domain` when the brief gives the apex domain.
   - **GitHub?** `--github <owner/repo>` when the user wants the repository created now. It is private, and it implies `--git-init`. Never pick the owner yourself.

   `--forms` (astro-site only) adds the Worker inquiry form from `layers/astro-forms`: Turnstile, Resend and a `POST /api/inquiry` route, with every other page still prerendered. It needs network for `npm install`, and the Project then needs `TURNSTILE_SITE_KEY` at build time (see its `docs/deploy.md`). `--admin small` (astro-site only) adds up to three admin screens behind Cloudflare Access with D1 storage, from `layers/astro-admin`, and passes `--admin small` to the design kit. With `--forms` too, inquiries are stored in D1 and listed in the admin. The Project then needs its Access AUD tag, team domain and D1 ids set in `src/admin.config.ts` before `/admin/` answers (see its `docs/deploy.md`); until then it answers 503.

3. **Stamp.** Run `bk init` with those flags and show its output: the files design-kit apply wrote, the commit, and the repository and labels when `--github` was given. Exit 2 names a bad or missing flag; fix it and rerun. Exit 1 is a failed step (git, gh, the design kit, or a Template that no longer matches its seed steps) and names it. A failure before the commit leaves `--dir` as it was; a failed `gh` step keeps the local Project and its commit, so finish that step by hand with the command it printed.

4. **Fill the Brand contract.** An Astro site starts with the design kit's example `brand.json` under the new name. Fill it from the brief and the brand's assets, then follow the `shipkit-ui` skill's Redesign steps so the UI ADR records the real brand. A Next.js app has no Brand contract until an Astryx theme Adapter exists.

5. **Prove it.** In the Project, run its own checks: `npm ci && npm run verify` for an Astro site, `npm ci && npm run lint && npm test && npm run build` for a Next.js app (its README lists the environment variables). Report the result.

## Fixes found in a Project

A fix to a Template or to what the stamp strips is a ShipKit change: open an issue on ShipKit, never sync files back automatically.
