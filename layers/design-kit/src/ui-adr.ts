import { tokenFile } from './adapters/registry.ts';
import type { CatalogEntry } from './catalog.ts';
import type { IsoDate } from './date.ts';
import { CheckError } from './errors.ts';
import type { FileWrite, Project } from './project.ts';
import type { DecideInput, Decision } from './rules.ts';

export const ADR_DIR = 'docs/adr';

export type UiAdr = { number: number; path: string; text: string };

export type AdrState = { highest: number; current: UiAdr | undefined };

export type BrandRecord = {
  name: string;
  contract: string;
  hash: string;
  tokens: ReadonlyMap<string, string>;
};

export type BrandSnapshot = {
  name?: string;
  contract?: string;
  hash?: string;
  tokens: ReadonlyMap<string, string>;
};

export type UiAdrInput = {
  number: number;
  input: DecideInput;
  decision: Decision;
  entries: readonly CatalogEntry[];
  brand?: BrandRecord;
  previousBrand?: BrandSnapshot;
  commit: string;
  today: IsoDate;
  replaces?: number;
};

export type AdrPlan = { number: number; writes: FileWrite[]; replaced: boolean };

// reworded: the token file differs from what the contract generates only in its generated header comment.
export type TokenState = 'unchanged' | 'reworded' | 'missing' | 'changed';

