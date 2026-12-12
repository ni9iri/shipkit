// Verifies the Cloudflare Access application token (the `Cf-Access-Jwt-Assertion` header) with
// WebCrypto: RS256 against the team's signing keys, then the issuer, audience, `exp` and `nbf`.
// See https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

/** The header Access adds to every request it lets through. Nothing else identifies the user. */
export const ACCESS_HEADER = 'Cf-Access-Jwt-Assertion';

/** Who Access let in: a person's email, or a service token's client ID. */
export interface AccessIdentity {
  email?: string;
  subject: string;
}

export type AccessFailure =
  | 'missing'
  | 'malformed'
  | 'algorithm'
  | 'unknown-key'
  | 'signature'
  | 'issuer'
  | 'audience'
  | 'expired'
  | 'not-yet-valid'
  | 'keys-unavailable';

export type AccessResult = { ok: true; identity: AccessIdentity } | { ok: false; reason: AccessFailure };

export interface AccessVerifierOptions {
  /** `https://<team>.cloudflareaccess.com`, the token's issuer. */
  teamDomain: string;
  /** The Access application's Application Audience (AUD) tag. */
  aud: string;
  fetch: typeof globalThis.fetch;
  /** Milliseconds since the epoch. */
  now?: () => number;
  /** How long fetched signing keys are trusted before they are fetched again. */
  keysTtlMs?: number;
  /** The least time between two fetches, so tokens with made-up key ids can't make the Worker refetch on every request. */
  refetchAfterMs?: number;
  /** After a failed fetch, how long requests are refused without calling the certs endpoint again. */
  retryAfterFailureMs?: number;
}

export interface AccessVerifier {
  verify(token: string | null): Promise<AccessResult>;
}

interface Keys {
  byId: Map<string, CryptoKey>;
  fetchedAt: number;
}

const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;

function base64UrlBytes(part: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(part)) throw new Error('not base64url');
  const binary = atob(
    part
      .replaceAll('-', '+')
      .replaceAll('_', '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '='),
  );
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlJson(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(new TextDecoder().decode(base64UrlBytes(part)));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not a JSON object');
  return value as Record<string, unknown>;
}

async function importKeys(body: unknown): Promise<Map<string, CryptoKey>> {
  const keys = (body as { keys?: unknown })?.keys;
  const byId = new Map<string, CryptoKey>();
  if (!Array.isArray(keys)) return byId;
  for (const jwk of keys as Record<string, unknown>[]) {
    if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') {
      continue;
    }
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256' },
        ALGORITHM,
        false,
        ['verify'],
      );
      byId.set(jwk.kid, key);
    } catch {
      // One key the runtime can't import must not lock out tokens signed by the others.
    }
  }
  return byId;
}

/**
 * A verifier for one Access application. It caches the team's signing keys for `keysTtlMs`, and
 * fetches them once more when a token names a key it doesn't hold, as after a key rotation. Any
 * failure, including keys it can't fetch, is a refusal.
 */
export function createAccessVerifier({
  teamDomain,
  aud,
  fetch,
  now = Date.now,
  keysTtlMs = 60 * 60 * 1000,
  refetchAfterMs = 30 * 1000,
  retryAfterFailureMs = 5 * 1000,
}: AccessVerifierOptions): AccessVerifier {
  const certsUrl = `${teamDomain}/cdn-cgi/access/certs`;
  let keys: Keys | undefined;
  let pending: Promise<Keys> | undefined;
  let failedAt: number | undefined;

  const fetchKeys = () => {
    // While the certs endpoint is failing, refuse at once instead of calling it on every request.
    if (failedAt !== undefined && now() - failedAt < retryAfterFailureMs) {
      return Promise.reject(new Error('certs failed moments ago'));
    }
    pending ??= (async () => {
      try {
        const response = await fetch(certsUrl, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`certs answered ${response.status}`);
        keys = { byId: await importKeys(await response.json()), fetchedAt: now() };
        failedAt = undefined;
        return keys;
      } catch (error) {
        failedAt = now();
        throw error;
      } finally {
        pending = undefined;
      }
    })();
    return pending;
  };

  async function keyFor(kid: string): Promise<CryptoKey | undefined> {
    let current = keys && now() - keys.fetchedAt < keysTtlMs ? keys : await fetchKeys();
    if (!current.byId.has(kid) && now() - current.fetchedAt >= refetchAfterMs) current = await fetchKeys();
    return current.byId.get(kid);
  }

  return {
    async verify(token) {
      if (token === null || token === '') return { ok: false, reason: 'missing' };
      const parts = token.split('.');
      if (parts.length !== 3) return { ok: false, reason: 'malformed' };
      const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];

      let header: Record<string, unknown>;
      let payload: Record<string, unknown>;
      let signature: Uint8Array<ArrayBuffer>;
      try {
        header = base64UrlJson(headerPart);
        payload = base64UrlJson(payloadPart);
        signature = base64UrlBytes(signaturePart);
      } catch {
        return { ok: false, reason: 'malformed' };
      }
      // Only RS256, whatever the token says: this refuses `none` and HMAC tokens signed with the public key.
      if (header.alg !== 'RS256') return { ok: false, reason: 'algorithm' };
      if (typeof header.kid !== 'string') return { ok: false, reason: 'malformed' };

      let key: CryptoKey | undefined;
      try {
        key = await keyFor(header.kid);
      } catch {
        return { ok: false, reason: 'keys-unavailable' };
      }
      if (key === undefined) return { ok: false, reason: 'unknown-key' };
      const signed = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
      if (!(await crypto.subtle.verify(ALGORITHM, key, signature, signed))) return { ok: false, reason: 'signature' };

      if (payload.iss !== teamDomain) return { ok: false, reason: 'issuer' };
      const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      if (!audiences.includes(aud)) return { ok: false, reason: 'audience' };
      const seconds = now() / 1000;
      if (typeof payload.exp !== 'number' || payload.exp <= seconds) return { ok: false, reason: 'expired' };
      if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || payload.nbf > seconds)) {
        return { ok: false, reason: 'not-yet-valid' };
      }

      const subject = typeof payload.sub === 'string' && payload.sub !== '' ? payload.sub : payload.common_name;
      return {
        ok: true,
        identity: {
          ...(typeof payload.email === 'string' && { email: payload.email }),
          subject: typeof subject === 'string' ? subject : '',
        },
      };
    },
  };
}
