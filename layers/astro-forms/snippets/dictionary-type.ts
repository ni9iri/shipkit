  /** The inquiry form on the contact page (the astro-forms add-on). */
  readonly inquiry: {
    readonly title: string;
    readonly intro: string;
    readonly name: string;
    readonly email: string;
    readonly emailHint: string;
    readonly phone: string;
    readonly topic: string;
    readonly topicPlaceholder: string;
    /** One label per topic in `TOPICS` (`src/lib/inquiry/fields.ts`). */
    readonly topics: { readonly website: string; readonly redesign: string; readonly other: string };
    readonly message: string;
    readonly messageHint: string;
    readonly consent: string;
    readonly consentHint: string;
    /** The label of the hidden spam-trap field. Only bots see it. */
    readonly honeypot: string;
    readonly submit: string;
    /** Shown without JavaScript, which the spam check needs. */
    readonly noscript: string;
    /** The error summary's title, and one message per field. */
    readonly errors: {
      readonly title: string;
      readonly name: string;
      readonly email: string;
      readonly phone: string;
      readonly topic: string;
      readonly message: string;
      readonly consent: string;
    };
    readonly failed: { readonly title: string; readonly spamCheck: string; readonly unavailable: string };
    readonly sent: { readonly title: string; readonly body: string };
  };
