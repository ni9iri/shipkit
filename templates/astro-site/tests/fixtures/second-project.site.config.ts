import { defineSite } from './lib/site.ts';

export default defineSite({
  brand: { name: 'Northwind Atelier' },
  domain: 'northwind-atelier.test',
  worker: 'northwind-atelier',
  analytics: { provider: 'cloudflare', token: '0123456789abcdef0123456789abcdef' },
});
