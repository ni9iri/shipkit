import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { template } from './support/project-copy.ts';

const DIRS = ['src/components', 'src/views'];

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white';

/** Each rule names a value that must come from the Brand contract's `@theme` utilities instead. */
const HARD_CODED: readonly (readonly [string, RegExp])[] = [
  ['hex colour', /#[0-9a-f]{3,8}\b/i],
  ['colour function', /\b(rgba?|hsla?|hwb|oklch|oklab|lab|lch|color-mix|color)\(/i],
  ['named CSS colour', /:\s*(black|white|red|blue|green|gray|grey|transparent)\b/i],
  ['Tailwind palette colour', new RegExp(`\\b[a-z]+-(${PALETTE})(-\\d{2,3})?\\b`)],
  [
    'arbitrary utility value',
    /\b(bg|text|border|ring|outline|fill|stroke|rounded|font|shadow|decoration)(-[a-z]+)*-\[/,
  ],
  [
    'radius outside the tokens',
    /\brounded(-(t|r|b|l|s|e|ss|se|es|ee|tl|tr|bl|br))?(-(none|xs|xl|2xl|3xl|4xl))?(?=[\s"'`])/,
  ],
  ['font family outside the tokens', /\bfont-(sans|serif|mono)\b/],
  [
    'CSS declaration with a literal value',
    /\b(color|background(-color)?|border(-[a-z]+)*-color|font-family|border(-[a-z]+)*-radius)\s*:(?!\s*var\(--)/,
  ],
];

function violations(source: string): string[] {
  return source
    .split('\n')
    .flatMap((line, index) =>
      HARD_CODED.filter(([, pattern]) => pattern.test(line)).map(([name]) => `${index + 1}: ${name}: ${line.trim()}`),
    );
}

describe('the hard-coded value check', () => {
  it.each([
    'class="bg-[#fff]"',
    'class="text-blue-600"',
    'class="bg-white"',
    'class="rounded-xl"',
    'class="rounded p-2"',
    'class="font-serif"',
    'class="font-[Inter]"',
    'style="color: red"',
    '<style>a { border-radius: 4px; }</style>',
    'fill="#1d4ed8"',
    'stroke="rgb(0 0 0)"',
  ])('catches %s', (line) => {
    expect(violations(line)).not.toEqual([]);
  });

  it.each([
    'class="bg-primary text-primary-foreground rounded-md font-heading"',
    'class="border-border hover:bg-primary/85 rounded-lg p-gutter"',
    'href="#content"',
    'style="color: var(--color-primary)"',
  ])('allows %s', (line) => {
    expect(violations(line)).toEqual([]);
  });
});

describe.each(DIRS)('%s', (dir) => {
  const files = readdirSync(join(template, dir), { recursive: true, encoding: 'utf8' }).filter((file) =>
    /\.(astro|ts)$/.test(file),
  );

  it.each(files)('%s takes every colour, radius and font family from the @theme utilities', (file) => {
    expect(violations(readFileSync(join(template, dir, file), 'utf8'))).toEqual([]);
  });
});
