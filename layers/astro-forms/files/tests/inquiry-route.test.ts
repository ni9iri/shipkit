import { readdirSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PAGE_HEADERS } from '../src/lib/inquiry/headers.ts';
import site from '../src/site.config.ts';
import { type PreviewServer, startPreviewServer } from './support/preview-server.ts';

// POST /api/inquiry on the built Worker, served by `wrangler dev` with test secrets. Every case
// here stops before Siteverify or Resend, so no request leaves the machine; tests/inquiry.test.ts
// covers those calls with stubs.

const root = new URL('../', import.meta.url);
const VALID = {
  locale: site.defaultLocale.code,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '',
  topic: 'redesign',
  message: 'We would like a new site before spring.',
  consent: 'yes',
};

let server: PreviewServer;
beforeAll(async () => {
  server = await startPreviewServer({
    vars: {
      TURNSTILE_SECRET_KEY: '2x0000000000000000000000000000000AA',
      RESEND_API_KEY: 're_test_route',
      INQUIRY_TO_EMAIL: 'inbox@example.com',
    },
  });
});
afterAll(() => server?.stop());

/**
 * Posts the fields as a browser's form submission does. `fetch` can't: it drops the `Sec-Fetch-*`
 * headers, and Workers static assets answer a navigation request itself, with a 405, unless the
 * path runs the Worker first. Astro refuses a cross-site Origin.
 */
function post(fields: Record<string, string>, headers: Record<string, string> = {}): Promise<Response> {
  const body = new URLSearchParams(fields).toString();
  const url = new URL('/api/inquiry', server.baseUrl);
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        Accept: 'text/html',
        Origin: server.baseUrl,
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Site': 'same-origin',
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

async function page(response: Response) {
  return cheerio.load(await response.text());
}

/** Every file under src/pages that opts out of prerendering. */
function onDemandRoutes(dir = new URL('src/pages/', root)): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(astro|ts)$/.test(file))
    .filter((file) => /export const prerender = false/.test(readFileSync(new URL(file, dir), 'utf8')));
}

/** The `/*` block of public/_headers, which Cloudflare applies to static assets. */
function staticPageHeaders(): Record<string, string> {
  const lines = readFileSync(new URL('public/_headers', root), 'utf8').split('\n');
  const block = lines.slice(lines.indexOf('/*') + 1);
  const end = block.findIndex((line) => !/^\s+\S/.test(line));
  return Object.fromEntries(
    block.slice(0, end).map((line) => {
      const [name, ...value] = line.trim().split(':');
      return [name, value.join(':').trim()];
    }),
  );
}

describe('the inquiry route', () => {
  it('is the only public route that runs on the Worker; every page stays prerendered', () => {
    // The small admin's screens (`--admin small`) run on the Worker too, behind Cloudflare Access.
    expect(onDemandRoutes().filter((route) => !route.startsWith('admin/'))).toEqual(['api/inquiry.astro']);
    const contact = readFileSync(fileURLToPath(new URL('dist/contact/index.html', root)), 'utf8');
    const $ = cheerio.load(contact);
    expect($('#inquiry form').attr('action')).toBe('/api/inquiry');
    expect($('#inquiry form').attr('method')).toBe('post');
    expect($('.cf-turnstile').attr('data-sitekey')).toBeTruthy();
  });

  it('answers 405 to anything but POST', async () => {
    const response = await fetch(new URL('/api/inquiry', server.baseUrl));
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
  });

  it('refuses a cross-site form post', async () => {
    const response = await post(VALID, { Origin: 'https://attacker.example.com' });
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain('inquiry-status');
  });

  it('re-renders the contact page with field errors, a focused summary and the typed values', async () => {
    const response = await post({ ...VALID, email: 'ada@example', message: 'Hi' });
    expect(response.status).toBe(422);
    const $ = await page(response);
    expect($('html').attr('lang')).toBe(site.defaultLocale.lang);
    expect($('link[rel="canonical"]').attr('href')).toMatch(/\/contact\/$/);

    const summary = $('#inquiry-errors');
    expect(summary.attr('role')).toBe('alert');
    expect(summary.attr('autofocus')).toBeDefined();
    expect(
      summary
        .find('a')
        .map((_, a) => $(a).attr('href'))
        .get(),
    ).toEqual(['#email', '#message']);

    expect($('#email').attr('aria-invalid')).toBe('true');
    expect($('#email').attr('value')).toBe('ada@example');
    expect($('#message').text()).toBe('Hi');
    expect($('#name').attr('value')).toBe(VALID.name);
    expect($('#name').attr('aria-invalid')).toBeUndefined();
    expect($('#topic option[selected]').attr('value')).toBe('redesign');
    expect($('#consent').attr('checked')).toBeDefined();
  });

  it('fails the spam check without a Turnstile token, keeping the values', async () => {
    const response = await post(VALID);
    expect(response.status).toBe(403);
    const $ = await page(response);
    expect($('#inquiry-failed').attr('role')).toBe('alert');
    expect($('#inquiry-failed').attr('autofocus')).toBeDefined();
    expect($('#email').attr('value')).toBe(VALID.email);
    expect($('.cf-turnstile').length).toBe(1);
  });

  it('answers a filled honeypot with the success message and no form', async () => {
    const response = await post({ ...VALID, website: 'https://spam.example.com' });
    expect(response.status).toBe(200);
    const $ = await page(response);
    expect($('#inquiry-status').attr('role')).toBe('status');
    expect($('#inquiry-status').attr('autofocus')).toBeDefined();
    expect($('#inquiry form').length).toBe(0);
  });

  it('sends the static pages’ security headers and is never cached', async () => {
    expect(PAGE_HEADERS).toEqual(staticPageHeaders());
    const response = await post({ ...VALID, email: 'nope' });
    for (const [name, value] of Object.entries(PAGE_HEADERS)) expect(response.headers.get(name)).toBe(value);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('rejects a body too large to be a form', async () => {
    const response = await post({ ...VALID, message: 'a'.repeat(70_000) });
    expect(response.status).toBe(413);
  });
});
