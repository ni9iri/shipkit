import type { Inquiry } from './fields.ts';

export const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

export interface EmailSettings {
  apiKey: string;
  to: string;
  from: string;
}

/** The plain-text email the site owner gets for one inquiry. */
export function inquiryEmail(inquiry: Inquiry, { to, from }: Omit<EmailSettings, 'apiKey'>) {
  return {
    from,
    to: [to],
    reply_to: inquiry.email,
    subject: `Inquiry from ${inquiry.name} (${inquiry.topic})`,
    text: [
      'A visitor sent the inquiry form.',
      '',
      `Name: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
      `Phone: ${inquiry.phone ?? 'not given'}`,
      `Topic: ${inquiry.topic}`,
      `Language: ${inquiry.locale}`,
      `Received: ${inquiry.receivedAt}`,
      `Reference: ${inquiry.id}`,
      '',
      inquiry.message,
      '',
    ].join('\n'),
  };
}

/** Sends the inquiry through Resend's HTTP API. Throws when Resend does not accept it. */
export async function sendInquiryEmail(
  inquiry: Inquiry,
  { apiKey, ...addresses }: EmailSettings,
  fetch: typeof globalThis.fetch,
): Promise<void> {
  const response = await fetch(RESEND_EMAILS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      // Resend refuses some requests that carry no User-Agent.
      'User-Agent': 'astro-site-inquiry/1.0',
      // A retry of the same inquiry never sends a second email.
      'Idempotency-Key': `inquiry/${inquiry.id}`,
    },
    body: JSON.stringify(inquiryEmail(inquiry, addresses)),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
