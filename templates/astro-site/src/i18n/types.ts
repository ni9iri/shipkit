/**
 * The copy of every page, one per locale in `src/i18n/dictionaries/<code>.ts`.
 * Every dictionary has the same keys: `npm run check:i18n` fails otherwise.
 */
export interface Dictionary {
  readonly home: {
    readonly description: string;
    readonly intro: string;
  };
  readonly notFound: {
    readonly title: string;
    readonly body: string;
    readonly homeLink: string;
  };
  readonly languageSwitch: {
    /** The accessible name of the language switch's `<nav>`. */
    readonly label: string;
  };
}
