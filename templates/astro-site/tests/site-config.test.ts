import { describe, expect, it } from 'vitest';
import { defineSite, type Locale, type SiteParams } from '../src/lib/site.ts';

const en: Locale = { code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr', name: 'English' };
const ar: Locale = { code: 'ar', lang: 'ar', ogLocale: 'ar_SA', dir: 'rtl', name: 'العربية' };

const valid: SiteParams = {
  brand: { name: 'Example Studio', shareImage: '/share.png' },
  domain: 'example.com',
  worker: 'example-studio',
  robots: 'default',
  business: { type: 'Organization' },
  languages: { defaultLocale: 'en', prefixDefaultLocale: false, locales: [en, ar] },
  contact: {
    channels: {
      whatsapp: { phone: '+15555550100' },
      phone: { phone: '+15555550100', display: '+1 555 555 0100' },
      email: { address: 'hello@example.com' },
    },
    order: ['whatsapp', 'phone', 'email'],
  },
};

const withLanguages = (languages: Partial<SiteParams['languages']>) =>
  defineSite({ ...valid, languages: { ...valid.languages, ...languages } });

describe('defineSite', () => {
  it('derives the site URL and the preview Worker name', () => {
    const site = defineSite(valid);
    expect(site.url.href).toBe('https://example.com/');
    expect(site.previewWorker).toBe('example-studio-preview');
  });

  it('accepts full business facts and block-ai-training robots policy', () => {
    const site = defineSite({
      ...valid,
      robots: 'block-ai-training',
      business: {
        type: 'ProfessionalService',
        email: 'hello@example.com',
        telephone: '+1-555-0100',
        address: {
          streetAddress: '100 Main St',
          addressLocality: 'Portland',
          postalCode: '97204',
          addressCountry: 'US',
        },
        sameAs: ['https://example.org/studio'],
      },
    });
    expect(site.robots).toBe('block-ai-training');
    expect(site.business.type).toBe('ProfessionalService');
  });

  it.each([
    ['no leading slash', 'share.png'],
    ['an absolute URL', 'https://example.com/share.png'],
    ['a bare slash', '/'],
    ['empty', ''],
  ])('rejects a shareImage with %s', (_, shareImage) => {
    expect(() => defineSite({ ...valid, brand: { ...valid.brand, shareImage } })).toThrow(/shareImage/);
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

  it('rejects an unknown robots policy', () => {
    expect(() => defineSite({ ...valid, robots: 'disallow-all' as SiteParams['robots'] })).toThrow(/robots/);
  });

  it.each([
    ['a non-PascalCase business.type', { type: 'organization' }, /business\.type/],
    ['a business.type with punctuation', { type: 'Local_Business' }, /business\.type/],
    ['a malformed business.email', { type: 'Organization', email: 'not-an-email' }, /business\.email/],
    ['an empty business.telephone', { type: 'Organization', telephone: '  ' }, /business\.telephone/],
    [
      'an empty streetAddress',
      { type: 'Organization', address: { streetAddress: ' ', addressLocality: 'London', addressCountry: 'GB' } },
      /streetAddress/,
    ],
    [
      'an empty addressLocality',
      { type: 'Organization', address: { streetAddress: '1 Main', addressLocality: '', addressCountry: 'GB' } },
      /addressLocality/,
    ],
    [
      'an empty postalCode',
      {
        type: 'Organization',
        address: { streetAddress: '1 Main', addressLocality: 'London', postalCode: ' ', addressCountry: 'GB' },
      },
      /postalCode/,
    ],
    [
      'a non-ISO addressCountry',
      { type: 'Organization', address: { streetAddress: '1 Main', addressLocality: 'London', addressCountry: 'UK1' } },
      /addressCountry/,
    ],
    ['a non-https sameAs URL', { type: 'Organization', sameAs: ['http://example.com'] }, /sameAs/],
    ['a relative sameAs URL', { type: 'Organization', sameAs: ['/about'] }, /sameAs/],
  ])('rejects %s', (_, business, message) => {
    expect(() => defineSite({ ...valid, business })).toThrow(message);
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
