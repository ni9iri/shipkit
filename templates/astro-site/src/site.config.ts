import contract from '../brand.json' with { type: 'json' };
import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: contract.name, shareImage: '/share.png' },
  domain: 'example.com',
  worker: 'example-studio',
  robots: 'default',
  business: { type: 'Organization' },
  languages: {
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    locales: [{ code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr', name: 'English' }],
  },
  contact: {
    channels: {
      whatsapp: { phone: '+15555550100' },
      phone: { phone: '+15555550100', display: '+1 555 555 0100' },
      email: { address: 'hello@example.com' },
      booking: { url: 'https://cal.example.net/example-studio' },
    },
    order: ['whatsapp', 'phone', 'email', 'booking'],
  },
});
