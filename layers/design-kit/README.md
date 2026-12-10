# Design kit

The design kit Layer of ShipKit. It decides which UI stack a Project uses and writes the outputs into the Project: a UI ADR and a UI section in `AGENTS.md`, and from later tickets the Brand contract tokens through an Adapter. A Project copies these files and owns them from then on.

The rules read the [Catalog](catalog.md), the UI tools the design kit knows about and their status. Edit it by hand; keep its single table in the documented columns.

## Run the CLI

Node 22.18 or later runs the TypeScript directly, with no build step.

```sh
npm ci
node bin/design-kit.ts decide --template astro-site --surface content-site --look client
node bin/design-kit.ts decide --template astro-site --surface content-site --look client --json
node bin/design-kit.ts catalog check
node bin/design-kit.ts apply --project ../my-site --template astro-site --surface content-site --look client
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

Exit codes: 0 success, 1 a check or validation failure (an invalid Catalog, a refused entry), 2 a usage error (a missing or unknown input, named with its allowed values, or a combination no decision rule covers).

Every command takes `--catalog <path>` (default: `catalog.md` here), `--today <YYYY-MM-DD>` (default: the current date) and `--json`.

## What `apply` writes

`apply` takes the `decide` flags plus `--project <dir>`. It checks every input and reads the Project before it writes anything, so a failure leaves the Project untouched. Running it again with the same decision gives the same tree.

- `docs/adr/NNNN-ui-stack.md`, the UI ADR, numbered after the Project's highest ADR (`0001` when there are none). It records the inputs, the stack and Adapter per surface, the reason, the Catalog entries used with their status, and the ShipKit commit: `SHIPKIT_COMMIT` when set, else `git rev-parse HEAD` in this checkout. When the Project already has a UI ADR with the same decision, `apply` leaves it alone; when the decision differs, `apply` refuses.
- A UI section in `AGENTS.md` between `<!-- BEGIN:shipkit-ui -->` and `<!-- END:shipkit-ui -->`, naming the chosen tools with their Catalog links and pointing at the UI ADR. A rerun replaces only the text between the markers. With no `AGENTS.md`, `apply` creates one holding only the section; with no markers, it appends the section.

## Layout

- `bin/design-kit.ts`: the dispatcher. Add a command by importing its module into `COMMANDS`; a name may be two words, as in `catalog check`.
- `src/commands/<command>.ts`: one file per command, exporting a `Command` (name, summary, help, run). `decide.ts` also exports the decision flags that `apply.ts` reuses.
- `src/cli.ts`: option parsing shared by every command, the `--catalog`/`--today`/`--json` context, and enum checks that raise usage errors.
- `src/catalog.ts`: parses the Catalog table into typed entries, reporting every bad row with its line.
- `src/project.ts`: reads the target Project and writes the planned files, reporting each as created, updated or unchanged.
- `src/ui-adr.ts` and `src/agents-section.ts`: render the UI ADR and the `AGENTS.md` UI section.
- `src/rules.ts`: the decision rules as a table of rows. The first row whose `when` matches the inputs wins; add a rule by adding a row above any broader one. A row with `usable` matches only when that entry is adopted, or is a trial passed with `--allow-trial`. The decision only uses adopted entries and the trial entries passed with `--allow-trial`.
- `tests/`: vitest runs the real CLI as a process through `tests/support/run-cli.ts`, with temporary Project directories from `tests/support/project.ts`. Tests never import `src/`.

```sh
npm run typecheck
npm test
```
