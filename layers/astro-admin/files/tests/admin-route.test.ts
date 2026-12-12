import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { ACCESS_HEADER } from '../src/lib/admin/access.ts';
import { ADMIN_HEADERS, DEV_EMAIL } from '../src/lib/admin/guard.ts';
import { type PreviewServer, startPreviewServer } from './support/preview-server.ts';

// The admin gate on the built Worker, served by `wrangler dev` on 127.0.0.1. Every request here is
// refused before the Worker would fetch Access's keys, so none leaves the machine;
// tests/admin-access.test.ts covers valid tokens with a test key pair.

const root = new URL('../', import.meta.url);
const AUD = '4714c1358e65fe4b408ad6d432a5f878f08194bdb4752441fd56faefa9b2b6f2';
const SCREENS = [
  '/admin',
  '/admin/',
  '/admin/notes/1/',
  ...(existsSync(new URL('src/pages/admin/inquiries.astro', root)) ? ['/admin/inquiries/'] : []),
];

let server: PreviewServer;
beforeAll(async () => {
  server = await startPreviewServer({ vars: { CF_ACCESS_AUD: AUD } });
});
afterAll(() => server?.stop());

/** A request as a browser sends it, `Sec-Fetch-*` included, which `fetch` can't set. */
function send(
  path: string,
  { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: string } = {},
) {
  const url = new URL(path, server.baseUrl);
  return new Promise<Response>((resolve, reject) => {
    const req = request(url, {
      method,
      headers: {
        Accept: 'text/html',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Site': 'same-origin',
        ...(body !== undefined && {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': String(Buffer.byteLength(body)),
        }),
        ...headers,
      },
    });
    req.on('response', async (res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of res) chunks.push(chunk);
      const responseHeaders = new Headers();
      for (const [name, value] of Object.entries(res.headers)) {
        if (typeof value === 'string') responseHeaders.set(name, value);
      }
      resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: responseHeaders }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function expectRefused(response: Response, status = 403) {
  expect(response.status).toBe(status);
  for (const [name, value] of Object.entries(ADMIN_HEADERS)) expect(response.headers.get(name)).toBe(value);
  const text = await response.text();
  expect(text).not.toContain('<form');
  expect(text).not.toContain(DEV_EMAIL);
}

/** Every file under a directory, relative to it. */
const filesIn = (dir: URL) => readdirSync(dir, { recursive: true, encoding: 'utf8' });

describe('the admin on the built Worker', () => {
  it('renders every admin screen on the Worker, and builds none of them as a page', () => {
    const pages = new URL('src/pages/', root);
    const screens = filesIn(new URL('admin/', pages)).filter((file) => file.endsWith('.astro'));
    expect(screens.length).toBeGreaterThan(0);
    expect(screens.length).toBeLessThanOrEqual(3);
    for (const file of screens) {
      expect(readFileSync(new URL(`admin/${file}`, pages), 'utf8'), file).toMatch(/export const prerender = false/);
    }
    expect(existsSync(new URL('dist/admin', root))).toBe(false);
  });

  it('refuses every screen without an Access token, even from localhost', async () => {
    for (const path of SCREENS) await expectRefused(await send(path));
  });

  it('answers a path no screen matches as not found, with nothing from the admin', async () => {
    const response = await send('/admin/no-such-screen/');
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('<form method="post"');
  });

  it('trusts no other header or cookie for who is signed in', async () => {
    const response = await send('/admin/', {
      headers: {
        'Cf-Access-Authenticated-User-Email': 'owner@example.com',
        Cookie: 'CF_Authorization=a-cookie-is-never-read',
        'X-Forwarded-For': '127.0.0.1',
      },
    });
    await expectRefused(response);
  });

  it('refuses a token that is not a JWT', async () => {
    await expectRefused(await send('/admin/', { headers: { [ACCESS_HEADER]: 'not.a.jwt' } }));
  });

  it('refuses a cross-site post', async () => {
    const response = await send('/admin/', {
      method: 'POST',
      body: 'title=Hello&status=open',
      headers: { Origin: 'https://attacker.example.com', 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(response.status).toBe(403);
  });

  it('holds no dev sign-in: the build dropped it', () => {
    expect(readFileSync(new URL('src/lib/admin/guard.ts', root), 'utf8')).toContain(DEV_EMAIL);
    const built = filesIn(new URL('dist-worker/', root)).filter((file) => /\.(m?js|json)$/.test(file));
    expect(built.length).toBeGreaterThan(0);
    for (const file of built) {
      expect(readFileSync(new URL(`dist-worker/${file}`, root), 'utf8'), file).not.toContain(DEV_EMAIL);
    }
  });

  it('keeps the admin out of the sitemap and llms.txt', async () => {
    const sitemaps = filesIn(new URL('dist/', root)).filter((file) => /^sitemap.*\.xml$/.test(file));
    expect(sitemaps.length).toBeGreaterThan(0);
    for (const file of sitemaps)
      expect(readFileSync(new URL(`dist/${file}`, root), 'utf8'), file).not.toContain('/admin');
    expect(await (await send('/llms.txt')).text()).not.toContain('/admin');
  });

  it('answers 503 while the Worker has no AUD tag', async () => {
    // The shared preview server runs wrangler.jsonc as committed, with src/admin.config.ts's empty AUD tags.
    const response = await fetch(new URL('/admin/', inject('baseUrl')));
    await expectRefused(response, 503);
  });
});
