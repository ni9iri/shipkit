import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { ADMIN_HEADERS, devIdentity, guardAdmin, isAdminPath } from './lib/admin/guard.ts';

// Gates /admin/ behind Cloudflare Access. Public pages are prerendered and never reach it.
//
// `__ADMIN_DEV_SIGN_IN__` is true only under `astro dev` (src/lib/admin/integration.ts); every
// build replaces it with `false`, so the dev sign-in below is not in a deployed Worker at all.
// tests/admin-route.test.ts checks the built Worker for it.
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered || !isAdminPath(context.url.pathname)) return next();

  const identity = await guardAdmin(context.request, {
    env,
    fetch,
    dev: __ADMIN_DEV_SIGN_IN__ ? devIdentity(context.url) : undefined,
  });
  if (identity instanceof Response) return identity;
  context.locals.admin = identity;

  const response = await next();
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(ADMIN_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
