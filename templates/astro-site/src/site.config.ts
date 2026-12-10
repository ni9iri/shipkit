import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: 'Example Studio' },
  domain: 'example.com',
  worker: 'example-studio',
  analytics: { provider: 'off' },
  languages: {
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    locales: [{ code: 'en', lang: 'en', ogLocale: 'en_US', dir: 'ltr', name: 'English' }],
  },
});
