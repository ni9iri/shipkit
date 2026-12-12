/** The topics the form offers. Their labels are `inquiry.topics` in each dictionary. */
export const TOPICS = ['website', 'redesign', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

/** The form's fields, in the order the form shows them and the error summary lists them. */
export const FIELDS = ['name', 'email', 'phone', 'topic', 'message', 'consent'] as const;
export type Field = (typeof FIELDS)[number];

/** The longest values the server accepts. The form sets the same `maxlength`s. */
export const LIMITS = { name: 100, email: 254, phone: 40, messageMin: 10, messageMax: 5000 } as const;

/** A hidden field people never see. A bot that fills it gets a success page and no email is sent. */
export const HONEYPOT = 'website';

/** What a visitor typed, sent back into the form when the server re-renders it. */
export interface InquiryValues {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  consent: boolean;
}

/** A valid submission. `id` and `receivedAt` let a later store (such as D1) keep it as a row. */
export interface Inquiry {
  id: string;
  receivedAt: string;
  locale: string;
  name: string;
  email: string;
  phone?: string;
  topic: Topic;
  message: string;
}

export type Parsed =
  | { ok: true; inquiry: Omit<Inquiry, 'id' | 'receivedAt' | 'locale'> }
  | { ok: false; invalid: Field[]; values: InquiryValues };

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const PHONE = /^[0-9+()\-.\s]{6,}$/;
// Control characters, which a single-line field never needs and an email subject must not carry.
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point.
const CONTROL = /[\u0000-\u001f\u007f]/;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};

const isTopic = (value: string): value is Topic => (TOPICS as readonly string[]).includes(value);

/** Validates a submission on the server. Browsers check the same rules first, but nothing trusts them. */
export function parseInquiry(form: FormData): Parsed {
  const values: InquiryValues = {
    name: text(form, 'name'),
    email: text(form, 'email'),
    phone: text(form, 'phone'),
    topic: text(form, 'topic'),
    message: text(form, 'message'),
    consent: text(form, 'consent') === 'yes',
  };
  const { name, email, phone, topic, message, consent } = values;
  const valid: Record<Field, boolean> = {
    name: name.length > 0 && name.length <= LIMITS.name && !CONTROL.test(name),
    email: email.length <= LIMITS.email && EMAIL.test(email),
    phone: phone === '' || (phone.length <= LIMITS.phone && PHONE.test(phone)),
    topic: isTopic(topic),
    message: message.length >= LIMITS.messageMin && message.length <= LIMITS.messageMax,
    consent,
  };
  const invalid = FIELDS.filter((field) => !valid[field]);
  if (!isTopic(topic) || invalid.length > 0) return { ok: false, invalid, values };
  return { ok: true, inquiry: { name, email, ...(phone && { phone }), topic, message } };
}
