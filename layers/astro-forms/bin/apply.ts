#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ApplyError, applyForms } from '../src/apply.ts';

// Usage: node bin/apply.ts <project-dir>
// Adds the inquiry form to an astro-site Project, then updates its lockfile with npm.
const [dir, ...rest] = process.argv.slice(2);
if (dir === undefined || rest.length > 0) {
  console.error('Usage: node bin/apply.ts <project-dir>');
  process.exit(2);
}
const project = resolve(dir);
try {
  const { adr } = applyForms(project);
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: project, stdio: 'inherit' });
  console.log(`Added the inquiry form to ${project}. Its decision record is ${adr}.`);
} catch (error) {
  if (!(error instanceof ApplyError)) throw error;
  console.error(error.message);
  process.exit(1);
}
