import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// The step the astro-site add-ons share: switching a Project from static assets only to static
// assets plus a Worker, and applying a checked list of edits to it. layers/astro-forms and
// layers/astro-admin both use it, in either order; whichever runs first makes the switch.

/** The adapter version the add-ons are tested with. */
export const ADAPTER = { name: '@astrojs/cloudflare', version: '14.4.9' } as const;

/** Replaces the one occurrence of `from` in a Project file with `to`. */
export type Edit = { path: string; from: string; to: string };

export class ApplyError extends Error {}

const snippets = fileURLToPath(new URL('../snippets/', import.meta.url));

/** Every file under a directory, relative to it. */
export function filesUnder(dir: string): string[] {
  const walk = (at: string): string[] =>
    readdirSync(at, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(at, entry.name)) : [relative(dir, join(at, entry.name))],
    );
  return walk(dir).sort();
}

/** The next free ADR number in a Project's `docs/adr/`, as `0003`. */
export function nextAdr(project: string): string {
  const numbers = readdirSync(join(project, 'docs/adr'))
    .map((file) => /^(\d{4})-/.exec(file)?.[1])
    .filter((number) => number !== undefined)
    .map(Number);
  return String(Math.max(0, ...numbers) + 1).padStart(4, '0');
}

/** Whether the Project already runs a Worker: an add-on switched it to the Cloudflare adapter. */
export function hasWorker(project: string): boolean {
  const json = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'));
  return ADAPTER.name in (json.dependencies ?? {});
}

/** The edits that move a static Project onto the Cloudflare adapter, with every page still prerendered. */
export function workerEdits(): Edit[] {
  const at = (path: string, from: string, to: string): Edit => ({ path, from, to });
  return [
    at(
      'astro.config.ts',
      "import sitemap from '@astrojs/sitemap';",
      "import cloudflare from '@astrojs/cloudflare';\nimport sitemap from '@astrojs/sitemap';",
    ),
    at(
      'astro.config.ts',
      "  output: 'static',\n",
      [
        "  output: 'static',",
        '  // Pages stay prerendered; only routes with `prerender = false` run on the Worker, and',
        '  // `run_worker_first` in scripts/wrangler-config.ts sends their paths to it. Images are',
        '  // optimized at build time, and sessions are off, so the Worker needs no KV binding.',
        "  adapter: cloudflare({ imageService: 'compile' }),",
        '  session: false,',
        '',
      ].join('\n'),
    ),
    at(
      'astro.config.ts',
      "    format: 'directory',\n",
      [
        "    format: 'directory',",
        "    // dist/ holds only static assets, as before; the Worker's code and its built wrangler.json go",
        '    // to dist-worker/, outside the assets directory.',
        "    client: './',",
        "    server: '../dist-worker/',",
        '',
      ].join('\n'),
    ),
    // wrangler.jsonc is generated, with arrays as JSON.stringify writes them, and `npm run check`
    // already holds it to the generator's output.
    at('biome.json', '"includes": ["**", "!**/*.md"]', '"includes": ["**", "!**/*.md", "!wrangler.jsonc"]'),
    at('tsconfig.json', '"exclude": ["dist", "tests/fixtures"]', '"exclude": ["dist", "dist-worker", "tests/fixtures"]'),
    at('.gitignore', 'dist/\n', 'dist/\ndist-worker/\n'),
    at('.gitignore', '.env\n', '.env\n.dev.vars\n'),
    at(
      '.github/workflows/deploy.yml',
      '          PUBLIC_CF_ANALYTICS_TOKEN: ${{ vars.PUBLIC_CF_ANALYTICS_TOKEN }}\n',
      [
        '          PUBLIC_CF_ANALYTICS_TOKEN: ${{ vars.PUBLIC_CF_ANALYTICS_TOKEN }}',
        '          # Builds env.production. The deploy below uses the built config and ignores --env.',
        '          CLOUDFLARE_ENV: production',
        '',
      ].join('\n'),
    ),
    at('.github/workflows/deploy.yml', 'run: npx wrangler deploy --env production', 'run: npx wrangler deploy'),
    at('docs/deploy.md', '## Checks after a deploy\n', `${readFileSync(join(snippets, 'deploy.md'), 'utf8')}## Checks after a deploy\n`),
    at(
      'AGENTS.md',
      'This is a static Astro site, deployed as Cloudflare Workers static assets.',
      'This is an Astro site, deployed as Cloudflare Workers static assets plus a Worker. Every page is prerendered except the routes that `run_worker_first` in `scripts/wrangler-config.ts` sends to the Worker; the sections below say which.',
    ),
    at(
      'AGENTS.md',
      '| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker and for `--env production`. Needs no credentials. |',
      '| `npm run deploy:dry-run` | `wrangler deploy --dry-run` for the preview Worker, then for a build with `CLOUDFLARE_ENV=production`, then rebuilds the preview. Needs no credentials. |',
    ),
  ];
}

const WORKER_FIRST = /^ {6}run_worker_first: (\[.*\]),\n/m;
const NOT_FOUND = "      not_found_handling: '404-page',\n";

/**
 * Adds paths to `run_worker_first` in the Worker config generator. Workers static assets answer a
 * request for a path with no asset (such as a browser's form post) itself, with a 404 page or a
 * 405, unless the path runs the Worker first. The list stays sorted, so the order add-ons are
 * applied in doesn't change it.
 */
