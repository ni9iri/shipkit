#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ApplyError, applyAdmin } from '../src/apply.ts';

// Usage: node bin/apply.ts <project-dir>
// Adds the small admin to an astro-site Project, then updates its lockfile with npm.
const [dir, ...rest] = process.argv.slice(2);
if (dir === undefined || rest.length > 0) {
  console.error('Usage: node bin/apply.ts <project-dir>');
  process.exit(2);
}
const project = resolve(dir);
try {
  const { adr } = applyAdmin(project);
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: project, stdio: 'inherit' });
  console.log(`Added the small admin to ${project}. Its decision record is ${adr}; set it up with docs/deploy.md.`);
} catch (error) {
  if (!(error instanceof ApplyError)) throw error;
  console.error(error.message);
  process.exit(1);
}
