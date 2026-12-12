import { defineAdmin } from './lib/admin/config.ts';
import site from './site.config.ts';

// The small admin's Cloudflare settings, one per Worker. They are identifiers, not secrets:
// `npm run wrangler:config` writes them into wrangler.jsonc. docs/deploy.md ("Small admin") says
// where each comes from.
export default defineAdmin({
  access: {
    teamDomain: 'https://example.cloudflareaccess.com',
    // Until an AUD tag is set, that Worker's /admin/ answers 503 to everyone.
    aud: { preview: '', production: '' },
  },
  database: {
    preview: { name: `${site.previewWorker}-admin`, id: '00000000-0000-0000-0000-000000000000' },
    production: { name: `${site.worker}-admin`, id: '00000000-0000-0000-0000-000000000000' },
  },
});
