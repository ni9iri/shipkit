import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { CheckError, UsageError } from './errors.ts';

export type CssColor = string & { readonly __brand: 'CssColor' };
export type CssLength = string & { readonly __brand: 'CssLength' };

export type Tokens<T> = Readonly<Record<string, T>>;

export type FontFile = {
  url: string;
  weight: string;
  style: 'normal' | 'italic';
  unicodeRange?: string;
  preload?: boolean;
};

export type FontSource =
  | { type: 'fontsource'; package: string; preload?: readonly string[] }
  | { type: 'self-hosted'; files: readonly FontFile[] };

export type FontFamily = { family: string; fallback: readonly string[]; source: FontSource };

export type Brand = {
  name: string;
  themeColor: CssColor;
  colors: { light: Tokens<CssColor>; dark: Tokens<CssColor> };
  fonts: Tokens<FontFamily>;
  radii: Tokens<CssLength>;
  spacing: Tokens<CssLength>;
};

export const REQUIRED_COLORS = [
  'background',
  'foreground',
  'muted',
  'muted-foreground',
  'primary',
  'primary-foreground',
  'accent',
  'accent-foreground',
  'border',
] as const;
export const REQUIRED_FONTS = ['body', 'heading'] as const;
export const REQUIRED_RADII = ['sm', 'md', 'lg'] as const;
export const REQUIRED_SPACING = ['gutter', 'stack', 'section'] as const;

type Problems = string[];
type Check<T> = (value: unknown, path: string, problems: Problems) => T | undefined;

