import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AGENTS_PATH, renderUiSection, withUiSection } from '../agents-section.ts';
import type { Catalog, CatalogEntry } from '../catalog.ts';
import { type Command, parseOptions, SHARED_HELP, sharedContext } from '../cli.ts';
import { CheckError, UsageError } from '../errors.ts';
import { type FileResult, type FileWrite, openProject, writeProject } from '../project.ts';
import type { Decision } from '../rules.ts';
import { differentDecisionError, readAdrs, renderUiAdr, sameDecision, uiAdrPath } from '../ui-adr.ts';
import { DECISION_HELP, DECISION_OPTIONS, decideFromOptions } from './decide.ts';

const OPTIONS = {
  ...DECISION_OPTIONS,
  project: { type: 'string' },
} as const;

const SHIPKIT_DIR = fileURLToPath(new URL('../..', import.meta.url));

function shipkitCommit(): string {
  const fromEnv = process.env.SHIPKIT_COMMIT;
  if (fromEnv) {
    if (!/^[0-9a-f]{7,40}$/.test(fromEnv)) throw new UsageError(`SHIPKIT_COMMIT "${fromEnv}" is not a git commit hash.`);
    return fromEnv;
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SHIPKIT_DIR, encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    throw new CheckError(`Cannot read the ShipKit commit with git in ${SHIPKIT_DIR}. Set SHIPKIT_COMMIT.`);
  }
}

function usedEntries(decision: Decision, catalog: Catalog): CatalogEntry[] {
  const names = new Set(decision.surfaces.flatMap((surface) => surface.catalogEntries));
  return catalog.filter((entry) => names.has(entry.name));
}

const formatResults = (results: readonly FileResult[]) =>
  results.map(({ path, status }) => `${status.padEnd(9)}  ${path}`).join('\n');

export const applyCommand: Command = {
  name: 'apply',
  summary: 'Write the UI decision into a Project',
  help: `Usage: design-kit apply --project <dir> --template <t> --surface <s> --look <l> [options]

Decide the UI stack, then write it into the Project: a UI ADR in docs/adr/
numbered after the existing ADRs, and a UI section in AGENTS.md between
shipkit-ui markers. Running it again with the same decision changes nothing.
Every input is checked before any file is written.

The UI ADR records the ShipKit commit from SHIPKIT_COMMIT, or else from
git rev-parse HEAD in the ShipKit checkout.

Options:
  --project <dir>      Project directory to write into (required)
${DECISION_HELP}

${SHARED_HELP}`,
  async run(args) {
    const values = parseOptions(args, OPTIONS);
    const context = sharedContext(values);
    const project = await openProject(values.project);
    const { input, catalog, decision } = await decideFromOptions(values, context);
    const commit = shipkitCommit();
    const entries = usedEntries(decision, catalog);

    const adrs = await readAdrs(project);
    const adr = renderUiAdr({ number: adrs.highest + 1, input, decision, entries, commit, today: context.today });
    const kept = adrs.current;
    if (kept !== undefined && !sameDecision(kept, adr)) throw differentDecisionError(kept);
    const adrNumber = kept?.number ?? adrs.highest + 1;
    const writes: FileWrite[] = [{ path: uiAdrPath(adrNumber), content: kept?.text ?? adr }];
    const section = renderUiSection(decision, entries, adrNumber);
    writes.push({ path: AGENTS_PATH, content: withUiSection(await project.read(AGENTS_PATH), section) });

    const results = await writeProject(project, writes);
    console.log(context.json ? JSON.stringify({ decision, files: results }, null, 2) : formatResults(results));
  },
};
