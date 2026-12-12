import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseInquiry } from '../src/lib/inquiry/fields.ts';
import { handleInquiry, type InquiryContext } from '../src/lib/inquiry/handle.ts';
import { RESEND_EMAILS_URL } from '../src/lib/inquiry/resend.ts';
import { SITEVERIFY_URL } from '../src/lib/inquiry/turnstile.ts';

// The submission path with Siteverify and Resend stubbed: no request leaves the test.

const SECRET = '1x0000000000000000000000000000000AA';
const RESEND_KEY = 're_test_key_never_logged';
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

const VALID = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '+84 90 123 4567',
  topic: 'redesign',
  message: 'We would like a new site before spring.',
  consent: 'yes',
  'cf-turnstile-response': TOKEN,
};

function form(fields: Record<string, string> = {}, without: string[] = []): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...VALID, ...fields })) {
    if (!without.includes(name)) data.set(name, value);
  }
  return data;
}

type Call = { url: string; init: RequestInit; body: Record<string, unknown> };

/** A fetch that answers Siteverify and Resend as given and records every request. */
function stubFetch({
  siteverify = { success: true } as Record<string, unknown>,
  resendStatus = 200,
}: {
  siteverify?: Record<string, unknown>;
  resendStatus?: number;
} = {}) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    if (url === SITEVERIFY_URL) return Response.json(siteverify);
    if (url === RESEND_EMAILS_URL) return Response.json({ id: 'email-1' }, { status: resendStatus });
    throw new Error(`unexpected request to ${url}`);
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

function context(overrides: Partial<InquiryContext> = {}): InquiryContext {
  return {
    env: { TURNSTILE_SECRET_KEY: SECRET, RESEND_API_KEY: RESEND_KEY, INQUIRY_TO_EMAIL: 'inbox@example.com' },
    fetch: stubFetch().fetch,
    remoteIp: '203.0.113.7',
    defaultFrom: 'Example Studio <inquiry@example.com>',
    locale: 'en',
    now: () => new Date('2026-12-01T09:30:00Z'),
    ...overrides,
  };
}

let logged: string[];
beforeEach(() => {
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '));
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  // No log line may carry a secret, the token or what the visitor typed.
  for (const line of logged) {
    for (const value of [SECRET, RESEND_KEY, TOKEN, VALID.email, VALID.message]) expect(line).not.toContain(value);
  }
});

describe('parseInquiry', () => {
  it('accepts a valid submission, trimmed, without the optional phone when it is empty', () => {
    const parsed = parseInquiry(form({ name: '  Ada  ', phone: '' }));
    expect(parsed).toEqual({
      ok: true,
      inquiry: { name: 'Ada', email: VALID.email, topic: 'redesign', message: VALID.message },
    });
  });

  it.each([
    ['name', { name: '' }],
    ['name', { name: 'a'.repeat(101) }],
    ['name', { name: 'Ada\nBcc: someone@example.com' }],
    ['email', { email: 'ada@example' }],
    ['email', { email: 'ada example.com' }],
    ['phone', { phone: 'call me' }],
    ['topic', { topic: 'jobs' }],
    ['message', { message: 'Hi' }],
    ['message', { message: 'a'.repeat(5001) }],
    ['consent', { consent: 'no' }],
  ])('rejects a bad %s: %j', (field, fields) => {
    const parsed = parseInquiry(form(fields));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.invalid).toEqual([field]);
  });

  it('lists every bad field in form order and keeps what was typed', () => {
    const parsed = parseInquiry(form({ email: 'nope', message: 'Hi' }, ['consent', 'topic']));
    expect(parsed).toEqual({
      ok: false,
      invalid: ['email', 'topic', 'message', 'consent'],
      values: { name: VALID.name, email: 'nope', phone: VALID.phone, topic: '', message: 'Hi', consent: false },
    });
  });
});

