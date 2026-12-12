import { readFileSync } from 'node:fs';
import { ApplyError as AdminApplyError, applyAdmin } from '../../astro-admin/src/apply.ts';
import { ApplyError, applyForms } from '../../astro-forms/src/apply.ts';
import { CheckError } from './errors.ts';
import type { Project } from './project.ts';
import { run } from './run.ts';
import { BRAND_EXAMPLE, trackedFiles } from './shipkit.ts';

/** What the operator gives every Project. */
export type Seed = { name: string; slug: string; domain: string | undefined };

export type Template = {
  name: string;
  /** The folder in ShipKit that holds the Template. */
  root: string;
  /**
   * Paths that make up the Template when root also holds ShipKit's own files. With a list, every tracked
   * file under root must be included or excluded, so a new file cannot reach a Project by accident.
   */
  include?: readonly string[];
  /** Template-only paths: proofs about the Template itself, and ShipKit's own files. */
  exclude: readonly string[];
  /** The design kit decision flags for this Template; the operator adds --look. */
  designKit: readonly string[];
  /** Whether the parameter file takes --domain. */
  takesDomain: boolean;
  seed: (project: Project, seed: Seed) => void;
  /** Adds the opt-in Worker inquiry form (layers/astro-forms); absent where the Template has none. */
  forms?: (project: Project) => void;
  /** Adds the opt-in small admin behind Cloudflare Access, on D1 (layers/astro-admin). */
  admin?: (project: Project) => void;
};

function seedBrandContract(project: Project, name: string): void {
  project.write('brand.json', readFileSync(BRAND_EXAMPLE, 'utf8'));
  project.replaceOnce('brand.json', '"name": "Example Studio"', `"name": ${JSON.stringify(name)}`);
}

function renamePackage(project: Project, slug: string): void {
  project.editJson<{ name: string }>('package.json', (json) => {
    json.name = slug;
  });
  project.editJson<{ name: string; packages: Record<string, { name?: string }> }>('package-lock.json', (json) => {
    json.name = slug;
    const root = json.packages[''];
    if (root !== undefined) root.name = slug;
  });
}

const ASTRO_PROOFS_IN_AGENTS =
  "A change to the parameter file's shape must keep `tests/second-project.test.ts` passing: it copies the site, swaps only `src/site.config.ts` for `tests/fixtures/second-project.site.config.ts`, and builds and dry-runs the copy. `tests/second-locale.test.ts` copies the site, adds a right-to-left locale through one config entry and `tests/fixtures/ar.dictionary.ts`, and runs the locale, 404, link, SEO, sitemap and browser checks on the copy. `tests/rebrand.test.ts` swaps in a second Brand contract, its generated `brand.css` and the second Project's contact config, checks no other file changed, and runs the brand, font and contact tests on the copy. ";

const astroSite: Template = {
  name: 'astro-site',
  root: 'templates/astro-site',
  exclude: [
    // Proofs that the Template works for a second Project, a second locale and a second brand.
    'tests/second-project.test.ts',
    'tests/second-locale.test.ts',
    'tests/rebrand.test.ts',
    'tests/fixtures/',
    'docs/screenshots/',
    // The Template's own UI ADR; design-kit apply writes the Project's from its Brand contract and ShipKit commit.
    'docs/adr/0002-ui-stack.md',
  ],
  designKit: ['--template', 'astro-site', '--surface', 'content-site'],
  takesDomain: true,
  forms(project) {
    try {
      applyForms(project.dir);
    } catch (error) {
      if (error instanceof ApplyError) throw new CheckError(`--forms: ${error.message}`);
      throw error;
    }
    // The add-on adds the Cloudflare adapter to package.json; this brings the lockfile along.
    run('npm', ['install', '--no-audit', '--no-fund'], { cwd: project.dir });
  },
  admin(project) {
    try {
      applyAdmin(project.dir);
    } catch (error) {
      if (error instanceof AdminApplyError || error instanceof ApplyError) {
        throw new CheckError(`--admin small: ${(error as Error).message}`);
      }
      throw error;
    }
    run('npm', ['install', '--no-audit', '--no-fund'], { cwd: project.dir });
  },
  seed(project, { name, slug, domain }) {
    seedBrandContract(project, name);
    project.replaceOnce('src/site.config.ts', "worker: 'example-studio'", `worker: '${slug}'`);
    if (domain !== undefined) project.replaceOnce('src/site.config.ts', "domain: 'example.com'", `domain: '${domain}'`);
    renamePackage(project, slug);
    project.replaceOnce('README.md', '# Astro site\n', `# ${name}\n`);
    project.replaceOnce('AGENTS.md', ASTRO_PROOFS_IN_AGENTS, '');
    // Regenerates wrangler.jsonc from the parameter file, which also validates it.
    run(process.execPath, ['scripts/wrangler-config.ts'], { cwd: project.dir });
  },
};

const nextjsApp: Template = {
  name: 'nextjs-app',
  root: '.',
  include: [
    '.env.example',
    '.gitignore',
    'AGENTS.md',
    'README.md',
    'docs/agents/',
    'e2e/',
    'eslint/',
    'eslint.config.mjs',
    'next.config.ts',
    'package.json',
    'package-lock.json',
    'prisma/',
    'prisma7.config.ts',
    'public/',
    'src/',
    'tsconfig.json',
    '.github/workflows/nextjs-app-ci.yml',
  ],
  exclude: ['.github/', 'GLOSSARY.md', 'docs/', 'layers/', 'templates/'],
  designKit: ['--template', 'nextjs-app', '--surface', 'app'],
  takesDomain: false,
  seed(project, { name, slug }) {
    project.replaceOnce('src/config.ts', 'appName: "ShipKit",', `appName: ${JSON.stringify(name)},`);
    project.replaceOnce(
      'src/config.ts',
      '"ShipKit <onboarding@resend.dev>"',
      JSON.stringify(`${name} <onboarding@resend.dev>`),
    );
    renamePackage(project, slug);
    project.replaceOnce('README.md', '# ShipKit\n', `# ${name}\n`);
    project.replaceOnce(
      'AGENTS.md',
      'Issues live in GitHub Issues on `ni9iri/shipkit` (uses the `gh` CLI).',
      "Issues live in this Project's GitHub repository, through the `gh` CLI.",
    );
  },
};

export const TEMPLATES = { 'astro-site': astroSite, 'nextjs-app': nextjsApp } as const satisfies Record<string, Template>;
export type TemplateName = keyof typeof TEMPLATES;
export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];

const matches = (path: string, prefixes: readonly string[]) =>
  prefixes.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix));

/** The tracked files of a Template, relative to its root, without its template-only paths. */
export function templateFiles(template: Template): string[] {
  const tracked = trackedFiles(template.root);
  const where = `the ${template.name} Template (layers/bootstrap/src/templates.ts)`;
  for (const prefix of [...(template.include ?? []), ...template.exclude]) {
    if (!tracked.some((path) => matches(path, [prefix]))) {
      throw new CheckError(`${prefix} no longer matches any file under ${template.root}. Update ${where}.`);
    }
  }
  const { include } = template;
  if (include === undefined) return tracked.filter((path) => !matches(path, template.exclude));
  const unclassified = tracked.filter((path) => !matches(path, include) && !matches(path, template.exclude));
  if (unclassified.length > 0) {
    throw new CheckError(
      `These files under ${template.root} are neither included in nor excluded from ${where}:\n${unclassified.join('\n')}`,
    );
  }
  return tracked.filter((path) => matches(path, include));
}
