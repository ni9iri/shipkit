import contract from '../../brand.json';

interface FontFile {
  readonly url: string;
}

interface FontRole {
  readonly family: string;
  readonly source: { readonly type: string; readonly package?: string; readonly files?: readonly FontFile[] };
}

/** The parts of the Brand contract (`brand.json`) the site reads at build time. `design-kit apply` validated it. */
interface BrandContract {
  readonly themeColor: string;
  readonly fonts: Readonly<Record<string, FontRole>>;
  readonly spacing: { readonly gutter: string };
}

export interface FontPreload {
  readonly role: string;
  readonly family: string;
  readonly href: string;
}

const brand: BrandContract = contract;

const fontsourceFiles = import.meta.glob<string>(
  [
    '/node_modules/@fontsource/*/files/*-latin-400-normal.woff2',
    '/node_modules/@fontsource-variable/*/files/*-latin-wght-normal.woff2',
  ],
  { query: '?url', import: 'default', eager: true },
);

function fontsourceLatinFile(pkg: string): string {
  const id = pkg.split('/')[1];
  const weight = pkg.startsWith('@fontsource-variable/') ? 'wght' : '400';
  const href = fontsourceFiles[`/node_modules/${pkg}/files/${id}-latin-${weight}-normal.woff2`];
  if (href === undefined) {
    throw new Error(`brand.json: font package "${pkg}" is not installed. Run \`npm install --save-exact ${pkg}\``);
  }
  return href;
}

function preloadHref(role: string, { source }: FontRole): string {
  if (source.type === 'fontsource' && source.package !== undefined) return fontsourceLatinFile(source.package);
  const first = source.files?.[0];
  if (source.type === 'self-hosted' && first !== undefined) return first.url;
  throw new Error(`brand.json: fonts.${role}.source has no font file to preload`);
}

function lengthPx(name: string, value: string): number {
  const match = /^(\d*\.?\d+)(px|rem|em)$/.exec(value);
  if (match === null) throw new Error(`brand.json: ${name} "${value}" must be px, rem or em to size images`);
  return Number(match[1]) * (match[2] === 'px' ? 1 : 16);
}

export const themeColor = brand.themeColor;

/** The latin face of each font role, preloaded on every page: the contract's first file, or a Fontsource package's default weight. */
export const fontPreloads: readonly FontPreload[] = Object.entries(brand.fonts).map(([role, font]) => ({
  role,
  family: font.family,
  href: preloadHref(role, font),
}));

/** `--spacing-gutter` in px: the side padding of every section and the gap between grid columns. */
export const gutterPx = lengthPx('spacing.gutter', brand.spacing.gutter);
