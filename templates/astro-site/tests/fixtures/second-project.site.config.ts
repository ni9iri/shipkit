import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: 'Northwind Atelier', shareImage: '/share.png' },
  domain: 'northwind-atelier.test',
  worker: 'northwind-atelier',
  robots: 'block-ai-training',
  business: {
    type: 'ProfessionalService',
    email: 'hello@northwind-atelier.test',
    address: {
      streetAddress: '10 Harbor Way',
      addressLocality: 'Bristol',
      postalCode: 'BS1 4TR',
      addressCountry: 'GB',
    },
    sameAs: ['https://northwind-atelier.test/about'],
  },
  languages: {
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    locales: [{ code: 'en', lang: 'en-GB', ogLocale: 'en_GB', dir: 'ltr', name: 'English' }],
  },
  contact: {
    channels: {
      booking: { url: 'https://cal.northwind-atelier.test/visit' },
      telegram: { username: 'northwind_atelier' },
      whatsapp: { phone: '+441179460000' },
      email: { address: 'hello@northwind-atelier.test' },
    },
    order: ['booking', 'whatsapp', 'telegram', 'email'],
  },
});
