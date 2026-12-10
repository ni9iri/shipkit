import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: 'Example Studio' },
  domain: 'example.com',
  worker: 'example-studio',
  analytics: { provider: 'off' },
});
