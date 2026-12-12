---
name: shipkit-ui
description: Runs ShipKit's design kit routine, which picks a Project's UI stack from the Catalog and writes its Brand contract tokens, UI ADR and AGENTS.md UI section. Use when starting a Project from ShipKit, redesigning a site (new brand tokens or a new site-wide layout), adding a UI tool to the design kit Catalog ("add to catalog" with a link), choosing UI tools or a component library, or copying pieces from component galleries such as 21st.dev, Magic UI, React Bits, Uiverse or Mobbin.
---

# shipkit-ui

The design kit is a ShipKit Layer. This skill drives its CLI; the CLI makes the decisions and writes the files. Read `GLOSSARY.md` in ShipKit for the terms used here (Project, Template, Catalog, Brand contract, Adapter, UI ADR).

## Setup

The design kit is two folders above this skill's real path. Resolve it once per session:

```sh
DK="$(realpath "<this skill folder>/../..")"
dk() { node "$DK/bin/design-kit.ts" "$@"; }
```

The CLI needs Node 22.18 or later and no install. `dk <command> --help` lists every flag. `$DK/README.md` documents the decision table, the Brand contract fields and what `apply` writes.

## Choosing UI tools

Answer "which UI tools?" from `dk decide`, not from fresh research. The rules use only adopted entries and the trial entries a Project allows; watch, reference and rejected entries never enter a Project. A tool the user has just heard of goes into the Catalog as a watch entry (see Add to catalog).

## Start a Project

1. **Read the brief.** The Project's brief is whatever the user gave you: an issue, a README, a message. Take the Template from the Project itself: `astro-site` for the Astro site Template, `nextjs-app` for the Next.js app, `none` for a server-rendered tool with no framework.

2. **Ask only what the brief leaves open, at most two questions, in one message.** A brief that answers both asks nothing.
   - **What is it?** A content site (`--surface content-site`), an app or dashboard (`--surface app`), or both. Both is `--surface content-site` with an admin: `--admin small` for about three admin screens or fewer, `--admin large` for more. A server-rendered tool with no framework is `--template none --surface server-rendered`.
   - **Whose look is it?** A client's brand (`--look client`), one of the operator's own brands (`--look own-brand`), or a plain internal tool (`--look internal`).

   Never ask about trial entries. Pass `--allow-trial <name>` only when the user says they want that trial entry in this Project.

3. **Check the Catalog.** Run `dk catalog check` and show the stale entries it lists. An invalid Catalog exits 1: show the errors and stop. Stale entries do not block the Project; offer to review them (see Catalog edits).

4. **Decide.** Run `dk decide` with the flags from step 2 and show the user the decision and its reason as printed. A refused entry (exit 1) or an uncovered combination (exit 2) is reported as is; never pick a stack the rules did not.

5. **Brand contract.** The Project keeps it at `brand.json` in its root. When it is missing, copy `$DK/brand.example.json` there and fill it from the brief and the brand's assets: name, theme color, light and dark colors, fonts with their loading source, radii, spacing. A `plain-css` Project has no bundler, so its fonts take a `self-hosted` source. Ask the user only for values you cannot find. The field rules are in `$DK/README.md`.

6. **Apply.** Run `dk apply --project <dir>` with the same flags as `decide` (`--brand` defaults to `<dir>/brand.json`). Show the files it lists as created, updated, restored or unchanged. `restored` means a token file differed from what the contract generates (a hand edit, or a header from an older design kit) and was rewritten. A Brand contract error names each bad field: fix those fields and rerun.

7. **Wire the tokens** as the README's Adapters section says, then build the Project to confirm.
   - Install each Fontsource package the Brand contract names; serve each self-hosted font file at its URL.
   - `tailwind-theme` writes `src/styles/brand.css`. The Project needs Tailwind 4: when it has none (the Astro site Template carries none yet), install `tailwindcss` and `@tailwindcss/vite` and add `tailwindcss()` to `vite.plugins` in `astro.config.ts`. Then start the global stylesheet with `@import "tailwindcss";` and `@import "./brand.css";`.
   - `plain-css` writes `public/brand.css`; link it from every page.

8. **Large admin.** When `decide` lists an `app` surface beside `content-site` (`--admin large`), the admin is a separate Project from the Next.js app Template using Astryx on its neutral theme. Run steps 3–7 there with `--template nextjs-app --surface app` and the same `--look` (no Brand contract needed until an Astryx theme Adapter exists).

## Redesign

A redesign is a live site taking new brand tokens or a new site-wide layout. A Project with a UI ADR (`docs/adr/NNNN-ui-stack.md`) takes any brand change through redesign.

1. Ask the two questions again, skipping those the redesign request answers.
2. Update `brand.json` with the new tokens.
3. Run `dk catalog check`, then `dk decide`, as for a new Project.
4. Run `dk apply --redesign` with the same flags, never plain `apply`: a new UI ADR must record the change, and plain `apply` refuses a changed Brand contract or decision.
5. Show the new UI ADR, the old one now marked `Status: replaced by …`, and the token files. Install any Fontsource package the new contract adds, remove the ones it drops, and build.

Touch only the design layer: no architecture, deployment, routing or content changes come with a redesign.

Leave live sites that are not being redesigned alone.

## Add to catalog

When the user pastes a link and says "add to catalog":

1. Read the link and add one row to the table in `$DK/catalog.md`:
   - `name`: the tool's own name.
   - `kind`: `design-system`, `behaviour-library`, `gallery`, `skill` or `css-framework`.
   - `status`: `watch`. A new tool never enters at any other status.
   - `purpose`: one sentence on what it is for.
   - `link`: the pasted link.
   - `license`: the license as the tool states it; for a gallery whose license varies by author, say so.
   - `last_reviewed`: today, `YYYY-MM-DD`.
2. Run `dk catalog check` and show that it passes.

## Catalog edits

The Catalog lives in ShipKit, so every edit is a ShipKit change: commit it on a branch and open a pull request. Reviewing an entry means checking its link and license and setting `last_reviewed` to today.

When an entry's status changes to `adopted` or `trial`, save the decision to the knowledge base with the `brain_save` MCP tool: intent `append` on slug `decisions/shipkit-design-kit-layer`, heading `<tool>: <status>`, body giving the reason and the Catalog commit. When that page is missing, use intent `fact` on entity `projects/shipkit` instead (claim `<tool> is <status> in the design kit Catalog: <reason>`, kind `fact`, `valid_from` today). Report the durability it returns. The CLI stays offline; only this skill writes to the knowledge base.

## Gallery copy rule

Gallery and reference entries (21st.dev, Magic UI, React Bits, Uiverse, Mobbin, and any other `reference` entry) are for looking at and copying from, never for installing.

- Copy a gallery piece only into a Project. Never copy one into ShipKit: not into its Templates, its primitives or this Layer.
- Never add a gallery as a dependency. Copy the piece's source into the Project's own files.
- Every copied piece starts with a comment giving its source URL and license, as in `/* Source: <url>. License: MIT. */`.
- Where licenses vary by author (21st.dev), read the license of that one component before copying it, and do not copy a piece with no license or one that forbids the use.
- React Bits is MIT plus Commons Clause and forbids redistributing its components in a bundle, which is why its pieces stay inside the Project that uses them.
- Mobbin is screenshots for layout ideas only; copy no assets from it.

## Fixes found in a Project

The Project owns its copied design kit files. An improvement worth having in ShipKit becomes a ShipKit issue labelled `design-kit` (create the label if it is missing), ported by hand; never sync files back automatically.
