import { ACCESS_HEADER, type AccessIdentity, type AccessVerifier, createAccessVerifier } from './access.ts';

// The gate in front of every /admin/ route, run by src/middleware.ts. It trusts only a valid
// Access token; with no Access settings, or keys it can't fetch, it refuses.

/** `/admin` and everything under it. */
export const isAdminPath = (pathname: string) => /^\/admin(\/|$)/.test(pathname);

/** Set on every admin response, the refusals included: never indexed, cached, framed or sniffed. */
export const ADMIN_HEADERS: Readonly<Record<string, string>> = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

/** The Worker variables the gate reads. `scripts/wrangler-config.ts` sets them from `src/admin.config.ts`. */
export interface AdminEnv {
  CF_ACCESS_TEAM_DOMAIN?: unknown;
  CF_ACCESS_AUD?: unknown;
}

export interface AccessSettings {
  teamDomain: string;
  aud: string;
}

export const TEAM_DOMAIN = /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/;

/** The Access settings, or nothing when either is unset or malformed. */
export function accessSettings(env: AdminEnv): AccessSettings | undefined {
  const { CF_ACCESS_TEAM_DOMAIN: teamDomain, CF_ACCESS_AUD: aud } = env;
  if (typeof teamDomain !== 'string' || !TEAM_DOMAIN.test(teamDomain)) return undefined;
  if (typeof aud !== 'string' || !/^[0-9a-f]{64}$/.test(aud)) return undefined;
  return { teamDomain, aud };
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Who `astro dev` signs in as. Never in a build: src/middleware.ts reaches this only under `__ADMIN_DEV_SIGN_IN__`. */
export const DEV_EMAIL = 'dev-bypass@localhost';

/** The dev server's stand-in identity, for a request to a loopback host. */
export function devIdentity(url: URL): AccessIdentity | undefined {
  return LOOPBACK.has(url.hostname) ? { email: DEV_EMAIL, subject: 'astro-dev' } : undefined;
}

const SAFE_METHODS = new Set(['GET', 'HEAD']);

/** A browser sends `Origin` with every POST; a cross-site form or script can't make it match. */
export function isSameOrigin(request: Request): boolean {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

export interface GuardOptions {
  env: AdminEnv;
  /** Called unbound, so pass the global `fetch` itself. */
  fetch: typeof globalThis.fetch;
  /** The dev server's identity from `devIdentity`; src/middleware.ts passes it only under `astro dev`. */
  dev?: AccessIdentity;
  now?: () => number;
}

const verifiers = new WeakMap<typeof globalThis.fetch, Map<string, AccessVerifier>>();

/** One verifier, with its key cache, per Access application and `fetch`, for the isolate's life. */
function verifierFor(settings: AccessSettings, fetch: typeof globalThis.fetch, now?: () => number): AccessVerifier {
  const byApp = verifiers.get(fetch) ?? new Map<string, AccessVerifier>();
  verifiers.set(fetch, byApp);
  const id = `${settings.teamDomain} ${settings.aud}`;
  const verifier = byApp.get(id) ?? createAccessVerifier({ ...settings, fetch, now });
  byApp.set(id, verifier);
  return verifier;
}

const refuse = (status: number, message: string) =>
  new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...ADMIN_HEADERS } });

/**
 * Lets a request into the admin, returning who made it, or refuses it with a response. A request
 * that changes something must come from the admin's own origin. Logs name what failed and never
 * carry the token.
 */
export async function guardAdmin(request: Request, options: GuardOptions): Promise<AccessIdentity | Response> {
  if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request)) return refuse(403, 'Cross-site request refused.');
  if (options.dev) return options.dev;

  const settings = accessSettings(options.env);
  if (settings === undefined) {
    console.error('admin: CF_ACCESS_TEAM_DOMAIN or CF_ACCESS_AUD is unset or malformed; see src/admin.config.ts');
    return refuse(503, 'The admin is not set up.');
  }
  const result = await verifierFor(settings, options.fetch, options.now).verify(request.headers.get(ACCESS_HEADER));
  if (result.ok) return result.identity;
  if (result.reason === 'keys-unavailable') {
    console.error('admin: could not fetch the Access signing keys');
    return refuse(503, 'The admin is unavailable.');
  }
  return refuse(403, 'Sign in through Cloudflare Access.');
}

/** The identity src/middleware.ts set, for an admin page. Throws if the page ran without the gate. */
export function signedIn(locals: { admin?: AccessIdentity }): AccessIdentity {
  if (locals.admin === undefined) throw new Error('An admin page ran without src/middleware.ts letting it in.');
  return locals.admin;
}

/** How a saved row names who saved it. */
export const actorName = (identity: AccessIdentity) => identity.email ?? identity.subject;
