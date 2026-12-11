import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { UsageError } from './errors.ts';

export type FileWrite = { path: string; content: string };

export type FileStatus = 'created' | 'updated' | 'restored' | 'unchanged';

export type FileResult = { path: string; status: FileStatus; note?: string };

export type Project = {
  dir: string;
  read: (path: string) => Promise<string | undefined>;
  list: (path: string) => Promise<string[]>;
};

function missingAs<T>(fallback: T) {
  return (error: unknown): T => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw error;
  };
}

export async function openProject(dir: string | undefined): Promise<Project> {
  if (dir === undefined) throw new UsageError('Missing --project: the Project directory to write into.');
  const isDirectory = await stat(dir).then(
    (stats) => stats.isDirectory(),
    () => false,
  );
  if (!isDirectory) throw new UsageError(`--project: ${dir} is not a directory.`);
  return {
    dir,
    read: (path) => readFile(join(dir, path), 'utf8').catch(missingAs(undefined)),
    list: (path) => readdir(join(dir, path)).catch(missingAs<string[]>([])),
  };
}

export async function writeProject(project: Project, writes: readonly FileWrite[]): Promise<FileResult[]> {
  const results: FileResult[] = [];
  for (const { path, content } of writes) {
    const existing = await project.read(path);
    if (existing === content) {
      results.push({ path, status: 'unchanged' });
      continue;
    }
    const full = join(project.dir, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
    results.push({ path, status: existing === undefined ? 'created' : 'updated' });
  }
  return results;
}
