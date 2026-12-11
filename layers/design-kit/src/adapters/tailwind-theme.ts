import type { Brand } from '../brand.ts';
import { darkModeRules, fontLoading, generatedHeader, lightDeclarations, rule } from './css.ts';

export function tailwindTheme(brand: Brand): string {
  return `${[generatedHeader(brand, 'tailwind-theme'), ...fontLoading(brand), rule('@theme static', lightDeclarations(brand)), ...darkModeRules(brand)].join('\n\n')}\n`;
}
