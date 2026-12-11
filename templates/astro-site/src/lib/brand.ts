import contract from '../../brand.json';

interface FontFile {
  readonly url: string;
  readonly preload?: boolean;
}

interface FontRole {
  readonly family: string;
  readonly source: {
    readonly type: string;
    readonly package?: string;
    readonly preload?: readonly string[];
    readonly files?: readonly FontFile[];
  };
}

/** The parts of the Brand contract (`brand.json`) the site reads at build time. `design-kit apply` validated it. */
interface BrandContract {
  readonly name: string;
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
    '/node_modules/@fontsource/*/files/*-400-normal.woff2',
    '/node_modules/@fontsource-variable/*/files/*-wght-normal.woff2',
  ],
  { query: '?url', import: 'default', eager: true },
);

function fontsourceFile(pkg: string, filename: string): string {
  const href = fontsourceFiles[`/node_modules/${pkg}/files/${filename}`];
  if (href === undefined) {
    throw new Error(
      `brand.json: font file "${filename}" in "${pkg}" was not found. Check the filename or run \`npm install --save-exact ${pkg}\``,
    );
  }
  return href;
}

function defaultFontsourceFile(pkg: string): string {
  const id = pkg.split('/')[1];
  const weight = pkg.startsWith('@fontsource-variable/') ? 'wght' : '400';
  return fontsourceFile(pkg, `${id}-latin-${weight}-normal.woff2`);
}

function preloadHrefs(role: string, { source }: FontRole): readonly string[] {
  if (source.type === 'fontsource' && source.package !== undefined) {
    const pkg = source.package;
    if (source.preload !== undefined) return source.preload.map((file) => fontsourceFile(pkg, file));
    return [defaultFontsourceFile(pkg)];
  }
  if (source.type === 'self-hosted' && source.files !== undefined && source.files.length > 0) {
    const hasExplicit = source.files.some((file) => file.preload !== undefined);
    if (hasExplicit) return source.files.filter((file) => file.preload === true).map((file) => file.url);
    return [source.files[0].url];
  }
  throw new Error(`brand.json: fonts.${role}.source has no font file to preload`);
}

function lengthPx(name: string, value: string): number {
  const match = /^(\d*\.?\d+)(px|rem|em)$/.exec(value);
  if (match === null) throw new Error(`brand.json: ${name} "${value}" must be px, rem or em to size images`);
  return Number(match[1]) * (match[2] === 'px' ? 1 : 16);
}

export const themeColor = brand.themeColor;

/** Preloaded font files declared by each font role in the Brand contract (or the role's default face when omitted). */
export const fontPreloads: readonly FontPreload[] = Object.entries(brand.fonts).flatMap(([role, font]) =>
  preloadHrefs(role, font).map((href) => ({ role, family: font.family, href })),
);

/** `--spacing-gutter` in px: the side padding of every section and the gap between grid columns. */
export const gutterPx = lengthPx('spacing.gutter', brand.spacing.gutter);
