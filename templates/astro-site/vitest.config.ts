/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// Unit tests and HTTP tests against the built site. Run `npm run build` first: the global
// setup serves dist/ with `wrangler dev` and stops it afterwards.
export default getViteConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/support/global-setup.ts'],
    testTimeout: 15_000,
    hookTimeout: 45_000,
  },
});
