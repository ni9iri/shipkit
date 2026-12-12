export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** The form field the Turnstile widget writes its token into. */
export const TOKEN_FIELD = 'cf-turnstile-response';

/** Siteverify caps tokens at 2048 characters. */
const MAX_TOKEN_LENGTH = 2048;

/** Codes that mean the Worker is set up wrong or Siteverify failed, not that the visitor is a bot. */
const SETUP_ERRORS = new Set(['missing-input-secret', 'invalid-input-secret', 'internal-error']);

export type Verdict = { ok: true } | { ok: false; reason: 'rejected' | 'error'; codes: string[] };

/** Asks Turnstile's Siteverify whether a widget token is valid. Tokens are single-use. */
export async function verifyTurnstile({
  secret,
  token,
  remoteIp,
  fetch,
}: {
  secret: string;
  token: string;
  remoteIp?: string | null;
  fetch: typeof globalThis.fetch;
}): Promise<Verdict> {
  if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'rejected', codes: ['token-too-long'] };
  let body: { success?: unknown; 'error-codes'?: unknown };
  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret,
        response: token,
        ...(remoteIp && { remoteip: remoteIp }),
        idempotency_key: crypto.randomUUID(),
      }),
    });
    if (!response.ok) return { ok: false, reason: 'error', codes: [`http-${response.status}`] };
    body = await response.json();
  } catch {
    return { ok: false, reason: 'error', codes: ['unreachable'] };
  }
  if (body.success === true) return { ok: true };
  const codes = Array.isArray(body['error-codes']) ? body['error-codes'].map(String) : [];
  return { ok: false, reason: codes.some((code) => SETUP_ERRORS.has(code)) ? 'error' : 'rejected', codes };
}
