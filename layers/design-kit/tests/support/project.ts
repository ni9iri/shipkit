import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

export function readTree(dir: string): Record<string, string> {
  const tree: Record<string, string> = {};
  for (const path of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
    const full = join(dir, path);
    if (statSync(full).isFile()) tree[path] = readFileSync(full, 'utf8');
  }
  return tree;
}
