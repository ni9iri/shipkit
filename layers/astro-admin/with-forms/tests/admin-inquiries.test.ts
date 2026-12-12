import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { inquiryStore, listInquiries } from '../src/lib/admin/inquiries.ts';
import { handleInquiry, type InquiryContext } from '../src/lib/inquiry/handle.ts';
import { RESEND_EMAILS_URL } from '../src/lib/inquiry/resend.ts';
import { SITEVERIFY_URL } from '../src/lib/inquiry/turnstile.ts';
import { type LocalD1, localD1 } from './support/local-d1.ts';

// The inquiry form's store on a real local D1 database, with migrations/ applied. Siteverify and
// Resend are stubbed: no request leaves the test.

let d1: LocalD1;
beforeAll(async () => {
  d1 = await localD1();
}, 60_000);
afterAll(() => d1?.dispose());
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM inquiries').run();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const VALID = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '',
  topic: 'redesign',
  message: 'We would like a new site before spring.',
  consent: 'yes',
  'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX',
};

function form(fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...VALID, ...fields })) data.set(name, value);
  return data;
}

function context(env: { DB?: unknown }, { resendStatus = 200, at = '2026-12-01T09:30:00Z' } = {}) {
  const sent: string[] = [];
  const fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    sent.push(url);
    if (url === SITEVERIFY_URL) return Response.json({ success: true });
    if (url === RESEND_EMAILS_URL) return Response.json({ id: 'email-1' }, { status: resendStatus });
    throw new Error(`unexpected request to ${url}`);
  }) as typeof globalThis.fetch;
  const value: InquiryContext = {
    env: { TURNSTILE_SECRET_KEY: 'secret', RESEND_API_KEY: 're_test', INQUIRY_TO_EMAIL: 'inbox@example.com' },
    fetch,
    defaultFrom: 'Example Studio <inquiry@example.com>',
    locale: 'en',
    store: inquiryStore(env),
    now: () => new Date(at),
  };
  return { value, sent };
}

describe('inquiries in the admin', () => {
  it('stores a verified inquiry before emailing it, and lists it', async () => {
    const { value, sent } = context({ DB: d1.db });
    expect(await handleInquiry(form({ phone: '+84 90 123 4567' }), value)).toEqual({ status: 'sent' });
    expect(sent).toEqual([SITEVERIFY_URL, RESEND_EMAILS_URL]);
    const [stored] = await listInquiries(d1.db);
    expect(stored).toMatchObject({
      receivedAt: '2026-12-01T09:30:00.000Z',
      locale: 'en',
      name: VALID.name,
      email: VALID.email,
      phone: '+84 90 123 4567',
      topic: 'redesign',
      message: VALID.message,
    });
    expect(stored?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps the inquiry when the email fails', async () => {
    const { value } = context({ DB: d1.db }, { resendStatus: 500 });
    expect(await handleInquiry(form(), value)).toMatchObject({ status: 'failed', reason: 'unavailable' });
    expect(await listInquiries(d1.db)).toHaveLength(1);
  });

  it('stores nothing for a bot, an invalid form or a failed spam check', async () => {
    const { value } = context({ DB: d1.db });
    await handleInquiry(form({ website: 'https://spam.example.com' }), value);
    await handleInquiry(form({ email: 'nope' }), value);
    await handleInquiry(form({ 'cf-turnstile-response': '' }), value);
    expect(await listInquiries(d1.db)).toEqual([]);
  });

  it('sends no email when the database is missing, so nothing is lost silently', async () => {
    const { value, sent } = context({});
    expect(await handleInquiry(form(), value)).toMatchObject({ status: 'failed', reason: 'unavailable' });
    expect(sent).toEqual([SITEVERIFY_URL]);
  });

  it('lists the newest first, up to the limit, and stores text that looks like SQL as text', async () => {
    for (const [index, at] of ['2026-12-01T09:00:00Z', '2026-12-03T09:00:00Z', '2026-12-02T09:00:00Z'].entries()) {
      await handleInquiry(
        form({ name: `Visitor ${index}'); DROP TABLE inquiries; --` }),
        context({ DB: d1.db }, { at }).value,
      );
    }
    const listed = await listInquiries(d1.db, 2);
    expect(listed.map((inquiry) => inquiry.receivedAt)).toEqual([
      '2026-12-03T09:00:00.000Z',
      '2026-12-02T09:00:00.000Z',
    ]);
    expect(listed[0]?.name).toBe("Visitor 1'); DROP TABLE inquiries; --");
    expect(listed[0]).not.toHaveProperty('phone');
  });
});