export function workerFirstEdit(project: string, paths: readonly string[]): Edit {
  const path = 'scripts/wrangler-config.ts';
  const source = readFileSync(join(project, path), 'utf8');
  const line = (list: readonly string[]) =>
    `      run_worker_first: [${[...new Set(list)]
      .sort()
      .map((item) => `'${item}'`)
      .join(', ')}],\n`;
  const current = WORKER_FIRST.exec(source);
  if (current?.[1] === undefined) return { path, from: NOT_FOUND, to: `${NOT_FOUND}${line(paths)}` };
  const listed = JSON.parse(current[1].replaceAll("'", '"')) as string[];
  return { path, from: current[0], to: line([...listed, ...paths]) };
}

/**
 * Applies edits in order to an in-memory copy of the files they touch, `added` holding the new
 * files about to be copied in. Each edit needs its `from` exactly once in the file as the edits
 * before it left it, so a Project that drifted from what an add-on expects is caught before any
 * file changes.
 */
export function planEdits(
  project: string,
  edits: readonly Edit[],
  added: ReadonlyMap<string, string> = new Map(),
): { files: Map<string, string>; drift: string[] } {
  const files = new Map<string, string>();
  const drift: string[] = [];
  for (const edit of edits) {
    const file = join(project, edit.path);
    const current =
      files.get(edit.path) ?? added.get(edit.path) ?? (existsSync(file) ? readFileSync(file, 'utf8') : undefined);
    if (current === undefined) {
      drift.push(`${edit.path} is missing.`);
      continue;
    }
    const count = current.split(edit.from).length - 1;
    if (count !== 1) {
      drift.push(`${edit.path} holds ${JSON.stringify(edit.from)} ${count} times, not once.`);
      continue;
    }
    files.set(edit.path, current.replace(edit.from, () => edit.to));
  }
  return { files, drift };
}

/** Edits package.json in place, keeping the dependencies sorted. */
export function editPackageJson(project: string, edit: (json: PackageJson) => void): void {
  const file = join(project, 'package.json');
  const json = JSON.parse(readFileSync(file, 'utf8')) as PackageJson;
  edit(json);
  json.dependencies = Object.fromEntries(Object.entries(json.dependencies).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}

export interface PackageJson {
  dependencies: Record<string, string>;
  scripts: Record<string, string>;
  [key: string]: unknown;
}

export interface Change {
  /** Where the change's edits live, named in a drift error. */
  source: string;
  /** Directories whose files are copied into the Project as they are. */
  copy?: readonly string[];
  /** Further new files, by Project path. */
  write?: Readonly<Record<string, string>>;
  edits: readonly Edit[];
  packageJson?: (json: PackageJson) => void;
}

/**
 * Copies a change's files and applies its edits, which may edit the copied files too. All of it is
 * checked before any file changes: an edit whose text the Project no longer holds once, or a new
 * file the Project already has, fails the whole change with every problem named.
 */
export function applyChange(project: string, change: Change): void {
  const added = new Map([
    ...(change.copy ?? []).flatMap((dir) =>
      filesUnder(dir).map((path): [string, string] => [path, readFileSync(join(dir, path), 'utf8')]),
    ),
    ...Object.entries(change.write ?? {}),
  ]);
  const { files, drift } = planEdits(project, change.edits, added);
  const clashes = [...added.keys()].filter((path) => existsSync(join(project, path))).map((path) => `${path} already exists.`);
  if (drift.length + clashes.length > 0) {
    throw new ApplyError(
      `The Project no longer matches the edits in ${change.source}:\n${[...drift, ...clashes].join('\n')}`,
    );
  }
  for (const [path, content] of new Map([...added, ...files])) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), content);
  }
  if (change.packageJson) editPackageJson(project, change.packageJson);
}

export interface AddOn extends Change {
  /** Paths the Worker must answer before static assets. */
  workerFirst: readonly string[];
}

/**
 * Applies an add-on: the Worker switch first when the Project has no Worker yet, then the add-on's
 * `run_worker_first` paths and edits, which may anchor on the switch's text. Then it regenerates
 * `wrangler.jsonc`. Run `npm install` afterwards.
 */
export function applyAddOn(project: string, addOn: AddOn): void {
  const switching = !hasWorker(project);
  applyChange(project, {
    ...addOn,
    edits: [...(switching ? workerEdits() : []), workerFirstEdit(project, addOn.workerFirst), ...addOn.edits],
    packageJson: (json) => {
      if (switching) {
        json.dependencies[ADAPTER.name] = ADAPTER.version;
        json.scripts['deploy:dry-run'] =
          'wrangler deploy --dry-run && CLOUDFLARE_ENV=production astro build && wrangler deploy --dry-run && astro build';
      }
      addOn.packageJson?.(json);
    },
  });
  regenerateWranglerConfig(project);
}

/** Rewrites `wrangler.jsonc` from the Project's generator, as `npm run wrangler:config` does. */
export function regenerateWranglerConfig(project: string): void {
  execFileSync(process.execPath, ['scripts/wrangler-config.ts'], { cwd: project, stdio: 'pipe' });
}
