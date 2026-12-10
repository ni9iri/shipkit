import type { Dictionary } from '../types.ts';

// Copied to src/i18n/dictionaries/ar.ts by tests/second-locale.test.ts. Placeholders, not translations.
export default {
  home: {
    description: '[ar] home.description',
    intro: '[ar] home.intro',
    cta: '[ar] home.cta',
    imageAlt: '[ar] home.imageAlt',
  },
  contact: {
    title: '[ar] contact.title',
    description: '[ar] contact.description',
    intro: '[ar] contact.intro',
    whatsappMessage: '[ar] contact.whatsappMessage',
    phone: '[ar] contact.phone',
    email: '[ar] contact.email',
    booking: '[ar] contact.booking',
  },
  notFound: {
    title: '[ar] notFound.title',
    body: '[ar] notFound.body',
    homeLink: '[ar] notFound.homeLink',
  },
  nav: {
    label: '[ar] nav.label',
    menu: '[ar] nav.menu',
    home: '[ar] nav.home',
    contact: '[ar] nav.contact',
  },
  footer: {
    contact: '[ar] footer.contact',
  },
  languageSwitch: {
    label: '[ar] languageSwitch.label',
  },
  newTab: '[ar] newTab',
} satisfies Dictionary;
