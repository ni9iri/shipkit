/** The props every form control takes for its label, hint and error. */
export interface FieldProps {
  /** The form field name, posted with the value. */
  name: string;
  /** The visible label, tied to the control with `<label for>`. */
  label: string;
  /** The control's id. Defaults to `name`; pass one when a name repeats on a page. */
  id?: string;
  /** Help text shown under the label. */
  hint?: string;
  /** An error from the server or a Worker. Sets `aria-invalid` and is announced with the control. */
  error?: string;
  required?: boolean;
  /** Classes for the field's wrapper, such as a grid column span. */
  class?: string;
}

/** The ids and ARIA attributes that tie a control to its hint and error. */
export function fieldIds({ name, id = name, hint, error }: Pick<FieldProps, 'name' | 'id' | 'hint' | 'error'>) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');
  return {
    id,
    hintId,
    errorId,
    aria: {
      'aria-describedby': describedBy || undefined,
      'aria-invalid': error ? ('true' as const) : undefined,
    },
  };
}

/**
 * The box shared by text inputs, textareas and selects. The border uses `muted-foreground` so the
 * field's edge has 3:1 contrast; an error thickens it with a ring, so it never relies on colour.
 */
export const CONTROL_CLASSES =
  'w-full rounded-md border border-muted-foreground bg-background px-3 py-2 font-body text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-muted aria-invalid:border-foreground aria-invalid:ring-1 aria-invalid:ring-foreground user-invalid:border-foreground user-invalid:ring-1 user-invalid:ring-foreground';
