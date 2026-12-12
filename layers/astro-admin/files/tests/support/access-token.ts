// A stand-in for a Cloudflare Access team: an RSA key pair made per test run, tokens signed with
// it, and a `fetch` that serves its public keys as the team's certs endpoint does.

export const TEAM_DOMAIN = 'https://example.cloudflareaccess.com';
export const CERTS_URL = `${TEAM_DOMAIN}/cdn-cgi/access/certs`;
export const AUD = '4714c1358e65fe4b408ad6d432a5f878f08194bdb4752441fd56faefa9b2b6f2';

export interface TestKey {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string };
}

const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;

export async function makeKey(kid: string): Promise<TestKey> {
  const pair = await crypto.subtle.generateKey(
    { ...ALGORITHM, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  );
  const { kty, n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { kid, privateKey: pair.privateKey, publicJwk: { kid, kty, n, e, alg: 'RS256', use: 'sig' } };
}

const base64Url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const json = (value: unknown) => base64Url(new TextEncoder().encode(JSON.stringify(value)));

/** Claims as Access issues them for a person, valid from a minute ago for an hour. */
export function claims(nowSeconds: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    aud: [AUD],
    email: 'owner@example.com',
    exp: nowSeconds + 3600,
    iat: nowSeconds - 60,
    nbf: nowSeconds - 60,
    iss: TEAM_DOMAIN,
    type: 'app',
    identity_nonce: 'nonce',
    sub: '7335d417-61da-459d-899c-0a01c76a2f94',
    country: 'VN',
    ...overrides,
  };
}

/** A token signed with `key`; `header` overrides the JOSE header. */
export async function signToken(
  key: TestKey,
  payload: Record<string, unknown>,
  header: Record<string, unknown> = {},
): Promise<string> {
  const signed = `${json({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header })}.${json(payload)}`;
  const signature = await crypto.subtle.sign(ALGORITHM, key.privateKey, new TextEncoder().encode(signed));
  return `${signed}.${base64Url(new Uint8Array(signature))}`;
}

/** A `fetch` that answers only the certs URL, with whichever keys `published` holds at the time. */
export function certsFetch(published: TestKey[], { status = 200 } = {}) {
  const calls: string[] = [];
  const fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url !== CERTS_URL) throw new Error(`unexpected request to ${url}`);
    return Response.json({ keys: published.map((key) => key.publicJwk) }, { status });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}
