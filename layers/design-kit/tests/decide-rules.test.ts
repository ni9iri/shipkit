import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogMarkdown, fixtureProject } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

type Inputs = { template: string; surface: string; look?: string; admin?: string; allowTrial?: string };

function decide({ template, surface, look = 'client', admin, allowTrial }: Inputs, ...extra: string[]) {
  const args = ['decide', '--template', template, '--surface', surface, '--look', look, '--json', ...extra];
  if (admin !== undefined) args.push('--admin', admin);
  if (allowTrial !== undefined) args.push('--allow-trial', allowTrial);
  return runCli(args);
}

function decision(inputs: Inputs, ...extra: string[]) {
  const result = decide(inputs, ...extra);
  expect(result.stderr).toBe('');
  expect(result.code).toBe(0);
  return JSON.parse(result.stdout) as {
    surfaces: { surface: string; stack: string; adapter: string | null; catalogEntries: string[] }[];
    reason: string;
  };
}

const catalogRow = (name: string, kind: string, status: string) =>
  `| ${name} | ${kind} | ${status} | What ${name} is for. | https://example.com/${name} | MIT | 2026-11-21 |`;

function catalogWith(statuses: { Stageshow?: string; DaisyUI?: string; Astryx?: string }) {
  const { Stageshow = 'adopted', DaisyUI = 'adopted', Astryx = 'trial' } = statuses;
  const project = fixtureProject({
    'catalog.md': catalogMarkdown([
      catalogRow('Stageshow', 'skill', Stageshow),
      catalogRow('DaisyUI', 'css-framework', DaisyUI),
      catalogRow('Astryx', 'design-system', Astryx),
    ]),
  });
  return join(project, 'catalog.md');
}

describe('decide for an app or dashboard', () => {
  it.each(['client', 'own-brand', 'internal'])("gives a %s app the app Template's component system", (look) => {
    const { surfaces, reason } = decision({ template: 'nextjs-app', surface: 'app', look });

    expect(surfaces).toEqual([
      {
        surface: 'app',
        stack: 'nextjs-app Template with DaisyUI components',
        adapter: 'tailwind-theme',
        catalogEntries: ['DaisyUI'],
      },
    ]);
    expect(reason).toContain('DaisyUI (adopted)');
  });

  it('uses Astryx with its neutral theme only when the Project allows the trial', () => {
    const { surfaces, reason } = decision({ template: 'nextjs-app', surface: 'app', allowTrial: 'Astryx' });

    expect(surfaces).toEqual([
      {
        surface: 'app',
        stack: 'nextjs-app Template with Astryx components (neutral theme)',
        adapter: null,
        catalogEntries: ['Astryx'],
      },
    ]);
    expect(reason).toContain('Astryx (trial)');
  });

  it.each([undefined, 'Astryx'])('uses an adopted Astryx with --allow-trial %s', (allowTrial) => {
    const { surfaces, reason } = decision(
      { template: 'nextjs-app', surface: 'app', allowTrial },
      '--catalog',
      catalogWith({ Astryx: 'adopted' }),
    );

    expect(surfaces.flatMap((surface) => surface.catalogEntries)).toEqual(['Astryx']);
    expect(reason).toContain('Astryx (adopted)');
    expect(reason).not.toContain('trial');
  });

  it('accepts --allow-trial given more than once', () => {
    const { surfaces } = decision({ template: 'nextjs-app', surface: 'app', allowTrial: 'Astryx' }, '--allow-trial', 'Astryx');

    expect(surfaces.flatMap((surface) => surface.catalogEntries)).toEqual(['Astryx']);
  });

  it('refuses DaisyUI when the Catalog no longer adopts it', () => {
    const result = decide({ template: 'nextjs-app', surface: 'app' }, '--catalog', catalogWith({ DaisyUI: 'rejected' }));

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('"DaisyUI", which is rejected in the Catalog');
  });
});

describe('decide for a server-rendered tool with no framework', () => {
  it('gives the Brand contract as plain CSS with no Catalog entries', () => {
    const { surfaces, reason } = decision({ template: 'none', surface: 'server-rendered', look: 'internal' });

    expect(surfaces).toEqual([
      {
        surface: 'server-rendered',
        stack: 'Brand contract as plain CSS custom properties and a small shared stylesheet',
        adapter: 'plain-css',
        catalogEntries: [],
      },
    ]);
    expect(reason).toContain('Adapter: plain-css.');
  });
});

