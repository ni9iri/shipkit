# shipkit-ui dry runs

Recorded on 2026-12-10 by following `SKILL.md` step by step, as an agent would, against ShipKit commit `7b3f912` (the first commit of this skill; the CLI is unchanged since `c7197f3`). Fernhill Bakery is a made-up brand. Scratch directories sat outside the repo; `<scratch>` stands for that path. Step 7's wording was tightened after these runs to name what they had to do: install the Fontsource packages, and add Tailwind to a Project that has none.

Setup, as the skill gives it:

```sh
DK="$(realpath "<shipkit>/layers/design-kit/skills/shipkit-ui/../..")"
dk() { node "$DK/bin/design-kit.ts" "$@"; }
```

## 1. New Astro Project

The Project is a copy of `templates/astro-site` from `origin/main`, committed in a fresh git repo so `git status` lists what the routine changed:

```sh
git archive origin/main templates/astro-site | tar -x -C <scratch>/dry1
```

The brief:

> A marketing site for Fernhill Bakery, a client: home, menu, about, visit-us pages. No admin and no logins; the menu is edited in the repo. Started from the Astro site Template.
>
> Their brand guide: cream background (#fbf7f0) with espresso text (#2b1d14); primary terracotta #b5532c with white text; accent sage #7d9471 with espresso text; borders #e7dccb; muted #f1e9dc with muted text #6b5a4c. Dark mode: background #1c140f, text #f4ece2, primary #e08a62 on #1c140f, accent #a7bd9b on #1c140f, muted #2b211a with #bfae9c, borders #3d2f25. Body font Inter (Fontsource), headings Fraunces (Fontsource). Soft corners: 4px, 8px, 16px. Theme color terracotta.

Step 1 and 2. The brief answers both questions, so none are asked: what is it is a content site with no admin (`--surface content-site`, `--admin none` by default); whose look is it is a client's (`--look client`). The Template is `astro-site`. No trial entry was asked for.

Step 3:

```text
$ dk catalog check
Catalog <shipkit>/layers/design-kit/catalog.md: 9 entries, valid.
No adopted or trial entry was reviewed more than 90 days before 2026-12-10.
exit 0
```

Nothing is stale today. For the record, the same Catalog checked as of 2027-03-01 reports what the skill would show:

```text
$ dk catalog check --today 2027-03-01
Stale: 3 adopted or trial entries were reviewed more than 90 days before 2027-03-01:
  Stageshow (adopted) last reviewed 2026-11-21, 100 days ago
  DaisyUI (adopted) last reviewed 2026-11-21, 100 days ago
  Astryx (trial) last reviewed 2026-11-21, 100 days ago
exit 0
```

Step 4, the decision shown to the user:

```text
$ dk decide --template astro-site --surface content-site --look client
Template astro-site, surface content-site, admin none, look client

content-site
  stack            astro-site tokens and primitives
  adapter          tailwind-theme
  catalog entries  Stageshow

Reason: A content site on the Astro site Template keeps the Template's own tokens and primitives, so it carries the Project's brand instead of a shared design system. Catalog entries: Stageshow (adopted). Adapter: tailwind-theme.
exit 0
```

Step 5. The Project had no `brand.json`, so `brand.example.json` was copied to its root and filled from the brief: name, theme color `#b5532c`, both palettes, Inter and Fraunces as Fontsource packages (`@fontsource-variable/inter`, `@fontsource-variable/fraunces`), radii `4px`/`8px`/`16px`. Spacing kept the example's values, which the brief does not set. No question was needed.

Step 6:

```text
$ dk apply --project . --brand ./brand.json --template astro-site --surface content-site --look client
created    docs/adr/0002-ui-stack.md
created    src/styles/brand.css
updated    AGENTS.md
exit 0
$ dk apply …same flags…
unchanged  docs/adr/0002-ui-stack.md
unchanged  src/styles/brand.css
unchanged  AGENTS.md
```

UI ADR 0002 follows the Template's ADR 0001, records the inputs, the decision table, Stageshow (adopted) and `ShipKit commit 7b3f9126…`. The `AGENTS.md` section sits between `<!-- BEGIN:shipkit-ui -->` and `<!-- END:shipkit-ui -->`.

Step 7. The Astro site Template on `main` has no Tailwind, so the wiring step installed `tailwindcss`, `@tailwindcss/vite` and both Fontsource packages, added `tailwindcss()` to `vite.plugins` in `astro.config.ts`, and put the two imports at the top of `src/styles/global.css`. `npm run build` passed; the built stylesheet holds `--color-primary:#b5532c`, the dark value `#e08a62` under `prefers-color-scheme:dark`, and `Fraunces Variable`.

Files the routine produced (`git status --short`):

```text
 M AGENTS.md               apply: UI section
?? docs/adr/0002-ui-stack.md   apply: UI ADR
?? src/styles/brand.css    apply: tailwind-theme tokens
?? brand.json              step 5: Brand contract
 M astro.config.ts         step 7: Tailwind Vite plugin
 M src/styles/global.css   step 7: imports
 M package.json            step 7: Tailwind and Fontsource packages
 M package-lock.json       step 7
```

## 2. Redesign

The Project is a copy of the finished dry run 1 site, committed, so it already has UI ADR 0002. The request:

> The client rebranded: same marketing site, no admin, their new brand replaces the old one. New palette: background #ffffff, text #14213d, primary navy #14213d with white text, accent saffron #f4a259 with navy text, muted #eef1f6 with #4a5670, borders #d5dbe5. Dark: background #0b1222, text #eef1f6, primary #8fb3ff on #0b1222, accent #f7b97a on #0b1222, muted #1a2338 with #a3aec4, borders #2a3550. Headings move to DM Serif Display (Fontsource); body stays Inter. Sharper corners: 2px, 4px, 8px. Theme color navy.

Step 1. The request answers both questions again (content site, no admin; the client's look), so none are asked. Step 2 rewrote `brand.json`: both palettes, theme color, the heading font as `@fontsource/dm-serif-display`, radii `2px`/`4px`/`8px`. Step 3 gave the same `catalog check` and `decide` output as dry run 1.

Before step 4, every file outside `.git` and `node_modules` was hashed (74 files). Step 4:

```text
$ dk apply --project . --brand ./brand.json --redesign --template astro-site --surface content-site --look client
created    docs/adr/0003-ui-stack.md
updated    docs/adr/0002-ui-stack.md
updated    src/styles/brand.css
updated    AGENTS.md
exit 0
```

Hashing again and comparing, the only changes are the Brand contract from step 2 and the design files `apply` wrote; the other 69 files are byte-identical:

```text
changed ./AGENTS.md
changed ./brand.json
changed ./docs/adr/0002-ui-stack.md
changed ./src/styles/brand.css
new ./docs/adr/0003-ui-stack.md
```

Step 5, what the user is shown:

```text
$ git diff docs/adr/0002-ui-stack.md
-Status: accepted
+Status: replaced by [UI ADR 0003](0003-ui-stack.md)

$ grep -n 0002 docs/adr/0003-ui-stack.md
17:This redesign replaces [UI ADR 0002](0002-ui-stack.md).

$ git diff AGENTS.md
-The ShipKit design kit writes this section and `design-kit apply` replaces it. The decision and its reason are in [UI ADR 0002](docs/adr/0002-ui-stack.md).
+The ShipKit design kit writes this section and `design-kit apply` replaces it. The decision and its reason are in [UI ADR 0003](docs/adr/0003-ui-stack.md).
```

Rerunning step 4 printed `unchanged` for all three files. Then step 5's font change: install `@fontsource/dm-serif-display`, uninstall `@fontsource-variable/fraunces`, and `npm run build` passed with `--color-primary:#14213d`, dark `#8fb3ff` and `DM Serif Display` in the built stylesheet.

For contrast, on a throwaway copy, the plain `apply` the skill forbids accepts the same brand change and records nothing: ADR and `AGENTS.md` unchanged, only `src/styles/brand.css` updated, so the rebrand would leave no UI ADR behind.

```text
$ dk apply --project . --brand ./brand.json --template astro-site --surface content-site --look client
unchanged  docs/adr/0002-ui-stack.md
updated    src/styles/brand.css
unchanged  AGENTS.md
```

## Add to catalog

On a throwaway copy of `catalog.md`, the row the skill would add for a pasted `https://github.com/radix-ui/primitives` (its README states the MIT license):

```text
| Radix Primitives | behaviour-library | watch | Unstyled, accessible React primitives (dialogs, menus, popovers) to build components on. | https://github.com/radix-ui/primitives | MIT | 2026-12-10 |

$ dk catalog check --catalog <scratch>/catalog/catalog.md
Catalog <scratch>/catalog/catalog.md: 10 entries, valid.
No adopted or trial entry was reviewed more than 90 days before 2026-12-10.
exit 0
```

The same row with an empty purpose fails, so the pass is the check doing its work:

```text
Invalid Catalog <scratch>/catalog/bad.md:
  line 22 (Radix Primitives): missing purpose
exit 1
```
