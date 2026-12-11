# Design kit

The design kit Layer of ShipKit. It decides which UI stack a Project uses and, from later tickets, writes the outputs into the Project: the Brand contract tokens through an Adapter, a UI ADR and a UI section in `AGENTS.md`. A Project copies these files and owns them from then on.

The rules read the [Catalog](catalog.md), the UI tools the design kit knows about and their status. Edit it by hand; keep its single table in the documented columns.

## Run the CLI

Node 22.18 or later runs the TypeScript directly, with no build step.

```sh
npm ci
node bin/design-kit.ts decide --template astro-site --surface content-site --look client
node bin/design-kit.ts decide --template astro-site --surface content-site --look client --json
node bin/design-kit.ts catalog check
node bin/design-kit.ts --help
```

`catalog check` validates the Catalog and lists adopted and trial entries last reviewed more than 90 days before `--today` as stale. Stale entries are a report, not a failure: the check exits 0 and the `shipkit-ui` skill shows them at Project start.

Exit codes: 0 success, 1 a check or validation failure (an invalid Catalog, a refused entry, no matching rule), 2 a usage error (a missing or unknown input, named with its allowed values).

Every command takes `--catalog <path>` (default: `catalog.md` here), `--today <YYYY-MM-DD>` (default: the current date) and `--json`. `apply` will read the ShipKit commit it records from `SHIPKIT_COMMIT`, falling back to `git rev-parse HEAD`.

## Layout

- `bin/design-kit.ts`: the dispatcher. Add a command by importing its module into `COMMANDS`; a name may be two words, as in `catalog check`.
- `src/commands/<command>.ts`: one file per command, exporting a `Command` (name, summary, help, run). `decide.ts` and `catalog-check.ts` exist; `apply.ts` comes next.
- `src/cli.ts`: option parsing shared by every command, the `--catalog`/`--today`/`--json` context, and enum checks that raise usage errors.
- `src/catalog.ts`: parses the Catalog table into typed entries, reporting every bad row with its line.
- `src/rules.ts`: the decision rules as a table of rows. The first row whose `when` matches the inputs wins; add a rule by adding a row above any broader one. The decision only uses adopted entries and the trial entries passed with `--allow-trial`.
- `tests/`: vitest runs the real CLI as a process through `tests/support/run-cli.ts`, with temporary Project directories from `tests/support/project.ts`. Tests never import `src/`.

```sh
npm run typecheck
npm test
```
