import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import site from '../src/site.config.ts';

// Every locale in the parameter file has a dictionary, every dictionary has a locale, and
// every dictionary has exactly the default locale's keys.

const dir = new URL('../src/i18n/dictionaries/', import.meta.url);

/** The dotted path of every string in a dictionary, such as `notFound.title`. */
function leafKeys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => leafKeys(child, prefix ? `${prefix}.${key}` : key));
}

const files = new Set(readdirSync(fileURLToPath(dir)).filter((file) => file.endsWith('.ts')));
const codes = site.languages.locales.map((locale) => locale.code);
const errors: string[] = [];

for (const code of codes) {
  if (!files.has(`${code}.ts`)) errors.push(`locale "${code}" has no dictionary: add src/i18n/dictionaries/${code}.ts`);
}
for (const file of files) {
  if (!codes.includes(file.slice(0, -3))) {
    errors.push(`src/i18n/dictionaries/${file} has no locale in src/site.config.ts`);
  }
}

function fail(): never {
  console.error(`i18n key parity failed:\n${errors.map((error) => `  - ${error}`).join('\n')}`);
  process.exit(1);
}

if (errors.length > 0) fail();

const reference = site.defaultLocale.code;
const keysOf = async (code: string) => new Set(leafKeys((await import(new URL(`${code}.ts`, dir).href)).default));
const referenceKeys = await keysOf(reference);

for (const code of codes) {
  if (code === reference) continue;
  const keys = await keysOf(code);
  const missing = [...referenceKeys].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !referenceKeys.has(key));
  if (missing.length > 0) errors.push(`${code}.ts is missing keys that ${reference}.ts has: ${missing.join(', ')}`);
  if (extra.length > 0) errors.push(`${code}.ts has keys that ${reference}.ts lacks: ${extra.join(', ')}`);
}

if (errors.length > 0) fail();
console.log(`i18n key parity: ${codes.length} locale(s), ${referenceKeys.size} keys each (${codes.join(', ')})`);
