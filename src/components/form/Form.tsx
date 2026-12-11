"use client";

import { Button } from "@astryxdesign/core/Button";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type SubmitEvent,
} from "react";

// Astryx 0.7.22 field workarounds live in this folder; see "Astryx" in AGENTS.md.
// Drop one when an Astryx release fixes the bug behind it.

const subscribe = () => () => {};

/** False on the server and during hydration, true after. */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

type FieldErrors = { set: (name: string, message: string | null) => void };

const FormContext = createContext<FieldErrors | null>(null);

/** Report a field's validation message to the enclosing Form, which blocks submit while any is set. */
export function useFieldError(name: string, message: string | null) {
  const form = useContext(FormContext);
  useEffect(() => {
    form?.set(name, message);
    return () => form?.set(name, null);
  }, [form, name, message]);
}

/**
 * A native form that refuses to submit while a field reports an error. Fields
 * validate themselves (NumberField checks min/max) because Astryx clamps silently.
 */
export function Form({ onSubmit, children, ...props }: ComponentProps<"form">) {
  const errors = useRef(new Map<string, string>());
  const set = useCallback((name: string, message: string | null) => {
    if (message) errors.current.set(name, message);
    else errors.current.delete(name);
  }, []);
  const context = useMemo(() => ({ set }), [set]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (errors.current.size > 0) {
      event.preventDefault();
      return;
    }
    onSubmit?.(event);
  }

  return (
    <FormContext.Provider value={context}>
      <form {...props} onSubmit={handleSubmit}>
        {children}
      </form>
    </FormContext.Provider>
  );
}

/** Submit button that stays disabled until hydration, so nothing posts before the fields work. */
export function SubmitButton(props: Omit<ComponentProps<typeof Button>, "type">) {
  const isHydrated = useIsHydrated();
  return <Button variant="primary" {...props} type="submit" isDisabled={!isHydrated || props.isDisabled} />;
}
