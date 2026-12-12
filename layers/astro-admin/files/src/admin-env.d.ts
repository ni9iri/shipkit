// Types for the small admin's runtime, without the full Workers types: the Worker's env (see
// src/admin.config.ts) and who Cloudflare Access let in.

declare module 'cloudflare:workers' {
  export const env: {
    DB?: unknown;
    CF_ACCESS_TEAM_DOMAIN?: unknown;
    CF_ACCESS_AUD?: unknown;
  };
}

declare namespace App {
  interface Locals {
    /** Set by src/middleware.ts on every /admin/ request it lets through. */
    admin?: import('./lib/admin/access.ts').AccessIdentity;
  }
}