const ADR_FILE = /^(\d+)-.+\.md$/;
const UI_ADR_FILE = /^(\d+)-ui-stack\.md$/;
const BRAND_NAME_LINE = /^- Name: (.+)$/m;
const BRAND_CONTRACT_LINE = /^- Contract: `(.+)`$/m;
const BRAND_HASH_LINE = /^- Hash: `(sha256:[0-9a-f]{64})`$/m;
const BRAND_HEADING = /^## Brand$/m;
const BRAND_SECTION = /\n## Brand\n[\s\S]*?(?=\n## Source\n)/;
const SOURCE_HEADING = '\n## Source\n';
const BRAND_TOKEN_ROW = /^\| `([^`]+)` \| `([^`]+)` \|$/gm;

export const adrId = (number: number) => String(number).padStart(4, '0');

export const uiAdrPath = (number: number) => `${ADR_DIR}/${adrId(number)}-ui-stack.md`;

export function readBrandSnapshot(adr: string): BrandSnapshot | undefined {
  const start = adr.indexOf('\n## Brand\n');
  if (start === -1) return undefined;
  const end = adr.indexOf('\n## ', start + '\n## Brand\n'.length);
  const section = end === -1 ? adr.slice(start) : adr.slice(start, end);
  const tokens = new Map<string, string>();
  for (const match of section.matchAll(BRAND_TOKEN_ROW)) {
    const [, key, value] = match;
    if (key !== undefined && value !== undefined) tokens.set(key, value);
  }
  return {
    name: BRAND_NAME_LINE.exec(section)?.[1],
    contract: BRAND_CONTRACT_LINE.exec(section)?.[1],
    hash: BRAND_HASH_LINE.exec(section)?.[1],
    tokens,
  };
}

export function readBrandHash(adr: string): string | undefined {
  return readBrandSnapshot(adr)?.hash ?? BRAND_HASH_LINE.exec(adr)?.[1];
}

export async function readAdrs(project: Project): Promise<AdrState> {
  const names = await project.list(ADR_DIR);
  const numbers = names.flatMap((name) => ADR_FILE.exec(name)?.[1] ?? []).map(Number);
  const uiNumbers = names.flatMap((name) => UI_ADR_FILE.exec(name)?.[1] ?? []).map(Number);
  const highest = Math.max(0, ...numbers);
  const latestUi = Math.max(0, ...uiNumbers);
  if (latestUi === 0) return { highest, current: undefined };
  const path = uiAdrPath(latestUi);
  const text = (await project.read(path)) ?? '';
  return { highest, current: { number: latestUi, path, text } };
}

function decisionSection(adr: string): string {
  const start = adr.indexOf('\n## Decision\n');
  if (start === -1) return '';
  const brandChanges = adr.indexOf('\n### Brand changes\n', start);
  const consequences = adr.indexOf('\n## Consequences\n', start);
  const end = brandChanges !== -1 && (consequences === -1 || brandChanges < consequences) ? brandChanges : consequences;
  return end === -1 ? '' : adr.slice(start, end);
}

function sameDecision(existing: UiAdr, rendered: string): boolean {
  return decisionSection(existing.text) === decisionSection(rendered);
}

// Adds the rendered ADR's Brand section to a UI ADR written before the design kit recorded the contract hash.
function withBrandSection(existing: UiAdr, rendered: string): string {
  const section = BRAND_SECTION.exec(rendered)?.[0];
  const at = existing.text.indexOf(SOURCE_HEADING);
  if (section === undefined || at === -1) return existing.text;
  return existing.text.slice(0, at) + section + existing.text.slice(at);
}

const adrLink = (number: number) => `[UI ADR ${adrId(number)}](${adrId(number)}-ui-stack.md)`;

function markReplaced(existing: UiAdr, number: number): string {
  const status = /^Status: .*$/m;
  if (!status.test(existing.text)) {
    throw new CheckError(`${existing.path} has no "Status:" line to mark as replaced. Add one by hand. Nothing was written.`);
  }
  return existing.text.replace(status, `Status: replaced by ${adrLink(number)}`);
}

export function planUiAdr(
  adrs: AdrState,
  render: (number: number, replaces?: number) => string,
  { redesign, tokens, brandHash }: { redesign: boolean; tokens: TokenState; brandHash: string | undefined },
): AdrPlan {
  const next = adrs.highest + 1;
  const current = adrs.current;
  if (current === undefined) {
    return { number: next, writes: [{ path: uiAdrPath(next), content: render(next) }], replaced: false };
  }
  const rendered = render(next);
  const same = sameDecision(current, rendered);
  const recordedHash = readBrandHash(current.text);
  if (recordedHash === undefined && BRAND_HEADING.test(current.text)) {
    throw new CheckError(
      `${current.path} has a Brand section without a valid "- Hash:" line. Fix or remove that section by hand. Nothing was written.`,
    );
  }
  const legacy = recordedHash === undefined && brandHash !== undefined;
  const brandChanged = recordedHash !== undefined ? recordedHash !== brandHash : legacy && tokens === 'changed';
  // A legacy UI ADR gains the hash once its tokens show the contract is the one it recorded.
  const migrate = legacy && (tokens === 'unchanged' || tokens === 'reworded');
  const keepText = migrate ? withBrandSection(current, rendered) : current.text;
  const keep: AdrPlan = { number: current.number, writes: [{ path: current.path, content: keepText }], replaced: false };
  if (!redesign) {
    if (!same) {
      throw new CheckError(
        `${current.path} already records a different UI decision. Rerun with --redesign to replace it. Nothing was written.`,
      );
    }
    if (brandChanged) {
      throw new CheckError('The Brand contract changed. Rerun with --redesign so a new UI ADR records it. Nothing was written.');
    }
    return keep;
  }
  if (same && !brandChanged) return keep;
  return {
    number: next,
    writes: [
      { path: uiAdrPath(next), content: render(next, current.number) },
      { path: current.path, content: markReplaced(current, next) },
    ],
    replaced: true,
  };
}

function brandChangeLines(brand: BrandRecord | undefined, previous: BrandSnapshot | undefined): string[] {
  if (brand === undefined) return [];
  if (previous?.hash !== undefined && previous.hash === brand.hash) return [];
  const summary: string[] = [];
  if (previous === undefined || previous.tokens.size === 0) {
    summary.push('- Previous UI ADR did not record a Brand token snapshot.');
  } else {
    if (previous.name !== undefined && previous.name !== brand.name) {
      summary.push(`- Renamed brand: "${previous.name}" -> "${brand.name}"`);
    }
    const added: string[] = [];
    const removed: string[] = [];
    const changed: string[] = [];
    for (const [key, value] of brand.tokens) {
      const old = previous.tokens.get(key);
      if (old === undefined) added.push(`- Added \`${key}\`: \`${value}\``);
      else if (old !== value) changed.push(`- Changed \`${key}\`: \`${old}\` -> \`${value}\``);
    }
    for (const [key, old] of previous.tokens) {
      if (!brand.tokens.has(key)) removed.push(`- Removed \`${key}\` (was \`${old}\`)`);
    }
    summary.push(...added, ...removed, ...changed);
  }
  return ['### Brand changes', '', `Brand contract \`${brand.contract}\` ("${brand.name}"):`, '', ...summary, ''];
}

export function renderUiAdr({
  number,
  input,
  decision,
  entries,
  brand,
  previousBrand,
  commit,
  today,
  replaces,
}: UiAdrInput): string {
  return [
    `# ${number}. UI stack`,
    '',
    'Status: accepted',
    '',
    `Date: ${today}`,
    '',
    '## Context',
    '',
    "The ShipKit design kit chose this Project's UI stack from these inputs and its Catalog:",
    '',
    `- Template: ${input.template}`,
    `- Surface: ${input.surface}`,
    `- Admin: ${input.admin}`,
    `- Look: ${input.look}`,
    `- Allowed trial entries: ${input.allowTrials.join(', ') || 'none'}`,
    '',
    ...(replaces === undefined
      ? []
      : [`This redesign replaces ${adrLink(replaces)}.`, '']),
    '## Decision',
    '',
    '| Surface | Stack | Adapter |',
    '| --- | --- | --- |',
    ...decision.surfaces.map((surface) => `| ${surface.surface} | ${surface.stack} | ${surface.adapter ?? 'none'} |`),
    '',
    `Reason: ${decision.reason}`,
    '',
    'Catalog entries used:',
    '',
    '| Name | Kind | Status | Link |',
    '| --- | --- | --- | --- |',
    ...entries.map((entry) => `| ${entry.name} | ${entry.kind} | ${entry.status} | ${entry.link} |`),
    '',
    ...(replaces === undefined ? [] : brandChangeLines(brand, previousBrand)),
    '## Consequences',
    '',
    ...decision.surfaces.flatMap(({ surface, adapter }) => {
      const output = tokenFile(adapter);
      return output === undefined
        ? []
        : [`- The ${surface} tokens live in \`${output}\`, generated from the Brand contract by the \`${adapter}\` Adapter.`];
    }),
    '- The UI section in `AGENTS.md` names these tools for agents, and `design-kit apply` keeps it current.',
    '- Changing the stack or the brand takes `design-kit apply --redesign`, which writes a new UI ADR that replaces this one.',
    '',
    ...(brand === undefined
      ? []
      : [
          '## Brand',
          '',
          `- Name: ${brand.name}`,
          `- Contract: \`${brand.contract}\``,
          `- Hash: \`${brand.hash}\``,
          '',
          '| Token | Value |',
          '| --- | --- |',
          ...[...brand.tokens].map(([key, value]) => `| \`${key}\` | \`${value}\` |`),
          '',
        ]),
    '## Source',
    '',
    `The design kit came from ShipKit commit \`${commit}\`.`,
    '',
  ].join('\n');
}
