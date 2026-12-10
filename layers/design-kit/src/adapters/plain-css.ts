import type { Brand } from '../brand.ts';
import { darkModeRules, fontLoading, generatedHeader, lightDeclarations, rule } from './css.ts';

const REDUCED_MOTION = [
  '@media (prefers-reduced-motion: reduce) {',
  rule(
    '*, *::before, *::after',
    [
      ['animation-duration', '0.01ms !important'],
      ['animation-iteration-count', '1 !important'],
      ['transition-duration', '0.01ms !important'],
      ['scroll-behavior', 'auto !important'],
    ],
    '  ',
  ),
  '}',
].join('\n');

const BASE_STYLES = [
  rule('body', [
    ['margin', '0'],
    ['background-color', 'var(--color-background)'],
    ['color', 'var(--color-foreground)'],
    ['font-family', 'var(--font-body)'],
  ]),
  rule('h1, h2, h3, h4, h5, h6', [['font-family', 'var(--font-heading)']]),
  rule('a', [['color', 'var(--color-primary)']]),
  rule(':focus-visible', [
    ['outline', '2px solid var(--color-primary)'],
    ['outline-offset', '2px'],
  ]),
  REDUCED_MOTION,
];

export function plainCss(brand: Brand): string {
  return `${[generatedHeader(brand, 'plain-css'), ...fontLoading(brand), rule(':root', lightDeclarations(brand)), ...darkModeRules(brand), ...BASE_STYLES].join('\n\n')}\n`;
}
