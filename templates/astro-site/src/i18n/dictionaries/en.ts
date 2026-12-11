import type { Dictionary } from '../types.ts';

export default {
  home: {
    description: 'A static Astro site started from the ShipKit Astro site Template.',
    intro: 'This Project was started from the ShipKit Astro site Template.',
    cta: 'Get in touch',
    imageAlt: 'Overlapping circles and a band of colour in front of a hill at dusk',
  },
  contact: {
    title: 'Contact',
    description: 'Reach the team by chat, phone or email, or book a time.',
    intro: 'Pick the way that suits you. We answer within one working day.',
    whatsappMessage: 'Hello! I found you on your website and have a question.',
    phone: 'Call',
    email: 'Email',
    booking: 'Book a time',
  },
  notFound: {
    title: 'Page not found',
    body: 'This page moved or never existed.',
    homeLink: 'Back to the home page',
  },
  nav: {
    label: 'Main',
    menu: 'Menu',
    home: 'Home',
    contact: 'Contact',
  },
  footer: {
    contact: 'Contact',
  },
  languageSwitch: {
    label: 'Language',
  },
  newTab: '(opens in a new tab)',
} satisfies Dictionary;
