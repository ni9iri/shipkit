import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { workerEdits } from '../../astro-worker/src/worker.ts';
import { ADAPTER, ApplyError, addedFiles, adrPath, applyForms, edits } from '../src/apply.ts';
import { changedFiles, copyTemplate, template } from '../../astro-worker/tests/template.ts';

const projects: string[] = [];
afterAll(() => {
  for (const project of projects) rmSync(project, { recursive: true, force: true });
});
function project(name: string) {
  const dir = copyTemplate(name);
  projects.push(dir);
  return dir;
}

describe('applyForms', () => {
  it('adds its files and an ADR, and edits only the files it lists', () => {
    const dir = project('apply');
    const { adr } = applyForms(dir);
    expect(adr).toBe(adrPath('0003'));
    const edited = [
      ...new Set(
        [...workerEdits(), ...edits('0003')]
          .map((edit) => edit.path)
          .concat('package.json', 'scripts/wrangler-config.ts', 'wrangler.jsonc'),
      ),
    ];
    console.log(`Edited: ${edited.sort().join(', ')}\nAdded: ${[...addedFiles(), adr].join(', ')}`);
    expect(changedFiles(template, dir)).toEqual([...edited, ...addedFiles(), adr].sort());
  });

  it('adds the adapter to the dependencies and dry-runs both Workers', () => {
    const dir = project('package');
    applyForms(dir);
    const json = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    expect(json.dependencies[ADAPTER.name]).toBe(ADAPTER.version);
    expect(Object.keys(json.dependencies)).toEqual(Object.keys(json.dependencies).sort());
    expect(json.scripts['deploy:dry-run']).toContain('CLOUDFLARE_ENV=production astro build');
  });

  it('numbers its ADR after the Project’s highest one', () => {
    const dir = project('adr');
    writeFileSync(join(dir, 'docs/adr/0007-something-else.md'), '# 7. Something else\n');
    const { adr } = applyForms(dir);
    expect(adr).toBe('docs/adr/0008-inquiry-form-worker.md');
    expect(readFileSync(join(dir, adr), 'utf8')).toMatch(/^# 8\. Inquiry form on one Worker route/);
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toContain(adr);
  });

  it('refuses a Project that already has the form', () => {
    const dir = project('twice');
    applyForms(dir);
    expect(() => applyForms(dir)).toThrow(ApplyError);
  });

  it('changes nothing and names every drifted edit when the Template no longer matches', () => {
    const dir = project('drift');
    const contact = join(dir, 'src/views/Contact.astro');
    writeFileSync(contact, readFileSync(contact, 'utf8').replace('const { locale } = Astro.props;', ''));
    const before = copyTemplate('drift-before');
    projects.push(before);
    writeFileSync(join(before, 'src/views/Contact.astro'), readFileSync(contact, 'utf8'));

    expect(() => applyForms(dir)).toThrow(/src\/views\/Contact\.astro holds "const \{ locale \} = Astro\.props;" 0 times/);
    expect(changedFiles(before, dir)).toEqual([]);
  });
});
