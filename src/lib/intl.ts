// Locale helpers Astryx lacks. Astryx has no currency formatter and starts every
// calendar week on Sunday whatever the locale, so both live here, once.

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

/** 15000000 -> "15.000.000 ₫". Use in Text, Table cells and NumberInput.formatValue. */
export function formatVnd(amount: number): string {
  return vnd.format(amount);
}

// Languages whose calendar week starts on Monday. Add one when a Project adds its locale.
const MONDAY_FIRST = new Set(["vi"]);

/** The first day of the week for a locale. Pass it as `weekStartsOn` on every Astryx calendar. */
export function weekStartsOn(locale: string): "mon" | "sun" {
  return MONDAY_FIRST.has(new Intl.Locale(locale).language) ? "mon" : "sun";
}
