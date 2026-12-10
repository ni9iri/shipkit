import { describe, expect, it } from 'vitest';
import { defineSite, type SiteParams } from '../src/lib/site.ts';

const valid: SiteParams = {
  brand: { name: 'Example Studio' },
  domain: 'example.com',
  worker: 'example-studio',
  analytics: { provider: 'off' },
};

describe('defineSite', () => {
  it('derives the site URL and the preview Worker name', () => {
    const site = defineSite(valid);
    expect(site.url.href).toBe('https://example.com/');
    expect(site.previewWorker).toBe('example-studio-preview');
  });

  it.each([
    ['a scheme', 'https://example.com'],
    ['a www host', 'www.example.com'],
    ['uppercase', 'Example.com'],
    ['no TLD', 'localhost'],
  ])('rejects a domain with %s', (_, domain) => {
    expect(() => defineSite({ ...valid, domain })).toThrow(/domain/);
  });

  it.each([
    ['uppercase', 'Example'],
    ['a leading hyphen', '-site'],
    ['a name too long for the -preview suffix', 'a'.repeat(56)],
  ])('rejects a Worker name with %s', (_, worker) => {
    expect(() => defineSite({ ...valid, worker })).toThrow(/worker/);
  });

  it('rejects a malformed analytics token', () => {
    expect(() => defineSite({ ...valid, analytics: { provider: 'cloudflare', token: 'abc' } })).toThrow(/token/);
  });
});
