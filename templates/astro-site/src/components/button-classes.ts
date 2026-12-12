export type ButtonVariant = 'primary' | 'secondary';

/** The classes `Button` (a link) and `SubmitButton` share, so both look the same. */
export function buttonClasses(variant: ButtonVariant): string[] {
  return [
    'inline-flex items-center justify-center gap-2 rounded-md border px-5 py-3 font-body font-semibold no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
    variant === 'primary'
      ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/85'
      : 'border-border bg-background text-foreground hover:bg-muted',
  ];
}
