import { hasIsoDateShape, type IsoDate, parseIsoDate } from './date.ts';
import { CheckError } from './errors.ts';

export const KINDS = ['design-system', 'behaviour-library', 'gallery', 'skill', 'css-framework'] as const;
export type Kind = (typeof KINDS)[number];

export const STATUSES = ['adopted', 'trial', 'watch', 'reference', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export type CatalogEntry = {
  name: string;
  kind: Kind;
  status: Status;
  purpose: string;
  link: string;
  license: string;
  lastReviewed: IsoDate;
};

export type Catalog = readonly CatalogEntry[];

const COLUMNS = ['name', 'kind', 'status', 'purpose', 'link', 'license', 'last_reviewed'] as const;

export class CatalogError extends CheckError {
  constructor(source: string, problems: readonly string[]) {
    super([`Invalid Catalog ${source}:`, ...problems.map((problem) => `  ${problem}`)].join('\n'));
  }
}

function tableCells(line: string): string[] | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return undefined;
  return trimmed
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll('\\|', '|').trim());
}

function member<T extends string>(allowed: readonly T[], value: string): T | undefined {
  return allowed.find((candidate) => candidate === value);
}

function parseRow(cells: string[]): CatalogEntry | string[] {
  if (cells.length !== COLUMNS.length) return [`expected ${COLUMNS.length} cells, found ${cells.length}`];
  const [name = '', kindText = '', statusText = '', purpose = '', link = '', license = '', reviewedText = ''] = cells;
  const problems: string[] = [];
  for (const [column, value] of Object.entries({ name, purpose, link, license })) {
    if (value === '') problems.push(`missing ${column}`);
  }
  const kind = member(KINDS, kindText);
  if (kind === undefined) problems.push(`unknown kind "${kindText}"; expected one of ${KINDS.join(', ')}`);
  const status = member(STATUSES, statusText);
  if (status === undefined) problems.push(`unknown status "${statusText}"; expected one of ${STATUSES.join(', ')}`);
  const lastReviewed = parseIsoDate(reviewedText);
  if (reviewedText === '') problems.push('missing last_reviewed');
  else if (lastReviewed === undefined) {
    const expected = hasIsoDateShape(reviewedText) ? 'valid date' : 'YYYY-MM-DD date';
    problems.push(`last_reviewed "${reviewedText}" is not a ${expected}`);
  }

  if (problems.length > 0 || kind === undefined || status === undefined || lastReviewed === undefined) return problems;
  return { name, kind, status, purpose, link, license, lastReviewed };
}

export function parseCatalog(markdown: string, source: string): Catalog {
  const lines = markdown.split('\n');
  const header = lines.findIndex((line) => tableCells(line)?.join('|') === COLUMNS.join('|'));
  if (header === -1) throw new CatalogError(source, [`no table with the columns ${COLUMNS.join(', ')}`]);

  const entries: CatalogEntry[] = [];
  const problems: string[] = [];
  for (let index = header + 2; index < lines.length; index++) {
    const cells = tableCells(lines[index] ?? '');
    if (cells === undefined) break;
    const label = `line ${index + 1}${cells[0] ? ` (${cells[0]})` : ''}`;
    const entry = parseRow(cells);
    if (Array.isArray(entry)) {
      problems.push(...entry.map((problem) => `${label}: ${problem}`));
      continue;
    }
    if (entries.some((existing) => existing.name === entry.name)) {
      problems.push(`${label}: duplicate name "${entry.name}"`);
      continue;
    }
    entries.push(entry);
  }
  if (problems.length > 0) throw new CatalogError(source, problems);
  return entries;
}
