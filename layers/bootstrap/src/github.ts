import { CheckError } from './errors.ts';
import type { Project } from './project.ts';
import { run } from './run.ts';

export const TRIAGE_LABELS_PATH = 'docs/agents/triage-labels.md';

export type Label = { name: string; description: string };

const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
export const isRepo = (value: string) => REPO.test(value);

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

/** The labels in the "Label in our tracker" and "Meaning" columns of the triage labels table. */
export function triageLabels(project: Project): Label[] {
  const rows = project
    .read(TRIAGE_LABELS_PATH)
    .split('\n')
    .filter((line) => line.trim().startsWith('|'))
    .map(cells);
  const [header, separator, ...body] = rows;
  const labelColumn = header?.indexOf('Label in our tracker') ?? -1;
  const meaningColumn = header?.indexOf('Meaning') ?? -1;
  const labels = body.map((row) => ({
    name: (row[labelColumn] ?? '').replaceAll('`', ''),
    description: row[meaningColumn] ?? '',
  }));
  if (labelColumn < 0 || meaningColumn < 0 || separator === undefined || labels.length === 0 || labels.some((label) => !label.name)) {
    throw new CheckError(`${TRIAGE_LABELS_PATH} has no table with "Label in our tracker" and "Meaning" columns.`);
  }
  return labels;
}

/** Fails before anything is written when gh is missing or signed out. */
export function checkGh(): void {
  run('gh', ['auth', 'status']);
}

/** Creates the private repository from the Project's first commit and seeds its triage labels. */
export function publish(dir: string, repo: string, labels: readonly Label[]): void {
  run('gh', ['repo', 'create', repo, '--private', '--source', dir, '--remote', 'origin', '--push']);
  for (const { name, description } of labels) {
    run('gh', ['label', 'create', name, '--repo', repo, '--description', description, '--force']);
  }
}
