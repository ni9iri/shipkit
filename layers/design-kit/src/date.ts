export type IsoDate = string & { readonly __brand: 'IsoDate' };

export function hasIsoDateShape(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text);
}

export function parseIsoDate(text: string): IsoDate | undefined {
  if (!hasIsoDateShape(text)) return undefined;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? (text as IsoDate) : undefined;
}

export function currentIsoDate(): IsoDate {
  return new Date().toISOString().slice(0, 10) as IsoDate;
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}
