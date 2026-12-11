import { describe, expect, it } from 'vitest';
import en from '../src/i18n/dictionaries/en.ts';
import { useTranslations } from '../src/i18n/index.ts';
import { type Contact, checkContact, contactLinks } from '../src/lib/contact-channels.ts';
import site from '../src/site.config.ts';
import { fetchHtml } from './support/http.ts';
import { localeRoute } from './support/pages.ts';

const contact: Contact = {
  channels: {
    whatsapp: { phone: '+84901234567' },
    zalo: { phone: '+84901234567' },
    telegram: { username: 'example_studio' },
    phone: { phone: '+84901234567', display: '090 123 4567' },
    email: { address: 'hello@example.com' },
    booking: { url: 'https://cal.example.net/example' },
  },
  order: ['whatsapp', 'phone', 'email', 'booking', 'telegram', 'zalo'],
  orderByLocale: { vi: ['zalo', 'phone', 'whatsapp', 'email', 'booking', 'telegram'] },
};

describe('contactLinks', () => {
  it('lists the channels in the locale’s own order, or the default order', () => {
    expect(contactLinks(contact, 'vi', en.contact).map((link) => link.kind)).toEqual(contact.orderByLocale?.vi);
    expect(contactLinks(contact, 'en', en.contact).map((link) => link.kind)).toEqual(contact.order);
  });

  it('builds each deep link, and prefills the WhatsApp message', () => {
    const links = Object.fromEntries(contactLinks(contact, 'en', en.contact).map((link) => [link.kind, link]));
    const whatsapp = new URL(links.whatsapp?.href ?? '');
    expect(whatsapp.origin + whatsapp.pathname).toBe('https://wa.me/84901234567');
    expect(whatsapp.searchParams.get('text')).toBe(en.contact.whatsappMessage);
    expect(links.zalo?.href).toBe('https://zalo.me/84901234567');
    expect(links.telegram?.href).toBe('https://t.me/example_studio');
    expect(links.phone).toMatchObject({ href: 'tel:+84901234567', detail: '090 123 4567', newTab: false });
    expect(links.email).toMatchObject({ href: 'mailto:hello@example.com', newTab: false });
    expect(links.booking).toMatchObject({ href: 'https://cal.example.net/example', newTab: true });
  });
});

describe('checkContact', () => {
  it('accepts a full config', () => {
    expect(() => checkContact(contact, ['en', 'vi'])).not.toThrow();
  });

  it.each<[string, Contact, RegExp]>([
    [
      'a phone not in E.164 form',
      { ...contact, channels: { ...contact.channels, zalo: { phone: '+0901' } } },
      /zalo\.phone/,
    ],
    ['an order missing a channel', { ...contact, order: contact.order.slice(1) }, /contact\.order lists/],
    ['an order naming a channel twice', { ...contact, order: [...contact.order, 'email'] }, /contact\.order lists/],
    ['an order for an unknown locale', { ...contact, orderByLocale: { fr: contact.order } }, /orderByLocale\.fr/],
    [
      'a booking URL that is not https',
      { ...contact, channels: { ...contact.channels, booking: { url: 'http://x.test' } } },
      /booking\.url/,
    ],
  ])('rejects %s', (_, bad, message) => {
    expect(() => checkContact(bad, ['en', 'vi'])).toThrow(message);
  });
});

describe.each(site.languages.locales)('contact links on the built pages ($code)', (locale) => {
  const expected = contactLinks(site.contact, locale.code, useTranslations(locale).contact);

  for (const route of ['', 'contact']) {
    const path = localeRoute(locale, route);
    it(`${path} renders the channels in the configured order, WhatsApp with its prefilled message`, async () => {
      const { $ } = await fetchHtml(path);
      for (const list of $('[data-contact-links]').toArray()) {
        const rendered = $(list)
          .find('a')
          .toArray()
          .map((a) => $(a).attr('href'));
        expect(rendered).toEqual(expected.map((link) => link.href));
      }
      expect($('[data-contact-links]').length).toBe(route === 'contact' ? 2 : 1);
      const whatsapp = $('[data-channel="whatsapp"] a').first().attr('href');
      if (site.contact.channels.whatsapp) {
        expect(new URL(whatsapp ?? '').searchParams.get('text')).toBe(useTranslations(locale).contact.whatsappMessage);
      }
    });
  }
});
