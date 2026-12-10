import type { Catalog, CatalogEntry } from './catalog.ts';
import { CheckError } from './errors.ts';

export const TEMPLATES = ['astro-site', 'nextjs-app'] as const;
export type Template = (typeof TEMPLATES)[number];

export const SURFACES = ['content-site', 'app', 'server-rendered'] as const;
export type Surface = (typeof SURFACES)[number];

export const ADMINS = ['none', 'small', 'large'] as const;
export type Admin = (typeof ADMINS)[number];

export const LOOKS = ['client', 'own-brand', 'internal'] as const;
export type Look = (typeof LOOKS)[number];

export const ADAPTERS = ['tailwind-theme', 'plain-css'] as const;
export type Adapter = (typeof ADAPTERS)[number];

export type DecideInput = {
  template: Template;
  surface: Surface;
  admin: Admin;
  look: Look;
  allowTrials: readonly string[];
};

export type SurfaceDecision = {
  surface: Surface;
  stack: string;
  adapter: Adapter | null;
  catalogEntries: readonly string[];
};

export type Decision = {
  surfaces: readonly SurfaceDecision[];
  reason: string;
};

type Rule = {
  when: Partial<Pick<DecideInput, 'template' | 'surface' | 'admin' | 'look'>>;
  surfaces: readonly SurfaceDecision[];
  why: string;
};

const RULES: readonly Rule[] = [
  {
    when: { template: 'astro-site', surface: 'content-site', admin: 'none', look: 'client' },
    surfaces: [
      {
        surface: 'content-site',
        stack: 'astro-site tokens and primitives',
        adapter: 'tailwind-theme',
        catalogEntries: ['Stageshow'],
      },
    ],
    why: "A client content site on the Astro site Template keeps the Template's own tokens and primitives, so it carries the client's brand instead of a shared design system.",
  },
];

function matches(rule: Rule, input: DecideInput): boolean {
  return (['template', 'surface', 'admin', 'look'] as const).every(
    (field) => rule.when[field] === undefined || rule.when[field] === input[field],
  );
}

function usableEntry(name: string, catalog: Catalog, allowTrials: readonly string[]): CatalogEntry {
  const entry = catalog.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new CheckError(`The decision needs "${name}", which the Catalog does not list.`);
  if (entry.status === 'adopted' || (entry.status === 'trial' && allowTrials.includes(name))) return entry;
  throw new CheckError(
    `The decision needs "${name}", which is ${entry.status} in the Catalog. Only adopted entries, and trial entries the Project allows, can be used.`,
  );
}

export function decide(input: DecideInput, catalog: Catalog): Decision {
  const rule = RULES.find((candidate) => matches(candidate, input));
  if (rule === undefined) {
    throw new CheckError(
      `No decision rule covers template ${input.template}, surface ${input.surface}, admin ${input.admin}, look ${input.look}.`,
    );
  }
  const { surfaces } = rule;
  const entries = [...new Set(surfaces.flatMap((surface) => surface.catalogEntries))].map((name) =>
    usableEntry(name, catalog, input.allowTrials),
  );
  const adapters = [...new Set(surfaces.flatMap((surface) => (surface.adapter === null ? [] : [surface.adapter])))];
  const entryList = entries.map((entry) => `${entry.name} (${entry.status})`).join(', ') || 'none';
  return {
    surfaces,
    reason: `${rule.why} Catalog entries: ${entryList}. Adapter: ${adapters.join(', ') || 'none'}.`,
  };
}
