export const CHANNEL_KINDS = ['whatsapp', 'telegram', 'zalo', 'phone', 'email', 'booking'] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

/** A phone number in E.164 form, such as `+15555550100`. */
type E164 = `+${string}`;

/** How a visitor reaches the business. Each channel is listed at most once. */
export interface ContactChannels {
  readonly whatsapp?: { readonly phone: E164 };
  readonly telegram?: { readonly username: string };
  readonly zalo?: { readonly phone: E164 };
  readonly phone?: { readonly phone: E164; readonly display: string };
  readonly email?: { readonly address: string };
  readonly booking?: { readonly url: string };
}

export interface Contact {
  readonly channels: ContactChannels;
  /** Every configured channel, once each, in the order most visitors want them. */
  readonly order: readonly ChannelKind[];
  /** The same channels in another order for a locale, keyed by locale code. Locales not listed use `order`. */
  readonly orderByLocale?: Readonly<Record<string, readonly ChannelKind[]>>;
}

/** The copy a locale's contact links need, from its dictionary. */
export interface ContactCopy {
  readonly whatsappMessage: string;
  readonly phone: string;
  readonly email: string;
  readonly booking: string;
}

export interface ContactLink {
  readonly kind: ChannelKind;
  readonly label: string;
  /** The number, address or handle the link reaches, when it is worth showing. */
  readonly detail?: string;
  readonly href: string;
  readonly newTab: boolean;
}

const E164_NUMBER = /^\+[1-9]\d{6,14}$/;
const TELEGRAM_USERNAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const digits = (phone: E164) => phone.slice(1);

export function whatsappHref(phone: E164, message: string): string {
  return `https://wa.me/${digits(phone)}?text=${encodeURIComponent(message)}`;
}

function link(kind: ChannelKind, channels: ContactChannels, copy: ContactCopy): ContactLink {
  switch (kind) {
    case 'whatsapp': {
      const { phone } = required(channels, kind);
      return { kind, label: 'WhatsApp', href: whatsappHref(phone, copy.whatsappMessage), newTab: true };
    }
    case 'telegram': {
      const { username } = required(channels, kind);
      return { kind, label: 'Telegram', detail: `@${username}`, href: `https://t.me/${username}`, newTab: true };
    }
    case 'zalo': {
      const { phone } = required(channels, kind);
      return { kind, label: 'Zalo', href: `https://zalo.me/${digits(phone)}`, newTab: true };
    }
    case 'phone': {
      const { phone, display } = required(channels, kind);
      return { kind, label: copy.phone, detail: display, href: `tel:${phone}`, newTab: false };
    }
    case 'email': {
      const { address } = required(channels, kind);
      return { kind, label: copy.email, detail: address, href: `mailto:${address}`, newTab: false };
    }
    case 'booking': {
      const { url } = required(channels, kind);
      return { kind, label: copy.booking, href: url, newTab: true };
    }
  }
}

function required<K extends ChannelKind>(channels: ContactChannels, kind: K): NonNullable<ContactChannels[K]> {
  const channel = channels[kind];
  if (channel === undefined) throw new Error(`site.config: contact.channels.${kind} is not configured`);
  return channel;
}

/** A locale's contact links, in that locale's channel order. */
export function contactLinks(contact: Contact, localeCode: string, copy: ContactCopy): ContactLink[] {
  const order = contact.orderByLocale?.[localeCode] ?? contact.order;
  return order.map((kind) => link(kind, contact.channels, copy));
}

function checkOrder(name: string, order: readonly ChannelKind[], configured: readonly ChannelKind[]): void {
  const sorted = (kinds: readonly ChannelKind[]) => [...kinds].sort().join(', ');
  if (sorted(order) !== sorted(configured)) {
    throw new Error(
      `site.config: ${name} lists [${order.join(', ')}] but must list each configured channel once: ${sorted(configured)}`,
    );
  }
}

/** Throws on a malformed contact config, naming the field. */
export function checkContact(contact: Contact, localeCodes: readonly string[]): void {
  const { channels } = contact;
  const configured = CHANNEL_KINDS.filter((kind) => channels[kind] !== undefined);
  for (const kind of ['whatsapp', 'zalo', 'phone'] as const) {
    const phone = channels[kind]?.phone;
    if (phone !== undefined && !E164_NUMBER.test(phone)) {
      throw new Error(
        `site.config: contact.channels.${kind}.phone "${phone}" must be in E.164 form, such as +15555550100`,
      );
    }
  }
  if (channels.phone !== undefined && channels.phone.display.trim() === '') {
    throw new Error('site.config: contact.channels.phone.display is empty');
  }
  if (channels.telegram !== undefined && !TELEGRAM_USERNAME.test(channels.telegram.username)) {
    throw new Error(
      `site.config: contact.channels.telegram.username "${channels.telegram.username}" is not a username`,
    );
  }
  if (channels.email !== undefined && !EMAIL.test(channels.email.address)) {
    throw new Error(`site.config: contact.channels.email.address "${channels.email.address}" is not an email address`);
  }
  if (channels.booking !== undefined && !channels.booking.url.startsWith('https://')) {
    throw new Error(`site.config: contact.channels.booking.url "${channels.booking.url}" must be an https URL`);
  }
  checkOrder('contact.order', contact.order, configured);
  for (const [code, order] of Object.entries(contact.orderByLocale ?? {})) {
    if (!localeCodes.includes(code)) {
      throw new Error(`site.config: contact.orderByLocale.${code} is not a locale in languages.locales`);
    }
    checkOrder(`contact.orderByLocale.${code}`, order, configured);
  }
}
