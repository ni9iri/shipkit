/**
 * The copy of every page, one per locale in `src/i18n/dictionaries/<code>.ts`.
 * Every dictionary has the same keys: `npm run check:i18n` fails otherwise.
 */
export interface Dictionary {
  readonly home: {
    readonly description: string;
    readonly intro: string;
    readonly cta: string;
    readonly imageAlt: string;
  };
  readonly contact: {
    readonly title: string;
    readonly description: string;
    readonly intro: string;
    /** The message a WhatsApp link opens with, already typed for the visitor. */
    readonly whatsappMessage: string;
    readonly phone: string;
    readonly email: string;
    readonly booking: string;
  };
  readonly notFound: {
    readonly title: string;
    readonly body: string;
    readonly homeLink: string;
  };
  readonly nav: {
    /** The accessible name of the header's `<nav>`. */
    readonly label: string;
    /** The mobile menu button's label. */
    readonly menu: string;
    readonly home: string;
    readonly contact: string;
  };
  readonly footer: {
    /** The accessible name of the footer's contact list. */
    readonly contact: string;
  };
  readonly languageSwitch: {
    /** The accessible name of the language switch's `<nav>`. */
    readonly label: string;
  };
  /** Read by screen readers after the text of a link that opens in a new tab. */
  readonly newTab: string;
}
