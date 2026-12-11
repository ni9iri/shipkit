import { tokenFile } from './adapters/registry.ts';
import type { CatalogEntry } from './catalog.ts';
import type { IsoDate } from './date.ts';
import { CheckError } from './errors.ts';
import type { FileWrite, Project } from './project.ts';
import type { DecideInput, Decision } from './rules.ts';

export const ADR_DIR = 'docs/adr';

export type UiAdr = { number: number; path: string; text: string };

export type AdrState = { highest: number; current: UiAdr | undefined };

export type BrandRecord = { name: string; hash: string };

export type UiAdrInput = {
  number: number;
  input: DecideInput;
  decision: Decision;
  entries: readonly CatalogEntry[];
  brand?: BrandRecord;
  commit: string;
  today: IsoDate;
  replaces?: number;
};

export type AdrPlan = { number: number; writes: FileWrite[]; replaced: boolean };

export type TokenState = 'unchanged' | 'missing' | 'changed';

const ADR_FILE = /^(\d+)-.+\.md$/;
const UI_ADR_FILE = /^(\d+)-ui-stack\.md$/;
const BRAND_HASH_LINE = /^- Hash: `(sha256:[0-9a-f]{64})`$/m;

export const adrId = (number: number) => String(number).padStart(4, '0');

export const uiAdrPath = (number: number) => `${ADR_DIR}/${adrId(number)}-ui-stack.md`;

export function readBrandHash(adr: string): string | undefined {
  return BRAND_HASH_LINE.exec(adr)?.[1];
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
  const end = adr.indexOf('\n## Consequences\n', start);
  return start === -1 || end === -1 ? '' : adr.slice(start, end);
}

function sameDecision(existing: UiAdr, rendered: string): boolean {
  return decisionSection(existing.text) === decisionSection(rendered);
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
  const same = sameDecision(current, render(next));
  const recordedHash = readBrandHash(current.text);
  const brandChanged =
    recordedHash !== undefined ? recordedHash !== brandHash : brandHash !== undefined && tokens === 'changed';
  const keep: AdrPlan = { number: current.number, writes: [{ path: current.path, content: current.text }], replaced: false };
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

export function renderUiAdr({ number, input, decision, entries, brand, commit, today, replaces }: UiAdrInput): string {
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
      : ['## Brand', '', `- Name: ${brand.name}`, `- Hash: \`${brand.hash}\``, '']),
    '## Source',
    '',
    `The design kit came from ShipKit commit \`${commit}\`.`,
    '',
  ].join('\n');
}
