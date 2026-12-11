import type { Catalog } from '../catalog.ts';
import { type Command, type Context, loadCatalog, oneOf, parseOptions, SHARED_HELP, sharedContext } from '../cli.ts';
import { UsageError } from '../errors.ts';
import { ADMINS, type DecideInput, type Decision, decide, GATING_ENTRIES, LOOKS, SURFACES, TEMPLATES } from '../rules.ts';

export const DECISION_OPTIONS = {
  template: { type: 'string' },
  surface: { type: 'string' },
  admin: { type: 'string' },
  look: { type: 'string' },
  'allow-trial': { type: 'string', multiple: true },
} as const;

function checkAllowedTrials(allowTrials: readonly string[], catalog: Catalog): void {
  const trials = catalog.filter((entry) => entry.status === 'trial').map((entry) => entry.name);
  const adoptedSinceTrial = catalog
    .filter((entry) => entry.status === 'adopted' && GATING_ENTRIES.includes(entry.name))
    .map((entry) => entry.name);
  const unknown = allowTrials.find((name) => !trials.includes(name) && !adoptedSinceTrial.includes(name));
  if (unknown !== undefined) {
    throw new UsageError(
      `Unknown --allow-trial "${unknown}". Allowed values (trial entries in the Catalog): ${trials.join(', ') || 'none'}.`,
    );
  }
}

export const DECISION_HELP = `  --template <t>       ${TEMPLATES.join(' | ')} (none: a server-rendered tool with no framework)
  --surface <s>        ${SURFACES.join(' | ')}
  --look <l>           ${LOOKS.join(' | ')}
  --admin <a>          ${ADMINS.join(' | ')} (default: none)
  --allow-trial <name> Let the decision use this trial Catalog entry (repeatable)`;

type DecisionValues = {
  template?: string;
  surface?: string;
  admin?: string;
  look?: string;
  'allow-trial'?: string[];
};

export async function decideFromOptions(values: DecisionValues, context: Context) {
  const input: DecideInput = {
    template: oneOf('template', values.template, TEMPLATES),
    surface: oneOf('surface', values.surface, SURFACES),
    admin: oneOf('admin', values.admin ?? 'none', ADMINS),
    look: oneOf('look', values.look, LOOKS),
    allowTrials: values['allow-trial'] ?? [],
  };
  const catalog = await loadCatalog(context.catalogPath);
  checkAllowedTrials(input.allowTrials, catalog);
  return { input, catalog, decision: decide(input, catalog) };
}

function formatDecision(input: DecideInput, decision: Decision): string {
  const header = `Template ${input.template}, surface ${input.surface}, admin ${input.admin}, look ${input.look}`;
  const surfaces = decision.surfaces.map((surface) =>
    [
      surface.surface,
      `  stack            ${surface.stack}`,
      `  adapter          ${surface.adapter ?? 'none'}`,
      `  catalog entries  ${surface.catalogEntries.join(', ') || 'none'}`,
    ].join('\n'),
  );
  return [header, ...surfaces, `Reason: ${decision.reason}`].join('\n\n');
}

export const decideCommand: Command = {
  name: 'decide',
  summary: 'Print the UI stack decision for a Project',
  help: `Usage: design-kit decide --template <t> --surface <s> --look <l> [options]

Print the UI stack decision: for each surface, the stack, the Adapter that
turns the Brand contract into its tokens, and the Catalog entries it uses.

Options:
${DECISION_HELP}

${SHARED_HELP}`,
  async run(args) {
    const values = parseOptions(args, DECISION_OPTIONS);
    const context = sharedContext(values);
    const { input, decision } = await decideFromOptions(values, context);
    console.log(context.json ? JSON.stringify(decision, null, 2) : formatDecision(input, decision));
  },
};
