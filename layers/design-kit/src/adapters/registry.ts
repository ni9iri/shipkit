import type { Brand } from '../brand.ts';
import type { Adapter } from '../rules.ts';
import { plainCss, plainCssProblems } from './plain-css.ts';
import { tailwindTheme } from './tailwind-theme.ts';

export type BrandAdapter = {
  output: string;
  render: (brand: Brand) => string;
  problems?: (brand: Brand) => string[];
};

export const BRAND_ADAPTERS: Readonly<Partial<Record<Adapter, BrandAdapter>>> = {
  'tailwind-theme': { output: 'src/styles/brand.css', render: tailwindTheme },
  'plain-css': { output: 'public/brand.css', render: plainCss, problems: plainCssProblems },
};

export const tokenFile = (adapter: Adapter | null) => (adapter === null ? undefined : BRAND_ADAPTERS[adapter]?.output);
