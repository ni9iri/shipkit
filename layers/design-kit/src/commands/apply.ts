import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BRAND_ADAPTERS } from '../adapters/registry.ts';
import { AGENTS_PATH, renderUiSection, withUiSection } from '../agents-section.ts';
import { loadBrand } from '../brand.ts';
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
  brand: { type: 'string' },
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

async function tokenWrites(decision: Decision, brandPath: string | undefined): Promise<FileWrite[]> {
  const adapters = [...new Set(decision.surfaces.flatMap((surface) => surface.adapter ?? []))];
  if (adapters.length === 0) {
    if (brandPath !== undefined) throw new UsageError('--brand: the decision runs no Adapter, so it takes no Brand contract.');
    return [];
  }
  if (brandPath === undefined) {
    throw new UsageError(`Missing --brand: the decision runs the ${adapters.join(', ')} Adapter, which needs a Brand contract.`);
  }
  const brand = await loadBrand(brandPath);
  return adapters.map((name) => {
    const adapter = BRAND_ADAPTERS[name];
    if (adapter === undefined) throw new CheckError(`The decision runs the ${name} Adapter, which is not built yet.`);
    return { path: adapter.output, content: adapter.render(brand) };
  });
}

const formatResults = (results: readonly FileResult[]) =>
  results.map(({ path, status }) => `${status.padEnd(9)}  ${path}`).join('\n');

export const applyCommand: Command = {
  name: 'apply',
  summary: 'Write the UI decision into a Project',
  help: `Usage: design-kit apply --project <dir> --template <t> --surface <s> --look <l> [options]

Decide the UI stack, then write it into the Project: a UI ADR in docs/adr/
numbered after the existing ADRs, the Brand contract tokens from each
Adapter the decision runs (tailwind-theme writes src/styles/brand.css), and
a UI section in AGENTS.md between shipkit-ui markers. Running it again with the same decision changes nothing.
Every input is checked before any file is written.

The UI ADR records the ShipKit commit from SHIPKIT_COMMIT, or else from
git rev-parse HEAD in the ShipKit checkout.

Options:
  --project <dir>      Project directory to write into (required)
  --brand <path>       Brand contract JSON (required when the decision runs an Adapter)
${DECISION_HELP}

${SHARED_HELP}`,
  async run(args) {
    const values = parseOptions(args, OPTIONS);
    const context = sharedContext(values);
    const project = await openProject(values.project);
    const { input, catalog, decision } = await decideFromOptions(values, context);
    const commit = shipkitCommit();
    const entries = usedEntries(decision, catalog);
    const tokens = await tokenWrites(decision, values.brand);

    const adrs = await readAdrs(project);
    const adr = renderUiAdr({ number: adrs.highest + 1, input, decision, entries, commit, today: context.today });
    const kept = adrs.current;
    if (kept !== undefined && !sameDecision(kept, adr)) throw differentDecisionError(kept);
    const adrNumber = kept?.number ?? adrs.highest + 1;
    const writes: FileWrite[] = [{ path: uiAdrPath(adrNumber), content: kept?.text ?? adr }, ...tokens];
    const section = renderUiSection(decision, entries, adrNumber);
    writes.push({ path: AGENTS_PATH, content: withUiSection(await project.read(AGENTS_PATH), section) });

    const results = await writeProject(project, writes);
    console.log(context.json ? JSON.stringify({ decision, files: results }, null, 2) : formatResults(results));
  },
};