describe('handleInquiry', () => {
  it('verifies the token with Siteverify, then sends one email through Resend', async () => {
    const { fetch, calls } = stubFetch();
    const result = await handleInquiry(form(), context({ fetch }));
    expect(result).toEqual({ status: 'sent' });
    expect(calls.map((call) => call.url)).toEqual([SITEVERIFY_URL, RESEND_EMAILS_URL]);

    const [siteverify, resend] = calls;
    expect(siteverify.body).toMatchObject({ secret: SECRET, response: TOKEN, remoteip: '203.0.113.7' });
    expect(siteverify.body.idempotency_key).toMatch(/^[0-9a-f-]{36}$/);

    const headers = new Headers(resend.init.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${RESEND_KEY}`);
    expect(headers.get('Idempotency-Key')).toMatch(/^inquiry\/[0-9a-f-]{36}$/);
    expect(resend.body).toMatchObject({
      from: 'Example Studio <inquiry@example.com>',
      to: ['inbox@example.com'],
      reply_to: VALID.email,
      subject: 'Inquiry from Ada Lovelace (redesign)',
    });
    expect(resend.body.text).toContain(VALID.message);
    expect(resend.body.text).toContain('Received: 2026-12-01T09:30:00.000Z');
  });

  it('sends from INQUIRY_FROM_EMAIL when it is set', async () => {
    const { fetch, calls } = stubFetch();
    const env = { ...context().env, INQUIRY_FROM_EMAIL: 'Studio <hello@example.com>' };
    await handleInquiry(form(), context({ fetch, env }));
    expect(calls[1].body.from).toBe('Studio <hello@example.com>');
  });

  it('fails the spam check when Siteverify rejects the token, and sends nothing', async () => {
    const { fetch, calls } = stubFetch({ siteverify: { success: false, 'error-codes': ['invalid-input-response'] } });
    const result = await handleInquiry(form(), context({ fetch }));
    expect(result).toMatchObject({ status: 'failed', reason: 'spam-check', values: { email: VALID.email } });
    expect(calls.map((call) => call.url)).toEqual([SITEVERIFY_URL]);
  });

  it('fails the spam check when the token is missing, without calling Siteverify', async () => {
    const { fetch, calls } = stubFetch();
    const result = await handleInquiry(form({}, ['cf-turnstile-response']), context({ fetch }));
    expect(result).toMatchObject({ status: 'failed', reason: 'spam-check', values: { name: VALID.name } });
    expect(calls).toEqual([]);
  });

  it('answers unavailable, not spam, when Siteverify says the secret is wrong', async () => {
    const { fetch } = stubFetch({ siteverify: { success: false, 'error-codes': ['invalid-input-secret'] } });
    const result = await handleInquiry(form(), context({ fetch }));
    expect(result).toMatchObject({ status: 'failed', reason: 'unavailable' });
    expect(logged).toEqual(['inquiry: Siteverify failed: invalid-input-secret']);
  });

  it('answers unavailable when Siteverify cannot be reached', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('network down');
    }) as unknown as typeof globalThis.fetch;
    const result = await handleInquiry(form(), context({ fetch }));
    expect(result).toMatchObject({ status: 'failed', reason: 'unavailable' });
  });

  it('returns field errors and the typed values for a bad payload, without calling Siteverify', async () => {
    const { fetch, calls } = stubFetch();
    const result = await handleInquiry(form({ email: 'ada@' }), context({ fetch }));
    expect(result).toMatchObject({ status: 'invalid', invalid: ['email'], values: { email: 'ada@' } });
    expect(calls).toEqual([]);
  });

  it('answers unavailable and logs the missing names when the Worker is not set up', async () => {
    const { fetch, calls } = stubFetch();
    const result = await handleInquiry(form(), context({ fetch, env: { TURNSTILE_SECRET_KEY: SECRET } }));
    expect(result).toMatchObject({ status: 'failed', reason: 'unavailable' });
    expect(calls).toEqual([]);
    expect(logged).toEqual(['inquiry: not set up, missing RESEND_API_KEY, INQUIRY_TO_EMAIL']);
  });

  it('answers unavailable when Resend refuses the email, and logs only its status', async () => {
    const { fetch } = stubFetch({ resendStatus: 422 });
    const result = await handleInquiry(form(), context({ fetch }));
    expect(result).toMatchObject({ status: 'failed', reason: 'unavailable', values: { message: VALID.message } });
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatch(/^inquiry: delivery failed for [0-9a-f-]{36}: Resend answered 422$/);
  });

  it('pretends to succeed for a filled honeypot, and sends nothing', async () => {
    const { fetch, calls } = stubFetch();
    expect(await handleInquiry(form({ website: 'https://spam.example.com' }), context({ fetch }))).toEqual({
      status: 'sent',
    });
    expect(calls).toEqual([]);
  });

  it('stores a verified inquiry before emailing it, when a store is given', async () => {
    const { fetch, calls } = stubFetch();
    const stored: unknown[] = [];
    const store = async (inquiry: unknown) => {
      expect(calls).toHaveLength(1);
      stored.push(inquiry);
    };
    await handleInquiry(form(), context({ fetch, store }));
    expect(stored).toEqual([
      expect.objectContaining({ name: VALID.name, locale: 'en', receivedAt: '2026-12-01T09:30:00.000Z' }),
    ]);
    expect(calls).toHaveLength(2);
  });
});
