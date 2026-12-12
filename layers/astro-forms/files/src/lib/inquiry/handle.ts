import { type Field, HONEYPOT, type Inquiry, type InquiryValues, parseInquiry } from './fields.ts';
import { type EmailSettings, sendInquiryEmail } from './resend.ts';
import { TOKEN_FIELD, verifyTurnstile } from './turnstile.ts';

/** The Worker's secrets and variables the form reads. See `.env.example` and `docs/deploy.md`. */
export interface InquiryEnv {
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  INQUIRY_TO_EMAIL?: string;
  INQUIRY_FROM_EMAIL?: string;
}

export type InquiryResult =
  | { status: 'sent' }
  | { status: 'invalid'; invalid: Field[]; values: InquiryValues }
  | { status: 'failed'; reason: 'spam-check' | 'unavailable'; values: InquiryValues };

export interface InquiryContext {
  env: InquiryEnv;
  fetch: typeof globalThis.fetch;
  /** The visitor's IP (`CF-Connecting-IP`), passed to Siteverify. */
  remoteIp?: string | null;
  /** The From address when `INQUIRY_FROM_EMAIL` is unset. */
  defaultFrom: string;
  locale: string;
  /**
   * Keeps a verified inquiry before it is emailed, so an email failure loses nothing. The small
   * admin (`--admin small`) plugs its D1 insert in here; without it the form is email-only.
   */
  store?: (inquiry: Inquiry) => Promise<void>;
  now?: () => Date;
}

const REQUIRED = ['TURNSTILE_SECRET_KEY', 'RESEND_API_KEY', 'INQUIRY_TO_EMAIL'] as const;

// Logs name what failed and never carry a secret, a token or what the visitor typed.
const log = (message: string) => console.error(`inquiry: ${message}`);

/**
 * Handles one submission: honeypot, field validation, Turnstile Siteverify, then delivery.
 * Validation runs first, so a visitor fixing a typo never spends a Siteverify call.
 */
export async function handleInquiry(form: FormData, context: InquiryContext): Promise<InquiryResult> {
  const trap = form.get(HONEYPOT);
  if (typeof trap === 'string' && trap !== '') return { status: 'sent' };

  const parsed = parseInquiry(form);
  if (!parsed.ok) return { status: 'invalid', invalid: parsed.invalid, values: parsed.values };
  const values: InquiryValues = { phone: '', ...parsed.inquiry, consent: true };

  const { env } = context;
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) {
    log(`not set up, missing ${missing.join(', ')}`);
    return { status: 'failed', reason: 'unavailable', values };
  }
  const email: EmailSettings = {
    apiKey: env.RESEND_API_KEY as string,
    to: env.INQUIRY_TO_EMAIL as string,
    from: env.INQUIRY_FROM_EMAIL || context.defaultFrom,
  };

  const token = form.get(TOKEN_FIELD);
  if (typeof token !== 'string' || token === '') return { status: 'failed', reason: 'spam-check', values };
  const verdict = await verifyTurnstile({
    secret: env.TURNSTILE_SECRET_KEY as string,
    token,
    remoteIp: context.remoteIp,
    fetch: context.fetch,
  });
  if (!verdict.ok) {
    if (verdict.reason === 'error') {
      log(`Siteverify failed: ${verdict.codes.join(', ')}`);
      return { status: 'failed', reason: 'unavailable', values };
    }
    return { status: 'failed', reason: 'spam-check', values };
  }

  const inquiry: Inquiry = {
    id: crypto.randomUUID(),
    receivedAt: (context.now?.() ?? new Date()).toISOString(),
    locale: context.locale,
    ...parsed.inquiry,
  };
  try {
    await context.store?.(inquiry);
    await sendInquiryEmail(inquiry, email, context.fetch);
  } catch (error) {
    log(`delivery failed for ${inquiry.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
    return { status: 'failed', reason: 'unavailable', values };
  }
  return { status: 'sent' };
}
