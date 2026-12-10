import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';

export function fixtureProject(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'design-kit-project-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

export function catalogMarkdown(rows: string[]): string {
  return [
    '# Catalog',
    '',
    '| name | kind | status | purpose | link | license | last_reviewed |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
