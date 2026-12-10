import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const builtHeaders = fileURLToPath(new URL('../dist/_headers', import.meta.url));

function parseHeaders(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined;
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    if (!current) throw new Error(`header line before any path: ${line}`);
    const colon = line.indexOf(':');
    current.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return rules;
}

describe('built _headers', () => {
  it('exists in dist/ (run `npm run build` first)', () => {
    expect(existsSync(builtHeaders)).toBe(true);
  });

  const rules = existsSync(builtHeaders) ? parseHeaders(readFileSync(builtHeaders, 'utf8')) : new Map();

  it('sends the five security headers on every path', () => {
    const all = rules.get('/*');
    expect(all?.get('x-content-type-options')).toBe('nosniff');
    expect(all?.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(all?.get('x-frame-options')).toBe('DENY');
    expect(all?.get('permissions-policy')).toMatch(/camera=\(\)/);
    expect(all?.get('strict-transport-security')).toMatch(/^max-age=\d{8,}/);
  });

  it('caches content-hashed /_astro/* files as immutable for a year', () => {
    expect(rules.get('/_astro/*')?.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });
});
