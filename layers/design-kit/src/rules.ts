import type { Catalog, CatalogEntry } from './catalog.ts';
import { CheckError, UsageError } from './errors.ts';

export const TEMPLATES = ['astro-site', 'nextjs-app', 'none'] as const;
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
  when: Partial<Pick<DecideInput, 'template' | 'surface' | 'admin' | 'look'>> & { usable?: string };
  surfaces: readonly SurfaceDecision[];
  why: string;
};

const SITE_TOKENS: SurfaceDecision = {
  surface: 'content-site',
  stack: 'astro-site tokens and primitives',
  adapter: 'tailwind-theme',
  catalogEntries: ['Stageshow'],
};

const DAISYUI_APP: SurfaceDecision = {
  surface: 'app',
  stack: 'nextjs-app Template with DaisyUI components',
  adapter: 'tailwind-theme',
  catalogEntries: ['DaisyUI'],
};

const RULES: readonly Rule[] = [
  {
    when: { template: 'astro-site', surface: 'content-site', admin: 'none' },
    surfaces: [SITE_TOKENS],
    why: "A content site on the Astro site Template keeps the Template's own tokens and primitives, so it carries the Project's brand instead of a shared design system.",
  },
  {
    when: { template: 'astro-site', surface: 'content-site', admin: 'small' },
    surfaces: [{ ...SITE_TOKENS, stack: "astro-site tokens and primitives, admin in the site with the design kit's form controls" }],
    why: "A small admin (about three screens or fewer) stays inside the Astro site and uses the design kit's form controls, so the Project deploys one surface.",
  },
  {
    when: { template: 'astro-site', surface: 'content-site', admin: 'large' },
    surfaces: [SITE_TOKENS, DAISYUI_APP],
    why: 'A large admin becomes a separate app from the nextjs-app Template beside the Astro site. The Brand contract is copied into the separate app, so both surfaces share the brand while each uses its own stack. The separate app stays on DaisyUI because Astryx has no theme Adapter yet, so the copied Brand contract could not be applied.',
  },
  {
    when: { template: 'nextjs-app', surface: 'content-site' },
    surfaces: [
      {
        surface: 'app',
        stack: 'one nextjs-app: Brand contract tokens with Tailwind on public pages, DaisyUI components on app screens',
        adapter: 'tailwind-theme',
        catalogEntries: ['DaisyUI'],
      },
    ],
    why: 'A Project already on Next.js stays one app: its public pages use the Brand contract tokens with Tailwind and its app screens use the component system.',
  },
  {
    when: { template: 'nextjs-app', surface: 'app', usable: 'Astryx' },
    surfaces: [
      {
        surface: 'app',
        stack: 'nextjs-app Template with Astryx components (neutral theme)',
        adapter: null,
        catalogEntries: ['Astryx'],
      },
    ],
    why: 'An app or dashboard gets a component system, and Astryx is available to this Project. Astryx has no theme Adapter yet, so it keeps its neutral theme.',
  },
  {
    when: { template: 'nextjs-app', surface: 'app' },
    surfaces: [DAISYUI_APP],
    why: "An app or dashboard gets the nextjs-app Template's component system.",
  },
  {
    when: { template: 'none', surface: 'server-rendered' },
    surfaces: [
      {
        surface: 'server-rendered',
        stack: 'Brand contract as plain CSS custom properties and a small shared stylesheet',
        adapter: 'plain-css',
        catalogEntries: [],
      },
    ],
    why: 'A server-rendered tool with no framework gets the Brand contract as plain CSS, so it matches the brand without a component library.',
  },
];

const COVERED = RULES.filter((rule) => rule.when.usable === undefined)
  .map((rule) => `${rule.when.template} ${rule.when.surface}${rule.when.admin ? ` (admin ${rule.when.admin})` : ''}`)
  .join('; ');

export const GATING_ENTRIES: readonly string[] = RULES.flatMap((rule) => rule.when.usable ?? []);

function isUsable(entry: CatalogEntry, allowTrials: readonly string[]): boolean {
  return entry.status === 'adopted' || (entry.status === 'trial' && allowTrials.includes(entry.name));
}

function matches(rule: Rule, input: DecideInput, catalog: Catalog): boolean {
  const { usable } = rule.when;
  return (
    (['template', 'surface', 'admin', 'look'] as const).every(
      (field) => rule.when[field] === undefined || rule.when[field] === input[field],
    ) &&
    (usable === undefined || catalog.some((entry) => entry.name === usable && isUsable(entry, input.allowTrials)))
  );
}

function usableEntry(name: string, catalog: Catalog, allowTrials: readonly string[]): CatalogEntry {
  const entry = catalog.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new CheckError(`The decision needs "${name}", which the Catalog does not list.`);
  if (isUsable(entry, allowTrials)) return entry;
  throw new CheckError(
    `The decision needs "${name}", which is ${entry.status} in the Catalog. Only adopted entries, and trial entries the Project allows, can be used.`,
  );
}

export function decide(input: DecideInput, catalog: Catalog): Decision {
  const rule = RULES.find((candidate) => matches(candidate, input, catalog));
  if (rule === undefined) {
    throw new UsageError(
      `No decision rule covers --template ${input.template} --surface ${input.surface} --admin ${input.admin} --look ${input.look}. Covered: ${COVERED}.`,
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
