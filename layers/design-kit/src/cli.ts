import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { type Catalog, parseCatalog } from './catalog.ts';
import { currentIsoDate, type IsoDate, parseIsoDate } from './date.ts';
import { UsageError } from './errors.ts';

export type Command = {
  name: string;
  summary: string;
  help: string;
  run: (args: string[]) => Promise<void>;
};

export type Context = {
  catalogPath: string;
  today: IsoDate;
  json: boolean;
};

const SHARED_OPTIONS = {
  catalog: { type: 'string' },
  today: { type: 'string' },
  json: { type: 'boolean' },
} as const satisfies ParseArgsOptionsConfig;

export const SHARED_HELP = `Shared options:
  --catalog <path>     Catalog to read (default: the bundled catalog.md)
  --today <YYYY-MM-DD> Date to treat as today (default: the current date)
  --json               Print machine-readable JSON
  --help               Show this help`;

const BUNDLED_CATALOG = fileURLToPath(new URL('../catalog.md', import.meta.url));

function parseStrict<T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, strict: true, tokens: true });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

export function parseOptions<T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  const all = { ...SHARED_OPTIONS, ...options };
  const { values, tokens } = parseStrict(args, all);
  const seen = new Set<string>();
  for (const token of tokens ?? []) {
    if (token.kind !== 'option') continue;
    const option = all[token.name];
    if (option?.type !== 'string' || option.multiple) continue;
    if (seen.has(token.name)) throw new UsageError(`--${token.name} was given more than once.`);
    seen.add(token.name);
  }
  return values;
}

export function sharedContext(values: { catalog?: string; today?: string; json?: boolean }): Context {
  let today = currentIsoDate();
  if (values.today !== undefined) {
    const parsed = parseIsoDate(values.today);
    if (parsed === undefined) throw new UsageError(`--today "${values.today}" is not a YYYY-MM-DD date.`);
    today = parsed;
  }
  return { catalogPath: values.catalog ?? BUNDLED_CATALOG, today, json: values.json ?? false };
}

export function oneOf<T extends string>(option: string, value: string | undefined, allowed: readonly T[]): T {
  const match = allowed.find((candidate) => candidate === value);
  if (match !== undefined) return match;
  const problem = value === undefined ? `Missing --${option}` : `Unknown --${option} "${value}"`;
  throw new UsageError(`${problem}. Allowed values: ${allowed.join(', ')}.`);
}

export async function loadCatalog(path: string): Promise<Catalog> {
  let markdown: string;
  try {
    markdown = await readFile(path, 'utf8');
  } catch {
    throw new UsageError(`--catalog: cannot read ${path}.`);
  }
  return parseCatalog(markdown, path);
}
