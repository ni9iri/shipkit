# Design kit

The design kit Layer of ShipKit. It decides which UI stack a Project uses and writes the outputs into the Project: the Brand contract tokens through an Adapter, a UI ADR and a UI section in `AGENTS.md`. A Project copies these files and owns them from then on.

The rules read the [Catalog](catalog.md), the UI tools the design kit knows about and their status. Edit it by hand; keep its single table in the documented columns.

## Install the skill

The [`shipkit-ui` skill](skills/shipkit-ui/SKILL.md) runs the design kit routine for an agent: at Project start, at redesign, for "add to catalog" and for copying from galleries. Agents find it through a symlink in their global skills folder that points at this folder in a ShipKit checkout, so pulling ShipKit updates the skill. Quyen's agent config holds one relative symlink to it and fans it out to every agent. Anywhere else, link it by hand from this folder:

```sh
ln -s "$PWD/skills/shipkit-ui" ~/.claude/skills/shipkit-ui
```

[`dry-runs.md`](docs/shipkit-ui-dry-runs.md) records the skill followed end to end on a new Astro Project and on a redesign.

## Run the CLI

Node 22.18 or later runs the TypeScript directly, with no build step.

```sh
npm ci
node bin/design-kit.ts decide --template astro-site --surface content-site --look client
node bin/design-kit.ts decide --template astro-site --surface content-site --look client --json
node bin/design-kit.ts catalog check
node bin/design-kit.ts apply --project ../my-site --template astro-site --surface content-site --look client --brand brand.example.json
node bin/design-kit.ts --help
```

`catalog check` validates the Catalog and lists adopted and trial entries last reviewed more than 90 days before `--today` as stale, and fails on one reviewed after `--today`. Stale entries are a report, not a failure: the check exits 0 and the `shipkit-ui` skill shows them at Project start.

`decide` covers these cases; any other combination exits 2 naming the covered ones:

| Template | Surface | Admin | Decision |
| --- | --- | --- | --- |
| `astro-site` | `content-site` | `none` | Template tokens and primitives (`tailwind-theme`) |
| `astro-site` | `content-site` | `small` | Same, with the admin inside the site on the design kit's form controls |
| `astro-site` | `content-site` | `large` | The site, plus a separate `nextjs-app` with DaisyUI and a copy of the Brand contract |
| `nextjs-app` | `content-site` | any | One app: tokens and Tailwind on public pages, DaisyUI on app screens |
| `nextjs-app` | `app` | any | DaisyUI (`tailwind-theme`); Astryx in its neutral theme once adopted, or with `--allow-trial Astryx` while a trial |
| `none` | `server-rendered` | any | Brand contract as plain CSS (`plain-css`), no Catalog entries |

Exit codes: 0 success, 1 a check or validation failure (an invalid Catalog or Brand contract, a refused entry), 2 a usage error (a missing or unknown input, named with its allowed values, or a combination no decision rule covers).

Every command takes `--catalog <path>` (default: `catalog.md` here), `--today <YYYY-MM-DD>` (default: the current date) and `--json`.

## What `apply` writes

`apply` takes the `decide` flags plus `--project <dir>`, and `--brand <path>` when the decision runs an Adapter (defaulting to `<project>/brand.json` if present). It checks every input and reads the Project before it writes anything, so a failure leaves the Project untouched. Running it again with the same decision gives the same tree.

- `docs/adr/NNNN-ui-stack.md`, the UI ADR, numbered after the Project's highest ADR (`0001` when there are none). It records the inputs, the stack and Adapter per surface, the reason, the Catalog entries used with their status, the Brand contract's name, path, canonical SHA-256 hash and token snapshot (when an Adapter runs), and the ShipKit commit: `SHIPKIT_COMMIT` when set, else `git rev-parse HEAD` in this checkout. When the Project already has a UI ADR with the same decision and contract hash, `apply` leaves it alone; when either differs, `apply` refuses and points at `--redesign`.
- The token file of each Adapter the decision runs, generated from the Brand contract. When the Project already has a UI ADR and a contract whose hash differs from the ADR's, `apply` refuses and points at `--redesign`, even if the token file was deleted. When the contract hash matches the ADR but the token file on disk was edited by hand (or differs from what this CLI generates), plain `apply` restores it and reports that it differed from what the contract generates. A UI ADR written before the hash existed gains a `## Brand` section with the hash on the first plain `apply` whose token files match the contract, ignoring the generated header comment; until then a token file that differs in more than that header is read as a changed contract. A `## Brand` section without a valid `- Hash:` line is refused.
- A UI section in `AGENTS.md` between `<!-- BEGIN:shipkit-ui -->` and `<!-- END:shipkit-ui -->`, naming the chosen tools with their Catalog links and pointing at the UI ADR. A rerun replaces only the text between the markers. With no `AGENTS.md`, `apply` creates one holding only the section; with no markers, it appends the section.

### Redesign

`apply --redesign` is for a live site taking a new brand or a new stack. It writes a new UI ADR that says which one it replaces (and summarises added, removed and changed Brand tokens against the replaced ADR), changes the previous UI ADR's `Status:` line to `Status: replaced by [UI ADR NNNN](NNNN-ui-stack.md)`, regenerates the token files from the given Brand contract and the `AGENTS.md` section. No other file changes. When the decision and the contract hash already match the current UI ADR, it changes nothing, so a rerun is safe. On a Project with no UI ADR it is a normal `apply`.