const TOKEN_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const COLOR =
  /^(#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([-+.\w%\s,/]*\))$/;
const LENGTH = /^(0|\d*\.?\d+(px|rem|em|%))$/;
const FAMILY = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;
const FONTSOURCE_PACKAGE = /^@fontsource(-variable)?\/[a-z0-9-]+$/;
const FONTSOURCE_FILE = /^[a-z0-9-]+\.woff2?$/;
const FONT_URL = /^\/[A-Za-z0-9._/-]+\.woff2?$/;
const FONT_WEIGHT = /^[1-9]00( [1-9]00)?$/;
const URANGE_ITEM =
  'U\\+(?:[0-9A-Fa-f]{1,6}(?:-[0-9A-Fa-f]{1,6})?|(?:[0-9A-Fa-f]{0,5}\\?|[0-9A-Fa-f]{0,4}\\?{2}|[0-9A-Fa-f]{0,3}\\?{3}|[0-9A-Fa-f]{0,2}\\?{4}|[0-9A-Fa-f]?\\?{5}|\\?{6}))';
const UNICODE_RANGE = new RegExp(`^${URANGE_ITEM}(?:[ \\t]*,[ \\t]*${URANGE_ITEM})*$`);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const child = (path: string, key: string) => (path === '' ? key : `${path}.${key}`);

const shown = (value: unknown) => (typeof value === 'string' ? `"${value}"` : JSON.stringify(value));

function fail(problems: Problems, path: string, message: string): undefined {
  problems.push(`${path}: ${message}`);
  return undefined;
}

function pattern<T extends string>(regex: RegExp, expected: string): Check<T> {
  return (value, path, problems) =>
    typeof value === 'string' && regex.test(value) ? (value as T) : fail(problems, path, `${shown(value)} is not ${expected}`);
}

function literal<T extends string>(...allowed: T[]): Check<T> {
  return (value, path, problems) =>
    allowed.find((candidate) => candidate === value) ??
    fail(problems, path, `${shown(value)} is not one of ${allowed.map((option) => `"${option}"`).join(', ')}`);
}

const text: Check<string> = (value, path, problems) =>
  typeof value === 'string' && value.trim() !== '' && !/[\n\r]|\*\//.test(value)
    ? value
    : fail(problems, path, 'expected a one-line, non-empty string');

const color = pattern<CssColor>(COLOR, 'a CSS color (hex, or rgb(), hsl(), oklch() and the like)');
const length = pattern<CssLength>(LENGTH, 'a CSS length in px, rem, em or %');
const family = pattern(FAMILY, 'a font family name of letters, digits, spaces, _ and -');
const unicodeRange = pattern(UNICODE_RANGE, 'a CSS unicode-range such as "U+0000-00FF, U+0131"');
const fontsourceFile = pattern(FONTSOURCE_FILE, 'a Fontsource .woff2 or .woff filename such as "inter-latin-wght-normal.woff2"');
const bool: Check<boolean> = (value, path, problems) =>
  typeof value === 'boolean' ? value : fail(problems, path, `${shown(value)} is not a boolean`);

type FieldCheck<T> = Check<T> | { readonly optional: true; readonly check: Check<T> };

function optional<T>(check: Check<T>): FieldCheck<T | undefined> {
  return { optional: true, check: check as Check<T | undefined> };
}

function array<T>(check: Check<T>): Check<T[]> {
  return (value, path, problems) => {
    if (!Array.isArray(value)) return fail(problems, path, 'expected a list');
    const items = value.map((item, index) => check(item, `${path}[${index}]`, problems));
    return items.every((item) => item !== undefined) ? (items as T[]) : undefined;
  };
}

function list<T>(check: Check<T>): Check<T[]> {
  return (value, path, problems) => {
    if (!Array.isArray(value) || value.length === 0) return fail(problems, path, 'expected a non-empty list');
    const items = value.map((item, index) => check(item, `${path}[${index}]`, problems));
    return items.every((item) => item !== undefined) ? (items as T[]) : undefined;
  };
}

function fields<T extends object>(spec: { [K in keyof T]-?: FieldCheck<T[K]> }): Check<T> {
  return (value, path, problems) => {
    if (!isRecord(value)) return fail(problems, path || '(root)', 'expected an object');
    const unknown = Object.keys(value).filter((key) => !Object.hasOwn(spec, key));
    for (const key of unknown) fail(problems, child(path, key), 'unknown field');
    const result: Record<string, unknown> = {};
    let valid = unknown.length === 0;
    for (const [key, entry] of Object.entries(spec) as [string, FieldCheck<unknown>][]) {
      const isOptional = typeof entry !== 'function';
      if (!Object.hasOwn(value, key)) {
        if (!isOptional) {
          fail(problems, child(path, key), 'missing');
          valid = false;
        }
        continue;
      }
      const check = isOptional ? entry.check : entry;
      const parsed = check(value[key], child(path, key), problems);
      if (parsed === undefined) valid = false;
      else result[key] = parsed;
    }
    return valid ? (result as T) : undefined;
  };
}

function tokens<T>(required: readonly string[], check: Check<T>): Check<Tokens<T>> {
  return (value, path, problems) => {
    if (!isRecord(value)) return fail(problems, path, 'expected an object of tokens');
    let valid = true;
    for (const name of required) {
      if (Object.hasOwn(value, name)) continue;
      fail(problems, child(path, name), 'missing');
      valid = false;
    }
    const result: Record<string, T> = {};
    for (const [name, raw] of Object.entries(value)) {
      if (!TOKEN_NAME.test(name)) {
        fail(problems, child(path, name), 'token name must be lowercase letters and digits, joined by -');
        valid = false;
        continue;
      }
      const parsed = check(raw, child(path, name), problems);
      if (parsed === undefined) valid = false;
      else result[name] = parsed;
    }
    return valid ? result : undefined;
  };
}

const colorModes: Check<Brand['colors']> = (value, path, problems) => {
  const modes = fields<Brand['colors']>({
    light: tokens(REQUIRED_COLORS, color),
    dark: tokens(REQUIRED_COLORS, color),
  })(value, path, problems);
  if (modes === undefined) return undefined;
  const missing = [
    ...Object.keys(modes.light).filter((name) => !Object.hasOwn(modes.dark, name)).map((name) => `dark.${name}`),
    ...Object.keys(modes.dark).filter((name) => !Object.hasOwn(modes.light, name)).map((name) => `light.${name}`),
  ];
  for (const name of missing) fail(problems, child(path, name), 'missing; light and dark need the same color tokens');
  return missing.length === 0 ? modes : undefined;
};

const fontSource: Check<FontSource> = (value, path, problems) => {
  const type = isRecord(value) ? value.type : undefined;
  if (type === 'fontsource') {
    return fields<FontSource & { type: 'fontsource' }>({
      type: literal('fontsource'),
      package: pattern(FONTSOURCE_PACKAGE, 'a Fontsource package such as "@fontsource-variable/inter"'),
      preload: optional(array(fontsourceFile)),
    })(value, path, problems);
  }
  if (type === 'self-hosted') {
    return fields<FontSource & { type: 'self-hosted' }>({
      type: literal('self-hosted'),
      files: list(
        fields<FontFile>({
          url: pattern(FONT_URL, 'a root-relative .woff2 or .woff path such as "/fonts/brand.woff2"'),
          weight: pattern(FONT_WEIGHT, 'a font weight such as "400" or a range such as "100 900"'),
          style: literal('normal', 'italic'),
          unicodeRange: optional(unicodeRange),
          preload: optional(bool),
        }),
      ),
    })(value, path, problems);
  }
  if (!isRecord(value)) return fail(problems, path, 'expected an object');
  return fail(problems, child(path, 'type'), `${shown(type)} is not one of "fontsource", "self-hosted"`);
};

const brand = fields<Brand>({
  name: text,
  themeColor: color,
  colors: colorModes,
  fonts: tokens(REQUIRED_FONTS, fields<FontFamily>({ family, fallback: list(family), source: fontSource })),
  radii: tokens(REQUIRED_RADII, length),
  spacing: tokens(REQUIRED_SPACING, length),
});

export class BrandError extends CheckError {
  constructor(source: string, problems: readonly string[]) {
    super([`Invalid Brand contract ${source}:`, ...problems.map((problem) => `  ${problem}`)].join('\n'));
  }
}

export function parseBrand(json: string, source: string): Brand {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new BrandError(source, [`not valid JSON: ${error instanceof Error ? error.message : String(error)}`]);
  }
  const problems: Problems = [];
  const parsed = brand(value, '', problems);
  if (parsed === undefined) throw new BrandError(source, problems);
  return parsed;
}

const compareCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => compareCodeUnit(a, b));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function brandHash(brand: Brand): string {
  return `sha256:${createHash('sha256').update(canonicalJson(brand)).digest('hex')}`;
}

function describeFont(font: FontFamily): string {
  const stack = [font.family, ...font.fallback].join(', ');
  if (font.source.type === 'fontsource') {
    const preload = font.source.preload ? `; preload: ${font.source.preload.join(', ')}` : '';
    return `${stack} (fontsource ${font.source.package}${preload})`;
  }
  const files = font.source.files
    .map((file) => {
      const parts = [file.url, file.weight, file.style];
      if (file.unicodeRange) parts.push(`unicode-range: ${file.unicodeRange}`);
      if (file.preload !== undefined) parts.push(`preload: ${file.preload}`);
      return parts.join(' ');
    })
    .join('; ');
  return `${stack} (self-hosted: ${files})`;
}

export function brandTokens(brand: Brand): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  map.set('themeColor', brand.themeColor);
  for (const [name, value] of Object.entries(brand.colors.light).sort(([a], [b]) => compareCodeUnit(a, b))) {
    map.set(`colors.light.${name}`, value);
  }
  for (const [name, value] of Object.entries(brand.colors.dark).sort(([a], [b]) => compareCodeUnit(a, b))) {
    map.set(`colors.dark.${name}`, value);
  }
  for (const [role, font] of Object.entries(brand.fonts).sort(([a], [b]) => compareCodeUnit(a, b))) {
    map.set(`fonts.${role}`, describeFont(font));
  }
  for (const [name, value] of Object.entries(brand.radii).sort(([a], [b]) => compareCodeUnit(a, b))) {
    map.set(`radii.${name}`, value);
  }
  for (const [name, value] of Object.entries(brand.spacing).sort(([a], [b]) => compareCodeUnit(a, b))) {
    map.set(`spacing.${name}`, value);
  }
  return map;
}

export async function loadBrand(path: string): Promise<Brand> {
  let json: string;
  try {
    json = await readFile(path, 'utf8');
  } catch {
    throw new UsageError(`--brand: cannot read ${path}.`);
  }
  return parseBrand(json, path);
}
