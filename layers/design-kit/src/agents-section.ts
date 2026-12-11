import { tokenFile } from './adapters/registry.ts';
import type { CatalogEntry } from './catalog.ts';
import { CheckError } from './errors.ts';
import type { Decision, SurfaceDecision } from './rules.ts';
import { adrId, uiAdrPath } from './ui-adr.ts';

export const AGENTS_PATH = 'AGENTS.md';

const BEGIN = '<!-- BEGIN:shipkit-ui -->';
const END = '<!-- END:shipkit-ui -->';

export function renderUiSection(decision: Decision, entries: readonly CatalogEntry[], adrNumber: number): string {
  const astroOnly = decision.surfaces.every((surface) => surface.stack.startsWith('astro-site'));
  return [
    BEGIN,
    '',
    '## UI stack',
    '',
    `The ShipKit design kit writes this section and \`design-kit apply\` replaces it. The decision and its reason are in [UI ADR ${adrId(adrNumber)}](${uiAdrPath(adrNumber)}).`,
    '',
    ...decision.surfaces.map(surfaceLine),
    '',
    ...(entries.length === 0
      ? []
      : [
          'Build UI with these tools, and read their docs before using one:',
          '',
          ...entries.map((entry) => entryLine(entry, astroOnly)),
          '',
        ]),
    'Add no other UI library. Changing the stack takes `design-kit apply --redesign`, which writes a new UI ADR.',
    '',
    END,
  ].join('\n');
}

function entryLine(entry: CatalogEntry, astroOnly: boolean): string {
  const base = `- [${entry.name}](${entry.link}) (${entry.kind}): ${entry.purpose}`;
  if (astroOnly && entry.kind === 'skill') {
    return `${base} Use it offline in a separate sandbox to produce static assets; do not install React or any component library into this Astro site.`;
  }
  return base;
}

function surfaceLine({ surface, stack, adapter }: SurfaceDecision): string {
  const output = tokenFile(adapter);
  if (output === undefined) return `- **${surface}**: ${stack}.`;
  return `- **${surface}**: ${stack}. Tokens: \`${output}\`, generated from the Brand contract by the \`${adapter}\` Adapter. Change the contract and run \`design-kit apply --redesign\`; edits to the file are overwritten.`;
}

const count = (text: string, marker: string) => text.split(marker).length - 1;

export function withUiSection(agents: string | undefined, section: string): string {
  if (agents === undefined) return `${section}\n`;
  const begin = agents.indexOf(BEGIN);
  const end = agents.indexOf(END);
  if (begin === -1 && end === -1) return `${agents.endsWith('\n') ? agents : `${agents}\n`}\n${section}\n`;
  if (count(agents, BEGIN) !== 1 || count(agents, END) !== 1 || end < begin) {
    throw new CheckError(`${AGENTS_PATH}: expected one ${BEGIN} ... ${END} section. Fix the markers by hand. Nothing was written.`);
  }
  return `${agents.slice(0, begin)}${section}${agents.slice(end + END.length)}`;
}
