import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmdirSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { type Command, oneOf, parseOptions, required } from '../cli.ts';
import { CheckError, UsageError } from '../errors.ts';
import { checkGh, isRepo, publish, triageLabels } from '../github.ts';
import { copyInto, openProject, type Project } from '../project.ts';
import { run } from '../run.ts';
import { DESIGN_KIT_BIN, SHIPKIT_DIR, shipkitCommit } from '../shipkit.ts';
import { type Seed, TEMPLATE_NAMES, TEMPLATES, type Template, templateFiles } from '../templates.ts';

const OPTIONS = {
  template: { type: 'string' },
  name: { type: 'string' },
  slug: { type: 'string' },
  domain: { type: 'string' },
  look: { type: 'string' },
  dir: { type: 'string' },
  'git-init': { type: 'boolean' },
  github: { type: 'string' },
  forms: { type: 'boolean' },
  admin: { type: 'string' },
} as const;

// The design kit's --look values; init passes the choice through to design-kit apply.
const LOOKS = ['client', 'own-brand', 'internal'] as const;
const ADMINS = ['none', 'small'] as const;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// The astro-site Worker name limit: 63 characters less the "-preview" suffix.
const SLUG_MAX = 55;
const APEX = /^(?!www\.)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, '');
}

function readSeed(template: Template, values: { name?: string; slug?: string; domain?: string }): Seed {
  const name = required('name', values.name, 'the Project name, as people read it').trim();
  if (/[\p{Cc}]/u.test(name)) throw new UsageError('--name must be one line of text.');
  const slug = values.slug ?? slugify(name);
  if (slug === '' && values.slug === undefined) {
    throw new UsageError(`--name "${name}" gives no slug: pass --slug <slug> for the package and Worker name.`);
  }
  if (!SLUG.test(slug) || slug.length > SLUG_MAX) {
    throw new UsageError(`--slug "${slug}" must be lowercase letters, digits and inner hyphens, at most ${SLUG_MAX} characters.`);
  }
  const { domain } = values;
  if (domain !== undefined) {
    if (!template.takesDomain) {
      const takers = Object.values(TEMPLATES).filter((candidate) => candidate.takesDomain);
      throw new UsageError(`--domain applies only to ${takers.map((candidate) => candidate.name).join(', ')}.`);
    }
    if (!APEX.test(domain)) throw new UsageError(`--domain "${domain}" must be a bare lowercase apex hostname, such as example.com.`);
  }
  return { name, slug, domain };
}

function checkTarget(dir: string): void {
  if (!existsSync(dir)) return;
  if (!statSync(dir).isDirectory()) throw new UsageError(`--dir: ${dir} is not a directory.`);
  if (readdirSync(dir).length > 0) throw new UsageError(`--dir: ${dir} is not empty.`);
}

function applyDesignKit(project: Project, template: Template, look: string, admin: string, commit: string): string {
  const args = [...template.designKit, '--look', look, ...(admin === 'none' ? [] : ['--admin', admin])];
  return run(process.execPath, [DESIGN_KIT_BIN, 'apply', '--project', project.dir, ...args], {
    env: { ...process.env, SHIPKIT_COMMIT: commit },
  });
}

