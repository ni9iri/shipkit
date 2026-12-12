import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CheckError } from './errors.ts';

/** The Project being stamped, rooted at a staging directory, with the edits the seed steps make to it. */
export type Project = {
  dir: string;
  read: (path: string) => string;
  write: (path: string, content: string) => void;
  /** Replaces the one occurrence of from in path; fails when the Template no longer holds it exactly once. */
  replaceOnce: (path: string, from: string, to: string) => void;
  /** Rewrites a JSON file that is formatted the way npm writes it. */
  editJson: <T>(path: string, edit: (json: T) => void) => void;
};

export function openProject(dir: string, template: string): Project {
  const read = (path: string) => readFileSync(join(dir, path), 'utf8');
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  return {
    dir,
    read,
    write,
    replaceOnce(path, from, to) {
      const text = read(path);
      const count = text.split(from).length - 1;
      if (count !== 1) {
        throw new CheckError(
          `The ${template} Template's ${path} holds ${JSON.stringify(from)} ${count} times, not once. Update its seed steps in layers/bootstrap/src/templates.ts.`,
        );
      }
      write(path, text.replace(from, () => to));
    },
    editJson<T>(path: string, edit: (json: T) => void) {
      const json = JSON.parse(read(path)) as T;
      edit(json);
      write(path, `${JSON.stringify(json, null, 2)}\n`);
    },
  };
}

export function copyInto(sourceRoot: string, files: readonly string[], dir: string): void {
  for (const path of files) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    copyFileSync(join(sourceRoot, path), join(dir, path));
  }
}
