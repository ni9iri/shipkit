import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: 'Example Studio', shareImage: '/share.png' },
  domain: 'example.com',
  worker: 'example-studio',
  robots: 'default',
  business: { type: 'Organization' },
  languages: {
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    locales: [{ code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr', name: 'English' }],
  },
});
