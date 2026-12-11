"use client";

import type { ISODateString } from "@astryxdesign/core/Calendar";
import { DateInput } from "@astryxdesign/core/DateInput";
import { useLocale } from "@astryxdesign/core/i18n";
import { NumberInput, type NumberInputEntryError } from "@astryxdesign/core/NumberInput";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useMemo, useState, type ComponentProps } from "react";
import { formatVnd, weekStartsOn } from "@/lib/intl";
import { useFieldError, useIsHydrated } from "./Form";

// Every field is read-only (DateField: disabled) until hydration, because Astryx
// wipes text typed before hydration.

type TextFieldProps = Omit<ComponentProps<typeof TextInput>, "htmlName"> & { name: string };

export function TextField({ name, isReadOnly, ...props }: TextFieldProps) {
  const isHydrated = useIsHydrated();
  return <TextInput {...props} htmlName={name} isReadOnly={!isHydrated || isReadOnly} />;
}

// The non-clearable half of NumberInput's props: Omit would flatten the union.
type NumberFieldProps = Omit<Extract<ComponentProps<typeof NumberInput>, { hasClear?: false }>, "htmlName" | "min" | "max"> & {
  name: string;
  /** Checked by the form, never passed to NumberInput, which clamps out-of-range values silently. */
  min?: number;
  max?: number;
};

/**
 * NumberInput with a formatValue always set: without one it posts the locale text
 * while focused ("1,5") and the plain number after blur ("1.5").
 */
export function NumberField({ name, min, max, formatValue, isReadOnly, status, onEntryErrorChange, ...props }: NumberFieldProps) {
  const isHydrated = useIsHydrated();
  const locale = useLocale();
  const format = useMemo(() => formatValue ?? new Intl.NumberFormat(locale).format, [formatValue, locale]);
  // A rejected entry ("1,5" in a whole-number field) keeps its text on screen but posts
  // nothing, so the form must refuse to submit until it is fixed.
  const [entryError, setEntryError] = useState<NumberInputEntryError | null>(null);
  const rangeError = entryMessage(entryError) ?? outOfRange(props.value, min, max, format);
  useFieldError(name, rangeError);
  return (
    <NumberInput
      {...props}
      htmlName={name}
      formatValue={format}
      onEntryErrorChange={(error) => {
        setEntryError(error);
        onEntryErrorChange?.(error);
      }}
      isReadOnly={!isHydrated || isReadOnly}
      status={rangeError ? { type: "error", message: rangeError } : status}
    />
  );
}

/** Whole đồng, shown as "15.000.000 ₫" at rest. */
export function VndField(props: Omit<NumberFieldProps, "formatValue" | "isIntegerOnly">) {
  return <NumberField {...props} formatValue={formatVnd} isIntegerOnly />;
}

function entryMessage(error: NumberInputEntryError | null) {
  if (error === null) return null;
  if (error.kind === "fractional") return "Enter a whole number";
  if (error.kind === "unreadable") return "Enter a number";
  return "No number fits this field's range";
}

function outOfRange(value: number | null | undefined, min: number | undefined, max: number | undefined, format: (n: number) => string) {
  if (value == null) return null;
  if (min != null && value < min) return `Must be at least ${format(min)}`;
  if (max != null && value > max) return `Must be at most ${format(max)}`;
  return null;
}

type DateFieldProps = Omit<ComponentProps<typeof DateInput>, "weekStartsOn"> & { name: string };

/**
 * DateInput has no htmlName in Astryx 0.7.22 and posts nothing, so a hidden input
 * carries the ISO date. The week starts on the locale's first day.
 */
export function DateField({ name, isDisabled, ...props }: DateFieldProps) {
  const isHydrated = useIsHydrated();
  const locale = useLocale();
  return (
    <>
      <DateInput {...props} weekStartsOn={weekStartsOn(locale)} isDisabled={!isHydrated || isDisabled} />
      <input type="hidden" name={name} value={props.value ?? ""} />
    </>
  );
}

export type { ISODateString };
