import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogMarkdown, fixtureProject } from './support/project.ts';
import { runCli } from './support/run-cli.ts';

const row = (name: string, status: string, reviewed: string, purpose = `What ${name} is for.`) =>
  `| ${name} | design-system | ${status} | ${purpose} | https://example.com/${name} | MIT | ${reviewed} |`;

function checkCatalog(rows: string[], today: string, ...extra: string[]) {
  const project = fixtureProject({ 'catalog.md': catalogMarkdown(rows) });
  return runCli(['catalog', 'check', '--catalog', join(project, 'catalog.md'), '--today', today, ...extra]);
}

describe('catalog check on a valid Catalog', () => {
  it('passes the bundled Catalog', () => {
    const result = runCli(['catalog', 'check', '--today', '2026-12-01']);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('9 entries, valid.');
    expect(result.stdout).toContain('No adopted or trial entry was reviewed more than 90 days before 2026-12-01.');
  });

  it('reports adopted and trial entries reviewed more than 90 days ago as stale and still exits 0', () => {
    const result = checkCatalog([row('Old', 'adopted', '2026-01-01'), row('Tried', 'trial', '2026-01-01')], '2026-04-02');

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Stale: 2 adopted or trial entries were reviewed more than 90 days before 2026-04-02:');
    expect(result.stdout).toContain('Old (adopted) last reviewed 2026-01-01, 91 days ago');
    expect(result.stdout).toContain('Tried (trial) last reviewed 2026-01-01, 91 days ago');
  });

  it('does not report an entry reviewed exactly 90 days ago', () => {
    const result = checkCatalog([row('Edge', 'adopted', '2026-01-01')], '2026-04-01', '--json');

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).stale).toEqual([]);
  });

  it.each(['watch', 'reference', 'rejected'])('never reports a %s entry as stale', (status) => {
    const result = checkCatalog([row('Ancient', status, '2020-01-01')], '2026-12-01', '--json');

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).stale).toEqual([]);
  });

  it('reads an escaped pipe inside a cell as part of that cell', () => {
    const result = checkCatalog([row('Piped', 'adopted', '2026-11-21', 'Pick a \\| b.')], '2026-12-01');

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('1 entries, valid.');
  });

  it('accepts an entry reviewed today', () => {
    const result = checkCatalog([row('Today', 'adopted', '2026-12-01')], '2026-12-01');

    expect(result.code).toBe(0);
  });

  it.each(['watch', 'reference', 'rejected'])('accepts a %s entry reviewed after today', (status) => {
    const result = checkCatalog([row('Later', status, '2027-01-01')], '2026-12-01');

    expect(result.code).toBe(0);
  });

  it('prints the report as JSON with --json', () => {
    const result = checkCatalog(
      [row('Old', 'adopted', '2026-01-01'), row('Fresh', 'trial', '2026-03-01'), row('Seen', 'watch', '2025-01-01')],
      '2026-04-02',
      '--json',
    );

    expect(result.code).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({ today: '2026-04-02', entries: 3 });
    expect(report.catalog).toMatch(/catalog\.md$/);
    expect(report.stale).toEqual([{ name: 'Old', status: 'adopted', lastReviewed: '2026-01-01', daysSinceReview: 91 }]);
  });
});

describe('catalog check without --today', () => {
  const localDate = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

  it.each(['Pacific/Kiritimati', 'Etc/GMT+12', 'Asia/Bangkok'])(
    'takes today as the local date in %s, so an entry reviewed on that date passes',
    (timeZone) => {
      const today = localDate(timeZone);
      const project = fixtureProject({ 'catalog.md': catalogMarkdown([row('Local', 'adopted', today)]) });

      const result = runCli(['catalog', 'check', '--catalog', join(project, 'catalog.md'), '--json'], {
        env: { TZ: timeZone },
      });

      expect(result.stderr).toBe('');
      expect(result.code).toBe(0);
      expect(JSON.parse(result.stdout).today).toBe(today);
    },
  );
});

describe('catalog check on a malformed Catalog', () => {
  it.each([
    ['an unknown status', row('Beta', 'beta', '2026-11-21'), 'line 6 (Beta): unknown status "beta"'],
    ['a missing purpose', row('Blank', 'adopted', '2026-11-21', ''), 'line 6 (Blank): missing purpose'],
    ['a missing review date', row('Undated', 'adopted', ''), 'line 6 (Undated): missing last_reviewed'],
    ['a malformed review date', row('Misdated', 'adopted', '21/11/2026'), 'line 6 (Misdated): last_reviewed "21/11/2026" is not a YYYY-MM-DD date'],
    ['an impossible review date', row('Leap', 'adopted', '2026-02-30'), 'line 6 (Leap): last_reviewed "2026-02-30" is not a valid date'],
  ])('exits 1 for %s, naming the entry and field', (_, bad, message) => {
    const result = checkCatalog([row('Good', 'adopted', '2026-11-21'), bad], '2026-12-01');

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Invalid Catalog');
    expect(result.stderr).toContain(message);
  });

  it.each(['adopted', 'trial'])('exits 1 for a %s entry reviewed after today', (status) => {
    const result = checkCatalog([row('Early', status, '2026-12-02')], '2026-12-01');

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Invalid Catalog');
    expect(result.stderr).toContain('Early: last_reviewed 2026-12-02 is after today (2026-12-01)');
  });

  it('names every bad entry at once', () => {
    const result = checkCatalog([row('Beta', 'beta', '2026-11-21'), row('Undated', 'trial', '')], '2026-12-01');

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('line 5 (Beta): unknown status "beta"');
    expect(result.stderr).toContain('line 6 (Undated): missing last_reviewed');
  });
});

describe('catalog check usage errors', () => {
  it.each([
    ['a malformed --today', ['--today', '2026-13-01'], /--today "2026-13-01" is not a YYYY-MM-DD date/],
    ['a missing --catalog file', ['--catalog', 'no-such-catalog.md'], /--catalog: cannot read no-such-catalog\.md/],
    ['an unknown option', ['--stale-after', '30'], /Unknown option '--stale-after'/],
  ])('exits 2 for %s', (_, args, message) => {
    const result = runCli(['catalog', 'check', ...args]);

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(message);
  });
});
