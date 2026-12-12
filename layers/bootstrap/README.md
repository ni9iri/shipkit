# Bootstrap

The bootstrap Layer of ShipKit. It stamps a new Project from a Template: it copies the Template's files, strips the proofs that only make sense inside ShipKit, seeds the Project's name and config, and runs the [design kit](../design-kit/README.md) so the Project starts with its own UI ADR, tokens and `AGENTS.md` UI section. It can also make the first commit and create the GitHub repository with its triage labels.

## Install the skill

The [`shipkit-init` skill](skills/shipkit-init/SKILL.md) drives the CLI for an agent. Link it like `shipkit-ui`:

```sh
ln -s "$PWD/skills/shipkit-init" ~/.claude/skills/shipkit-init
```

## Run the CLI

Node 22.18 or later runs the TypeScript directly, with no build step and no install.

```sh
node bin/bootstrap.ts init --template astro-site --name "Acme Studio" --look client --dir ../acme --domain acme.com
node bin/bootstrap.ts init --template nextjs-app --name "Acme App" --look own-brand --dir ../acme-app --github acme/app
node bin/bootstrap.ts init --help
```

`--template`, `--name`, `--look` and `--dir` are required. `--dir` may exist only if it is empty. `--slug` sets the package and Worker name (default: `--name` in lowercase ASCII with hyphens, `Cà Phê Sữa` → `ca-phe-sua`). `--look` goes to `design-kit apply` as is.

Every input is checked before anything is written. The Project is built in a staging folder beside `--dir` and moved into place at the end, so a failure while stamping leaves `--dir` as it was.

Exit codes: 0 success, 1 a failed step (git, gh, the design kit, or a Template that no longer matches its seed steps), 2 a usage error.

## What a stamp copies

The source is what git tracks in this ShipKit checkout, read from the working tree: no `node_modules`, build output or untracked files. The design kit records the ShipKit commit from `SHIPKIT_COMMIT` when set, else `git rev-parse HEAD` here.

Each Template is one entry in `src/templates.ts`: its folder, its include and exclude paths, its design kit flags and its seed steps.

| Template | Copies | Strips |
| --- | --- | --- |
| `astro-site` | `templates/astro-site/` | `tests/second-project.test.ts`, `tests/second-locale.test.ts`, `tests/rebrand.test.ts`, `tests/fixtures/`, `docs/screenshots/`, and the Template's UI ADR `docs/adr/0002-ui-stack.md`, which `design-kit apply` writes afresh |
| `nextjs-app` | From the ShipKit root, only: `src/`, `prisma/`, `prisma7.config.ts`, `e2e/`, `eslint/`, `eslint.config.mjs`, `public/`, `next.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `README.md`, `AGENTS.md`, `docs/agents/`, `.github/workflows/nextjs-app-ci.yml` | Everything else in the root: `layers/`, `templates/`, `GLOSSARY.md`, ShipKit's `docs/` and its other workflows |

The `nextjs-app` list is closed: a file tracked in the ShipKit root that is neither included nor excluded stops the stamp with exit 1 and its name, so a new root file never reaches a Project by accident. Every include and exclude path must still match a file, so a renamed proof cannot slip through either.

## What a stamp seeds

Each seed step replaces one exact piece of Template text. When the Template no longer holds it exactly once, the stamp stops with exit 1 and names the file, so a Template edit cannot silently skip a seed.

- **astro-site**: `brand.json` from the design kit's [`brand.example.json`](../design-kit/brand.example.json) with `--name`; `worker` (the slug) and `domain` (`--domain`, else the Template's `example.com`) in `src/site.config.ts`, then `wrangler.jsonc` regenerated from it; the package name; the README title; the `AGENTS.md` paragraph about the stripped proofs removed. Then `design-kit apply --template astro-site --surface content-site --look <look>`, which writes `docs/adr/0002-ui-stack.md`, `src/styles/brand.css` and the UI section.
- **nextjs-app**: `appName` and the default sender in `src/config.ts`; the package name; the README title; the `AGENTS.md` issue tracker line pointed at the Project's own repository. Then `design-kit apply --template nextjs-app --surface app --look <look>`, which writes `docs/adr/0001-ui-stack.md` and the UI section. No `brand.json`: the decision runs no Adapter, so nothing would read it.

## Git and GitHub

`--git-init` runs `git init` on `main` and commits the whole Project as `chore: start <name> from ShipKit <template> at <commit>`.

`--github <owner/repo>` implies `--git-init`. It checks `gh auth status` before writing anything, then runs `gh repo create <owner/repo> --private --source <dir> --remote origin --push` and `gh label create <label> --description <meaning> --force` for each row of the Project's `docs/agents/triage-labels.md`. A failed `gh` step exits 1 naming the command; the local Project and its commit stay.

## Opt-ins not built yet

`--forms` (astro-site only) runs `layers/astro-forms`' `applyForms` after the seed, then `npm install` to update the lockfile. Its ADR takes the next number, so the design kit's UI ADR follows it. `--admin small` (astro-site only) runs `layers/astro-admin`' `applyAdmin` after `--forms`, then `npm install`, and passes `--admin small` to `design-kit apply`. With both opt-ins the ADRs are 0002 forms, 0003 admin and 0004 UI stack.

## Tests

vitest runs the real CLI as a process through `tests/support/run-cli.ts`, stamping into temporary folders; tests never import `src/`. `tests/support/dirs.ts` puts a stub `gh` first on `PATH` that records its arguments, so no test calls GitHub.

```sh
npm ci
npm run typecheck
npm test            # fast: usage, both Templates, git, gh stub
npm run test:e2e    # heavy: npm ci and the Project's own checks in each stamped Template
```

`tests/e2e.test.ts` is skipped unless `BOOTSTRAP_E2E=1`, which `npm run test:e2e` sets. It stamps each Template with `--git-init`, then runs `npm ci && npm run verify` in the Astro site and `npm ci`, `prisma generate`, `npm run lint`, `npm test` and `npm run build` in the Next.js app. It needs the network for `npm ci` and the Playwright Chromium for the Astro site. CI runs both in `.github/workflows/bootstrap.yml`.
