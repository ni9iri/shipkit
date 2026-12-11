import type { CatalogEntry } from './catalog.ts';
import { CheckError } from './errors.ts';
import type { Decision } from './rules.ts';
import { adrId, uiAdrPath } from './ui-adr.ts';

export const AGENTS_PATH = 'AGENTS.md';

const BEGIN = '<!-- BEGIN:shipkit-ui -->';
const END = '<!-- END:shipkit-ui -->';

export function renderUiSection(decision: Decision, entries: readonly CatalogEntry[], adrNumber: number): string {
  return [
    BEGIN,
    '',
    '## UI stack',
    '',
    `The ShipKit design kit writes this section and \`design-kit apply\` replaces it. The decision and its reason are in [UI ADR ${adrId(adrNumber)}](${uiAdrPath(adrNumber)}).`,
    '',
    ...decision.surfaces.map((surface) => `- **${surface.surface}**: ${surface.stack}.`),
    '',
    'Build UI with these tools, and read their docs before using one:',
    '',
    ...entries.map((entry) => `- [${entry.name}](${entry.link}) (${entry.kind}): ${entry.purpose}`),
    '',
    'Add no other UI library. Changing the stack takes a new UI ADR.',
    '',
    END,
  ].join('\n');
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
