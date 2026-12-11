import { execFileSync } from 'node:child_process';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_ADAPTERS } from '../adapters/registry.ts';
import { AGENTS_PATH, renderUiSection, withUiSection } from '../agents-section.ts';
import { BrandError, brandHash, brandTokens, loadBrand } from '../brand.ts';
import type { Catalog, CatalogEntry } from '../catalog.ts';
import { type Command, parseOptions, SHARED_HELP, sharedContext } from '../cli.ts';
import { CheckError, UsageError } from '../errors.ts';
import { type FileResult, type FileWrite, openProject, type Project, writeProject } from '../project.ts';
import type { Decision } from '../rules.ts';
import { type BrandRecord, planUiAdr, readAdrs, readBrandSnapshot, renderUiAdr, type TokenState } from '../ui-adr.ts';
import { DECISION_HELP, DECISION_OPTIONS, decideFromOptions } from './decide.ts';

const OPTIONS = {
  ...DECISION_OPTIONS,
  project: { type: 'string' },
  brand: { type: 'string' },
  redesign: { type: 'boolean' },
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

// Token files open with one generated /* ... */ comment line; its wording can change between design kit versions.
const withoutHeader = (css: string) => css.replace(/^\/\*.*\*\/\n/, '');
const DEFAULT_BRAND_FILE = 'brand.json';

type TokenPlan = { brand: BrandRecord | undefined; writes: FileWrite[] };

function recordedContractPath(projectDir: string, brandPath: string): string {
  const rel = relative(resolve(projectDir), resolve(brandPath));
  if (rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) {
    return rel.split(sep).join('/');
  }
  return `${basename(brandPath)} (outside project)`;
}

async function resolveBrandPath(project: Project, explicit: string | undefined, adapters: readonly string[]): Promise<string> {
  if (explicit !== undefined) return explicit;
  const fallback = await project.read(DEFAULT_BRAND_FILE);
  if (fallback !== undefined) return join(project.dir, DEFAULT_BRAND_FILE);
  throw new UsageError(
    `Missing --brand: the decision runs the ${adapters.join(', ')} Adapter, which needs a Brand contract (pass --brand <path> or place ${DEFAULT_BRAND_FILE} at the Project root).`,
  );
}

async function tokenWrites(project: Project, decision: Decision, brandPath: string | undefined): Promise<TokenPlan> {
  const adapters = [...new Set(decision.surfaces.flatMap((surface) => surface.adapter ?? []))];
  if (adapters.length === 0) {
    if (brandPath !== undefined) throw new UsageError('--brand: the decision runs no Adapter, so it takes no Brand contract.');
    return { brand: undefined, writes: [] };
  }
  const resolvedPath = await resolveBrandPath(project, brandPath, adapters);
  const brand = await loadBrand(resolvedPath);
  const chosen = adapters.map((name) => {
    const adapter = BRAND_ADAPTERS[name];
    if (adapter === undefined) throw new CheckError(`The decision runs the ${name} Adapter, which is not built yet.`);
    return adapter;
  });
  const problems = chosen.flatMap((adapter) => adapter.problems?.(brand) ?? []);
  if (problems.length > 0) throw new BrandError(resolvedPath, problems);
  return {
    brand: {
      name: brand.name,
      contract: recordedContractPath(project.dir, resolvedPath),
      hash: brandHash(brand),
      tokens: brandTokens(brand),
    },
    writes: chosen.map((adapter) => ({ path: adapter.output, content: adapter.render(brand) })),
  };
}

const formatResults = (results: readonly FileResult[]) =>
  results.map(({ path, status, note }) => `${status.padEnd(9)}  ${path}${note ? ` (${note})` : ''}`).join('\n');

export const applyCommand: Command = {
  name: 'apply',
  summary: 'Write the UI decision into a Project',
  help: `Usage: design-kit apply --project <dir> --template <t> --surface <s> --look <l> [options]

Decide the UI stack, then write it into the Project: a UI ADR in docs/adr/
numbered after the existing ADRs, the Brand contract tokens from each
Adapter the decision runs (tailwind-theme writes src/styles/brand.css,
plain-css writes public/brand.css), and a UI section in AGENTS.md between
shipkit-ui markers. Every input is checked before any file is written, and
running it again changes nothing.

A Project whose UI ADR records a different decision or a different Brand
contract hash needs --redesign. It writes a new UI ADR, marks the old one
replaced by it, and regenerates the token files and the AGENTS.md section.
It touches no other file. When the contract hash matches the UI ADR but a
token file on disk differs from what the contract generates, plain apply
restores the token file and reports it.

The UI ADR records the ShipKit commit from SHIPKIT_COMMIT, or else from
git rev-parse HEAD in the ShipKit checkout.

Options:
  --project <dir>      Project directory to write into (required)
  --brand <path>       Brand contract JSON (defaults to <project>/brand.json when an Adapter runs)
  --redesign           Replace the current UI ADR with a new one
${DECISION_HELP}

${SHARED_HELP}`,
  async run(args) {
    const values = parseOptions(args, OPTIONS);
    const context = sharedContext(values);
    const project = await openProject(values.project);
    const { input, catalog, decision } = await decideFromOptions(values, context);
    const commit = shipkitCommit();
    const entries = usedEntries(decision, catalog);
    const { brand, writes: tokens } = await tokenWrites(project, decision, values.brand);

    const driftedTokens = new Set<string>();
    const states = await Promise.all(
      tokens.map(async ({ path, content }): Promise<TokenState> => {
        const existing = await project.read(path);
        if (existing === undefined) return 'missing';
        if (existing === content) return 'unchanged';
        driftedTokens.add(path);
        return withoutHeader(existing) === withoutHeader(content) ? 'reworded' : 'changed';
      }),
    );
    const tokenState = (['changed', 'missing', 'reworded'] as const).find((state) => states.includes(state)) ?? 'unchanged';

    const adrs = await readAdrs(project);
    const previousBrand = adrs.current === undefined ? undefined : readBrandSnapshot(adrs.current.text);
    const adr = planUiAdr(
      adrs,
      (number, replaces) =>
        renderUiAdr({ number, replaces, input, decision, entries, brand, previousBrand, commit, today: context.today }),
      { redesign: values.redesign ?? false, tokens: tokenState, brandHash: brand?.hash },
    );
    const section = renderUiSection(decision, entries, adr.number);
    const writes: FileWrite[] = [
      ...adr.writes,
      ...tokens,
      { path: AGENTS_PATH, content: withUiSection(await project.read(AGENTS_PATH), section) },
    ];

    const rawResults = await writeProject(project, writes);
    const results: FileResult[] = rawResults.map((result) =>
      adrs.current !== undefined && !adr.replaced && result.status === 'updated' && driftedTokens.has(result.path)
        ? { ...result, status: 'restored', note: 'differs from what this contract generates' }
        : result,
    );
    console.log(context.json ? JSON.stringify({ decision, files: results }, null, 2) : formatResults(results));
  },
};
