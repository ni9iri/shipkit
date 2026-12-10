import { describe, expect, it } from 'vitest';
import { defineSite, type Locale, type SiteParams } from '../src/lib/site.ts';

const en: Locale = { code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr', name: 'English' };
const ar: Locale = { code: 'ar', lang: 'ar', ogLocale: 'ar_SA', dir: 'rtl', name: 'العربية' };

const valid: SiteParams = {
  brand: { name: 'Example Studio' },
  domain: 'example.com',
  worker: 'example-studio',
  analytics: { provider: 'off' },
  languages: { defaultLocale: 'en', prefixDefaultLocale: false, locales: [en, ar] },
};

const withLanguages = (languages: Partial<SiteParams['languages']>) =>
  defineSite({ ...valid, languages: { ...valid.languages, ...languages } });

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

  it('prefixes every locale but the default, unless the prefix policy says otherwise', () => {
    expect(defineSite(valid).defaultLocale).toBe(en);
    expect(defineSite(valid).prefixedLocales).toEqual([ar]);
    expect(withLanguages({ prefixDefaultLocale: true }).prefixedLocales).toEqual([en, ar]);
  });

  it.each([
    ['a default locale that is not listed', { defaultLocale: 'fr' }, /defaultLocale "fr"/],
    ['a locale listed twice', { locales: [en, en] }, /listed twice/],
    ['an uppercase locale code', { locales: [en, { ...ar, code: 'AR' }] }, /locale code "AR"/],
    ['a non-canonical lang', { locales: [en, { ...ar, lang: 'ar_sa' }] }, /lang "ar_sa"/],
    ['a malformed OG locale', { locales: [en, { ...ar, ogLocale: 'ar-SA' }] }, /ogLocale "ar-SA"/],
    ['an empty language name', { locales: [en, { ...ar, name: ' ' }] }, /name is empty/],
  ])('rejects languages with %s', (_, languages, message) => {
    expect(() => withLanguages(languages)).toThrow(message);
  });
});