describe('decide for an Astro content site with an admin', () => {
  it("keeps a small admin in the site with the design kit's form controls", () => {
    const { surfaces } = decision({ template: 'astro-site', surface: 'content-site', admin: 'small' });

    expect(surfaces).toEqual([
      {
        surface: 'content-site',
        stack: "astro-site tokens and primitives, admin in the site with the design kit's form controls",
        adapter: 'tailwind-theme',
        catalogEntries: ['Stageshow'],
      },
    ]);
  });

  it('splits a large admin into a separate app that carries a copy of the Brand contract', () => {
    const { surfaces, reason } = decision({ template: 'astro-site', surface: 'content-site', admin: 'large' });

    expect(surfaces).toEqual([
      {
        surface: 'content-site',
        stack: 'astro-site tokens and primitives',
        adapter: 'tailwind-theme',
        catalogEntries: ['Stageshow'],
      },
      {
        surface: 'app',
        stack: 'nextjs-app Template with DaisyUI components',
        adapter: 'tailwind-theme',
        catalogEntries: ['DaisyUI'],
      },
    ]);
    expect(reason).toContain('The Brand contract is copied into the separate app');
    expect(reason).toContain('Stageshow (adopted), DaisyUI (adopted)');
  });

  it('does not name Astryx in the reason when the Catalog rejects it', () => {
    const { reason } = decision(
      { template: 'astro-site', surface: 'content-site', admin: 'large' },
      '--catalog',
      catalogWith({ Astryx: 'rejected' }),
    );

    expect(reason).toContain('The separate app uses DaisyUI');
    expect(reason).not.toContain('Astryx');
  });

  it('says why the separate app uses DaisyUI when Astryx is allowed', () => {
    const { reason } = decision({ template: 'astro-site', surface: 'content-site', admin: 'large', allowTrial: 'Astryx' });

    expect(reason).toContain(
      'The separate app uses DaisyUI: no other component system has a theme Adapter for the copied Brand contract.',
    );
  });

  it.each(['none', 'small', 'large'])('never puts Astryx in an Astro site with admin %s, even when allowed', (admin) => {
    const { surfaces } = decision({ template: 'astro-site', surface: 'content-site', admin, allowTrial: 'Astryx' });

    expect(surfaces.flatMap((surface) => surface.catalogEntries)).not.toContain('Astryx');
  });

  it.each(['own-brand', 'internal'])('gives a %s content site the Template tokens and primitives', (look) => {
    const { surfaces } = decision({ template: 'astro-site', surface: 'content-site', look });

    expect(surfaces).toEqual([
      {
        surface: 'content-site',
        stack: 'astro-site tokens and primitives',
        adapter: 'tailwind-theme',
        catalogEntries: ['Stageshow'],
      },
    ]);
  });
});

describe('decide for a Project already on Next.js', () => {
  it.each(['none', 'small', 'large'])('keeps a content site with admin %s as one app', (admin) => {
    const { surfaces, reason } = decision({ template: 'nextjs-app', surface: 'content-site', admin });

    expect(surfaces).toEqual([
      {
        surface: 'app',
        stack: 'one nextjs-app: Brand contract tokens with Tailwind on public pages, DaisyUI components on app screens',
        adapter: 'tailwind-theme',
        catalogEntries: ['DaisyUI'],
      },
    ]);
    expect(reason).toContain('stays one app');
  });
});

describe('decide Catalog status filtering', () => {
  it.each(['watch', 'reference', 'rejected'])('refuses a %s entry a rule needs', (status) => {
    const result = decide({ template: 'astro-site', surface: 'content-site' }, '--catalog', catalogWith({ Stageshow: status }));

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`"Stageshow", which is ${status} in the Catalog`);
  });

  it('refuses a trial entry the Project does not allow', () => {
    const result = decide({ template: 'nextjs-app', surface: 'app' }, '--catalog', catalogWith({ DaisyUI: 'trial' }));

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('"DaisyUI", which is trial in the Catalog');
  });

  it('cannot allow a watch entry as a trial', () => {
    const result = decide(
      { template: 'nextjs-app', surface: 'app', allowTrial: 'Astryx' },
      '--catalog',
      catalogWith({ Astryx: 'watch' }),
    );

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Unknown --allow-trial "Astryx". Allowed values (trial entries in the Catalog): none.');
  });
});

describe('decide for a combination no rule covers', () => {
  it.each([
    ['an app on the Astro site Template', { template: 'astro-site', surface: 'app' }],
    ['a server-rendered surface on the Next.js Template', { template: 'nextjs-app', surface: 'server-rendered' }],
    ['a content site with no Template', { template: 'none', surface: 'content-site' }],
  ])('exits 2 for %s instead of guessing', (_, inputs) => {
    const result = decide(inputs);

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(`No decision rule covers --template ${inputs.template} --surface ${inputs.surface}`);
    expect(result.stderr).toContain('Covered: astro-site content-site (admin none);');
  });
});