## Brand contract

One JSON file per Project; [`brand.example.json`](brand.example.json) is a filled example. `apply` parses it into a typed model before any Adapter runs and rejects it with every bad field named by its JSON path (`colors.dark.accent: missing`), writing nothing. Unknown fields are errors.

| Field | Value |
| --- | --- |
| `name` | Brand name, one line |
| `themeColor` | CSS color for the browser UI (`<meta name="theme-color">`) |
| `colors.light`, `colors.dark` | Color tokens, the same names in both. Required: `background`, `foreground`, `muted`, `muted-foreground`, `primary`, `primary-foreground`, `accent`, `accent-foreground`, `border` |
| `fonts` | Font roles, each `{ family, fallback: [...], source }`. Required: `body`, `heading`. `source` is `{ "type": "fontsource", "package": "@fontsource-variable/inter", "preload"?: ["inter-latin-wght-normal.woff2"] }` or `{ "type": "self-hosted", "files": [{ "url": "/fonts/x.woff2", "weight": "400", "style": "normal", "unicodeRange"?: "U+0000-00FF", "preload"?: true }] }` |
| `radii` | Radius lengths. Required: `sm`, `md`, `lg` |
| `spacing` | Spacing lengths. Required: `gutter`, `stack`, `section` |

Token names are lowercase letters and digits joined by `-`; any extra names pass through. Colors are hex or CSS color functions; lengths are `px`, `rem`, `em` or `%`.

### Adapters

An Adapter is a pure function from the parsed Brand contract to CSS text, registered in `src/adapters/registry.ts` as `BRAND_ADAPTERS[name] = { output, render }`, where `output` is the fixed path it writes in the Project. Every Adapter emits the same custom properties, built by `src/adapters/css.ts`:

- `--theme-color`, `--color-<name>`, `--font-<role>` (the family then its fallbacks), `--radius-<name>`, `--spacing-<name>`.
- Font loading first: an `@import` per Fontsource package and an `@font-face` per self-hosted file.
- Dark mode as two rules that set `color-scheme: dark` and redefine every `--color-<name>`: one under `@media (prefers-color-scheme: dark)` on `:root:not([data-theme="light"])`, one on `:root[data-theme="dark"]`. The OS setting applies by default; `data-theme` on `<html>` forces either mode. Components use the token utilities (`bg-background`, `text-foreground`) and need no `dark:` variants.

`tailwind-theme` writes `src/styles/brand.css`: the font loading, an `@theme static` block holding every token (`static` so each custom property exists even when no utility uses it), then the dark rules. Import it after Tailwind in the Project's global stylesheet:

```css
@import "tailwindcss";
@import "./brand.css";
```

That gives utilities such as `bg-primary`, `font-heading`, `rounded-md` and `p-gutter`.

`plain-css` writes `public/brand.css` for a server-rendered tool with no framework: the font loading, a `:root` rule holding every token, the dark rules, then a small base stylesheet. The token values match `tailwind-theme` for the same contract. The base stylesheet reads only the tokens: `body` takes the background, foreground and body font, headings take the heading font, links take the primary color, `:focus-visible` gets a 2px primary outline, and `prefers-reduced-motion: reduce` turns off animations, transitions and smooth scrolling. The tool serves `public/` as static files and links the stylesheet from every page:

```html
<link rel="stylesheet" href="/brand.css">
```

Its own CSS uses the tokens directly, as in `border: 1px solid var(--color-border)`. No Tailwind or component library is added.

A browser cannot resolve a Fontsource package `@import` without a bundler, so `apply` refuses a contract that gives any font a `fontsource` source to `plain-css`, naming the field. Give every font a `self-hosted` source and serve the files at their URLs.

## Layout

- `bin/design-kit.ts`: the dispatcher. Add a command by importing its module into `COMMANDS`; a name may be two words, as in `catalog check`.
- `src/commands/<command>.ts`: one file per command, exporting a `Command` (name, summary, help, run). `decide.ts` also exports the decision flags that `apply.ts` reuses.
- `src/cli.ts`: option parsing shared by every command, the `--catalog`/`--today`/`--json` context, and enum checks that raise usage errors.
- `src/catalog.ts`: parses the Catalog table into typed entries, reporting every bad row with its line.
- `src/project.ts`: reads the target Project and writes the planned files, reporting each as created, updated or unchanged.
- `src/brand.ts`: the Brand contract model and its parser.
- `src/adapters/`: the Adapter registry, the shared CSS builders and one file per Adapter.
- `src/ui-adr.ts` and `src/agents-section.ts`: render the UI ADR and the `AGENTS.md` UI section.
- `src/rules.ts`: the decision rules as a table of rows. The first row whose `when` matches the inputs wins; add a rule by adding a row above any broader one. A row with `usable` matches only when that entry is adopted, or is a trial passed with `--allow-trial`. The decision only uses adopted entries and the trial entries passed with `--allow-trial`.
- `tests/`: vitest runs the real CLI as a process through `tests/support/run-cli.ts`, with temporary Project directories from `tests/support/project.ts`. Tests never import `src/`.

```sh
npm run typecheck
npm test
```