/** Builds the Project in a staging folder beside dir and moves it into place, so a failure leaves no half-made Project. */
function stamp(dir: string, template: Template, build: (project: Project) => void): void {
  mkdirSync(dirname(dir), { recursive: true });
  const staging = mkdtempSync(join(dirname(dir), `.${basename(dir)}-shipkit-init-`));
  try {
    build(openProject(staging, template.name));
    if (existsSync(dir)) rmdirSync(dir);
    renameSync(staging, dir);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

/** The UI ADR records HEAD, so the copied files must be HEAD's: refuse uncommitted edits to them. */
function checkCommitted(root: string, files: readonly string[]): void {
  const changed = run('git', ['status', '--porcelain', '-z', '--untracked-files=no', '--', '.'], { cwd: join(SHIPKIT_DIR, root) })
    .split('\0')
    .filter((entry) => entry.length > 3)
    .map((entry) => entry.slice(3));
  const prefix = root === '.' ? '' : `${root.replace(/\/$/, '')}/`;
  const ours = new Set(files.map((file) => `${prefix}${file}`));
  const dirty = changed.filter((path) => ours.has(path));
  if (dirty.length > 0) {
    throw new CheckError(
      `The Template has uncommitted changes, so the UI ADR would record a commit that does not hold them: ${dirty.join(', ')}. Commit them, or set SHIPKIT_COMMIT to the commit they belong to. Nothing was written.`,
    );
  }
}

function gitInit(dir: string, message: string): void {
  run('git', ['init', '--quiet', '--initial-branch', 'main'], { cwd: dir });
  run('git', ['add', '--all'], { cwd: dir });
  run('git', ['commit', '--quiet', '--message', message], { cwd: dir });
}

export const initCommand: Command = {
  name: 'init',
  summary: 'Stamp a new Project from a ShipKit Template',
  help: `Usage: bootstrap init --template <t> --name <name> --look <l> --dir <path> [options]

Copy a Template's files as git tracks them in this ShipKit checkout into
--dir, without its template-only proofs. Seed the Project's name into its
config, then run design-kit apply so the Project starts with its own UI ADR,
tokens and AGENTS.md UI section. Every input is checked before anything is
written, and a failure while stamping leaves --dir as it was.

  astro-site   templates/astro-site. Seeds brand.json from the design kit's
               brand.example.json and src/site.config.ts (Worker name, domain),
               then regenerates wrangler.jsonc.
  nextjs-app   The ShipKit root's app files. Seeds src/config.ts.

Options:
  --template <t>        ${TEMPLATE_NAMES.join(' | ')} (required)
  --name <name>         Project name as people read it (required)
  --look <l>            ${LOOKS.join(' | ')}, passed to design-kit apply (required)
  --dir <path>          Folder to create; it may exist if empty (required)
  --slug <slug>         Package and Worker name (default: from --name)
  --domain <host>       Apex domain in src/site.config.ts (astro-site only)
  --git-init            git init on main and commit the stamped Project
  --github <owner/repo> Also create the private repository with gh, push
                        the first commit and seed the triage labels from
                        docs/agents/triage-labels.md (implies --git-init)
  --forms               astro-site only: add the Worker inquiry form with Turnstile
                        and Resend (layers/astro-forms; needs network for npm install)
  --admin <a>           ${ADMINS.join(' | ')}; small (astro-site only) adds up to three
                        admin screens behind Cloudflare Access, on D1 (layers/astro-admin)
  --help                Show this help

The UI ADR records the ShipKit commit from SHIPKIT_COMMIT, or else from
git rev-parse HEAD in this checkout (${SHIPKIT_DIR}).`,
  async run(args) {
    const values = parseOptions(args, OPTIONS);
    const template: Template = TEMPLATES[oneOf('template', values.template, TEMPLATE_NAMES)];
    const seed = readSeed(template, values);
    const look = oneOf('look', values.look, LOOKS);
    const dir = resolve(required('dir', values.dir, 'the folder to create the Project in'));
    const repo = values.github;
    if (repo !== undefined && !isRepo(repo)) throw new UsageError(`--github "${repo}" is not owner/repo.`);
    const admin = oneOf('admin', values.admin ?? 'none', ADMINS);
    if (admin === 'small' && template.admin === undefined) {
      throw new UsageError(`--admin small applies only to astro-site, not ${template.name}.`);
    }
    const forms = values.forms ?? false;
    if (forms && template.forms === undefined) throw new UsageError(`--forms applies only to astro-site, not ${template.name}.`);
    checkTarget(dir);

    const commit = shipkitCommit();
    const files = templateFiles(template);
    if (!process.env.SHIPKIT_COMMIT) checkCommitted(template.root, files);
    const labels = repo === undefined ? [] : triageLabels(openProject(join(SHIPKIT_DIR, template.root), template.name));
    if (repo !== undefined) checkGh();

    const commitProject = values['git-init'] || repo !== undefined;
    let designKitOutput = '';
    stamp(dir, template, (project) => {
      copyInto(join(SHIPKIT_DIR, template.root), files, project.dir);
      template.seed(project, seed);
      if (forms) template.forms?.(project);
      if (admin === 'small') template.admin?.(project);
      designKitOutput = applyDesignKit(project, template, look, admin, commit);
      // Inside staging, so a failed commit (no git identity, say) leaves --dir as it was.
      if (commitProject) gitInit(project.dir, `chore: start ${seed.name} from ShipKit ${template.name} at ${commit.slice(0, 7)}`);
    });
    console.log(`Stamped ${template.name} at ShipKit ${commit.slice(0, 7)} into ${dir}\n${designKitOutput.trimEnd()}`);
    if (commitProject) console.log('Committed the Project on main.');
    if (repo !== undefined) {
      publish(dir, repo, labels);
      console.log(`Created ${repo} (private), pushed main and seeded ${labels.map((label) => label.name).join(', ')}.`);
    }
  },
};
