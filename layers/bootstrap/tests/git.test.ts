import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeGh, GIT_ENV, tempDir } from './support/dirs.ts';
import { runCli } from './support/run-cli.ts';

const git = (dir: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...GIT_ENV } }).trim();

function init(extra: string[], env: Record<string, string> = {}) {
  const dir = join(tempDir(), 'project');
  const result = runCli(['init', '--template', 'astro-site', '--name', 'Acme', '--look', 'client', '--dir', dir, ...extra], {
    env: { ...GIT_ENV, ...env },
  });
  return { dir, result };
}

const TRIAGE_LABELS = ['needs-triage', 'needs-info', 'ready-for-agent', 'ready-for-human', 'wontfix'];

describe('--git-init', () => {
  it('makes one commit holding the whole Project on main', () => {
    const { dir, result } = init(['--git-init']);
    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(git(dir, 'branch', '--show-current')).toBe('main');
    expect(git(dir, 'rev-list', '--count', 'HEAD')).toBe('1');
    expect(git(dir, 'log', '-1', '--format=%s')).toMatch(/^chore: start Acme from ShipKit astro-site at [0-9a-f]{7}/);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(git(dir, 'ls-files')).toMatch(/docs\/adr\/0002-ui-stack.md/);
  });

  it('leaves --dir untouched when the commit fails for want of a git identity', () => {
    const { dir, result } = init(['--git-init'], {
      GIT_AUTHOR_NAME: '',
      GIT_AUTHOR_EMAIL: '',
      GIT_COMMITTER_NAME: '',
      GIT_COMMITTER_EMAIL: '',
      EMAIL: '',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'user.useConfigOnly',
      GIT_CONFIG_VALUE_0: 'true',
    });
    expect(result.code).toBe(1);
    expect(existsSync(dir)).toBe(false);
  });

  it('makes no repository without the flag', () => {
    const { dir, result } = init([]);
    expect(result.code).toBe(0);
    expect(existsSync(join(dir, '.git'))).toBe(false);
  });
});

describe('--github', () => {
  it('creates a private repository, pushes the first commit and seeds the triage labels', () => {
    const gh = fakeGh();
    const { dir, result } = init(['--github', 'acme/site'], gh.env);
    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(git(dir, 'rev-list', '--count', 'HEAD')).toBe('1');
    const calls = gh.calls();
    expect(calls[0]).toEqual(['auth', 'status']);
    expect(calls[1]).toEqual(['repo', 'create', 'acme/site', '--private', '--source', dir, '--remote', 'origin', '--push']);
    const labels = calls.slice(2);
    expect(labels.map((call) => call.slice(0, 3))).toEqual(TRIAGE_LABELS.map((name) => ['label', 'create', name]));
    expect(labels[0]).toEqual([
      'label',
      'create',
      'needs-triage',
      '--repo',
      'acme/site',
      '--description',
      'Maintainer needs to evaluate this issue',
      '--force',
    ]);
  });

  it('checks gh before it writes anything', () => {
    const gh = fakeGh('auth status');
    const { dir, result } = init(['--github', 'acme/site'], gh.env);
    expect(result.stderr).toMatch(/gh auth status/);
    expect(result.code).toBe(1);
    expect(existsSync(dir)).toBe(false);
  });

  it('reports a failed gh step and keeps the local Project', () => {
    const gh = fakeGh('label create ready-for-agent');
    const { dir, result } = init(['--github', 'acme/site'], gh.env);
    expect(result.stderr).toMatch(/gh label create ready-for-agent/);
    expect(result.stderr).toMatch(/refused/);
    expect(result.code).toBe(1);
    expect(git(dir, 'rev-list', '--count', 'HEAD')).toBe('1');
  });
});
