import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_HEADER, createAccessVerifier } from '../src/lib/admin/access.ts';
import { ADMIN_HEADERS, DEV_EMAIL, devIdentity, guardAdmin, isAdminPath } from '../src/lib/admin/guard.ts';
import {
  AUD,
  CERTS_URL,
  certsFetch,
  claims,
  makeKey,
  signToken,
  TEAM_DOMAIN,
  type TestKey,
} from './support/access-token.ts';

// The Access token checks, with a key pair made for this run and a stub of the team's certs
// endpoint: no request leaves the test.

const NOW = Date.UTC(2026, 11, 1, 9, 30) / 1000;
let key: TestKey;
let other: TestKey;
beforeAll(async () => {
  key = await makeKey('key-1');
  other = await makeKey('key-2');
});

let logged: string[];
beforeEach(() => {
  logged = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    logged.push(args.map(String).join(' '));
  });
});
afterEach(() => vi.restoreAllMocks());

function verifier({ published = [key], at = () => NOW * 1000 } = {}) {
  const certs = certsFetch(published);
  return {
    ...createAccessVerifier({ teamDomain: TEAM_DOMAIN, aud: AUD, fetch: certs.fetch, now: at }),
    calls: certs.calls,
  };
}

describe('the Access token check', () => {
  it('accepts a valid token and returns who signed in', async () => {
    const { verify, calls } = verifier();
    expect(await verify(await signToken(key, claims(NOW)))).toEqual({
      ok: true,
      identity: { email: 'owner@example.com', subject: '7335d417-61da-459d-899c-0a01c76a2f94' },
    });
    expect(calls).toEqual([CERTS_URL]);
  });

  it('accepts a service token, named by its client ID', async () => {
    const service = claims(NOW, { email: undefined, sub: '', common_name: 'client-id.access' });
    expect(await verifier().verify(await signToken(key, service))).toEqual({
      ok: true,
      identity: { subject: 'client-id.access' },
    });
  });

  it('accepts an audience given as a string', async () => {
    expect((await verifier().verify(await signToken(key, claims(NOW, { aud: AUD })))).ok).toBe(true);
  });

  it('refuses a missing token', async () => {
    const { verify, calls } = verifier();
    expect(await verify(null)).toEqual({ ok: false, reason: 'missing' });
    expect(await verify('')).toEqual({ ok: false, reason: 'missing' });
    expect(calls).toEqual([]);
  });

  it('refuses a token that is not a JWT', async () => {
    const { verify } = verifier();
    for (const token of ['not-a-jwt', 'a.b', 'a.b.c.d', '!!.??.**', 'e30.e30.e30']) {
      expect(await verify(token), token).toMatchObject({ ok: false });
    }
    expect(await verify('a.b.c')).toEqual({ ok: false, reason: 'malformed' });
  });

  it('refuses a bad signature: signed by another key under the same key id', async () => {
    const forged = await signToken({ ...other, kid: key.kid }, claims(NOW));
    expect(await verifier().verify(forged)).toEqual({ ok: false, reason: 'signature' });
  });

  it('refuses a token whose claims were changed after signing', async () => {
    const [header, , signature] = (await signToken(key, claims(NOW))).split('.');
    const payload = Buffer.from(JSON.stringify(claims(NOW, { email: 'attacker@example.com' }))).toString('base64url');
    expect(await verifier().verify(`${header}.${payload}.${signature}`)).toEqual({ ok: false, reason: 'signature' });
  });

  it('refuses any algorithm but RS256, such as none or HS256', async () => {
    const { verify } = verifier();
    const unsigned = (await signToken(key, claims(NOW), { alg: 'none' })).replace(/\.[^.]+$/, '.');
    expect(await verify(unsigned)).toEqual({ ok: false, reason: 'algorithm' });
    expect(await verify(await signToken(key, claims(NOW), { alg: 'HS256' }))).toEqual({
      ok: false,
      reason: 'algorithm',
    });
  });

  it('refuses the wrong audience', async () => {
    const token = await signToken(key, claims(NOW, { aud: ['another-application'] }));
    expect(await verifier().verify(token)).toEqual({ ok: false, reason: 'audience' });
  });

  it('refuses the wrong issuer', async () => {
    const token = await signToken(key, claims(NOW, { iss: 'https://attacker.cloudflareaccess.com' }));
    expect(await verifier().verify(token)).toEqual({ ok: false, reason: 'issuer' });
  });

  it('refuses an expired token, or one without exp', async () => {
    const { verify } = verifier();
    expect(await verify(await signToken(key, claims(NOW, { exp: NOW - 1 })))).toEqual({ ok: false, reason: 'expired' });
    expect(await verify(await signToken(key, claims(NOW, { exp: NOW })))).toEqual({ ok: false, reason: 'expired' });
    expect(await verify(await signToken(key, claims(NOW, { exp: undefined })))).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('refuses a token that is not valid yet', async () => {
    const token = await signToken(key, claims(NOW, { nbf: NOW + 60 }));
    expect(await verifier().verify(token)).toEqual({ ok: false, reason: 'not-yet-valid' });
  });

  it('refuses a token signed by a key the team does not publish', async () => {
    expect(await verifier().verify(await signToken(other, claims(NOW)))).toEqual({ ok: false, reason: 'unknown-key' });
  });

  it('fails closed when the signing keys cannot be fetched', async () => {
    const certs = certsFetch([key], { status: 500 });
    const { verify } = createAccessVerifier({
      teamDomain: TEAM_DOMAIN,
      aud: AUD,
      fetch: certs.fetch,
      now: () => NOW * 1000,
    });
    expect(await verify(await signToken(key, claims(NOW)))).toEqual({ ok: false, reason: 'keys-unavailable' });
  });

  it('backs off after a failed fetch instead of calling the certs endpoint on every request', async () => {
    let now = NOW * 1000;
    let status = 500;
    const calls: string[] = [];
    const fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return Response.json({ keys: [key.publicJwk] }, { status });
    }) as typeof globalThis.fetch;
    const { verify } = createAccessVerifier({ teamDomain: TEAM_DOMAIN, aud: AUD, fetch, now: () => now });
    const token = await signToken(key, claims(NOW));
    for (let i = 0; i < 3; i++) expect(await verify(token)).toEqual({ ok: false, reason: 'keys-unavailable' });
    expect(calls).toHaveLength(1);

    status = 200;
    now += 5 * 1000;
    expect((await verify(token)).ok).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it('skips a published key it cannot import, and still accepts tokens signed by the others', async () => {
    const fetch = (async () =>
      Response.json({
        keys: [{ kty: 'RSA', kid: 'broken', n: '!!', e: 'AQAB' }, key.publicJwk],
      })) as typeof globalThis.fetch;
    const { verify } = createAccessVerifier({ teamDomain: TEAM_DOMAIN, aud: AUD, fetch, now: () => NOW * 1000 });
    expect((await verify(await signToken(key, claims(NOW)))).ok).toBe(true);
  });

  it('caches the keys, and fetches them again after the TTL', async () => {
    let now = NOW * 1000;
    const { verify, calls } = verifier({ at: () => now });
    const token = await signToken(key, claims(NOW));
    await verify(token);
    now += 59 * 60 * 1000;
    expect((await verify(token)).ok).toBe(true);
    expect(calls).toHaveLength(1);
    now += 2 * 60 * 1000;
    await verify(token);
    expect(calls).toHaveLength(2);
  });

  it('fetches the keys once more for an unknown key id, as after a rotation, but not again right away', async () => {
    let now = NOW * 1000;
    const published = [key];
    const { verify, calls } = verifier({ published, at: () => now });
    expect((await verify(await signToken(key, claims(NOW)))).ok).toBe(true);

    published.push(other);
    now += 60 * 1000;
    expect((await verify(await signToken(other, claims(NOW + 60)))).ok).toBe(true);
    expect(calls).toHaveLength(2);

    const unknown = await makeKey('key-3');
    expect(await verify(await signToken(unknown, claims(NOW + 60)))).toEqual({ ok: false, reason: 'unknown-key' });
    expect(calls).toHaveLength(2);
  });
});

describe('the admin gate', () => {
  const env = { CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN, CF_ACCESS_AUD: AUD };
  const request = (headers: Record<string, string> = {}, init: RequestInit = {}) =>
    new Request('https://example.com/admin/', { ...init, headers });
  const options = (published = [key]) => ({ env, fetch: certsFetch(published).fetch, now: () => NOW * 1000 });

  async function refusal(response: unknown, status: number) {
    expect(response).toBeInstanceOf(Response);
    const refused = response as Response;
    expect(refused.status).toBe(status);
    for (const [name, value] of Object.entries(ADMIN_HEADERS)) expect(refused.headers.get(name)).toBe(value);
    return refused.text();
  }

  it('guards /admin and everything under it, and nothing else', () => {
    for (const path of ['/admin', '/admin/', '/admin/notes/1/', '/admin/inquiries/'])
      expect(isAdminPath(path), path).toBe(true);
    for (const path of ['/', '/administer/', '/contact/', '/api/inquiry', '/en/admin/'])
      expect(isAdminPath(path), path).toBe(false);
  });

  it('lets in a request with a valid token', async () => {
    const token = await signToken(key, claims(NOW));
    expect(await guardAdmin(request({ [ACCESS_HEADER]: token }), options())).toEqual({
      email: 'owner@example.com',
      subject: '7335d417-61da-459d-899c-0a01c76a2f94',
    });
  });

  it('refuses a request without a token, whatever other headers claim', async () => {
    const spoofed = request({
      'Cf-Access-Authenticated-User-Email': 'owner@example.com',
      Cookie: `CF_Authorization=${await signToken(key, claims(NOW))}`,
      Authorization: 'Bearer anything',
      'X-Forwarded-For': '127.0.0.1',
    });
    expect(await refusal(await guardAdmin(spoofed, options()), 403)).not.toContain('owner@example.com');
  });

  it('refuses a token that fails any check', async () => {
    const token = await signToken(key, claims(NOW, { aud: ['another-application'] }));
    await refusal(await guardAdmin(request({ [ACCESS_HEADER]: token }), options()), 403);
  });

  it('fails closed with 503 when the Access settings are unset or malformed', async () => {
    const token = await signToken(key, claims(NOW));
    for (const broken of [
      {},
      { ...env, CF_ACCESS_AUD: '' },
      { ...env, CF_ACCESS_AUD: 'not-a-tag' },
      { ...env, CF_ACCESS_TEAM_DOMAIN: 'https://attacker.example.com' },
      { ...env, CF_ACCESS_TEAM_DOMAIN: 'http://example.cloudflareaccess.com' },
    ]) {
      await refusal(await guardAdmin(request({ [ACCESS_HEADER]: token }), { ...options(), env: broken }), 503);
    }
    expect(logged.join('\n')).toContain('CF_ACCESS_AUD');
  });

  it('fails closed with 503 when the signing keys cannot be fetched, and logs no token', async () => {
    const token = await signToken(key, claims(NOW));
    const failing = (async () => new Response('down', { status: 502 })) as typeof fetch;
    await refusal(await guardAdmin(request({ [ACCESS_HEADER]: token }), { ...options(), fetch: failing }), 503);
    expect(logged.join('\n')).not.toContain(token);
  });

  it('refuses a cross-site or Origin-less POST, even with a valid token', async () => {
    const token = await signToken(key, claims(NOW));
    const post = (origin?: string) =>
      request({ [ACCESS_HEADER]: token, ...(origin && { Origin: origin }) }, { method: 'POST', body: 'title=x' });
    await refusal(await guardAdmin(post('https://attacker.example.com'), options()), 403);
    await refusal(await guardAdmin(post('null'), options()), 403);
    await refusal(await guardAdmin(post(), options()), 403);
    expect(await guardAdmin(post('https://example.com'), options())).toMatchObject({ email: 'owner@example.com' });
  });

  it('signs in the dev server only when it passes a dev identity, and only for loopback hosts', async () => {
    expect(devIdentity(new URL('http://localhost:4321/admin/'))).toEqual({ email: DEV_EMAIL, subject: 'astro-dev' });
    expect(devIdentity(new URL('http://127.0.0.1:4321/admin/'))?.email).toBe(DEV_EMAIL);
    expect(devIdentity(new URL('http://[::1]:4321/admin/'))?.email).toBe(DEV_EMAIL);
    for (const host of [
      'https://example.com',
      'https://example-studio-preview.example.workers.dev',
      'http://localhost.example.com',
    ]) {
      expect(devIdentity(new URL(`${host}/admin/`)), host).toBeUndefined();
    }
    const dev = devIdentity(new URL('http://localhost:4321/admin/'));
    expect(await guardAdmin(request(), { ...options(), dev })).toEqual(dev);
    await refusal(await guardAdmin(request(), options()), 403);
  });
});
