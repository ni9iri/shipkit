import contract from '../../brand.json';

export interface FontFile {
  readonly url: string;
  readonly preload?: boolean;
}

export interface FontRole {
  readonly family: string;
  readonly source: {
    readonly type: string;
    readonly package?: string;
    readonly preload?: readonly string[];
    readonly files?: readonly FontFile[];
  };
}

/** The parts of the Brand contract (`brand.json`) the site reads at build time. `design-kit apply` validated it. */
export interface BrandContract {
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

function fontsourceFile(pkg: string, filename: string, files: Readonly<Record<string, string>>): string {
  const href = files[`/node_modules/${pkg}/files/${filename}`];
  if (href === undefined) {
    throw new Error(
      `brand.json: font file "${filename}" in "${pkg}" was not found (only installed packages' default-weight normal .woff2 files are eligible for preload). Check the filename or run \`npm install --save-exact ${pkg}\``,
    );
  }
  return href;
}

function defaultFontsourceFile(pkg: string, files: Readonly<Record<string, string>>): string {
  const id = pkg.split('/')[1];
  const weight = pkg.startsWith('@fontsource-variable/') ? 'wght' : '400';
  return fontsourceFile(pkg, `${id}-latin-${weight}-normal.woff2`, files);
}

function preloadHrefs(role: string, { source }: FontRole, files: Readonly<Record<string, string>>): readonly string[] {
  if (source.type === 'fontsource' && source.package !== undefined) {
    const pkg = source.package;
    if (source.preload !== undefined) return source.preload.map((file) => fontsourceFile(pkg, file, files));
    return [defaultFontsourceFile(pkg, files)];
  }
  if (source.type === 'self-hosted' && source.files !== undefined && source.files.length > 0) {
    const hasExplicit = source.files.some((file) => file.preload !== undefined);
    if (hasExplicit) return source.files.filter((file) => file.preload === true).map((file) => file.url);
    return [source.files[0].url];
  }
  throw new Error(`brand.json: fonts.${role}.source has no font file to preload`);
}

/** Computes the font preloads declared by a Brand contract against a map of Fontsource asset URLs. */
export function resolveFontPreloads(
  fonts: Readonly<Record<string, FontRole>>,
  files: Readonly<Record<string, string>> = fontsourceFiles,
): readonly FontPreload[] {
  return Object.entries(fonts).flatMap(([role, font]) =>
    preloadHrefs(role, font, files).map((href) => ({ role, family: font.family, href })),
  );
}

function lengthPx(name: string, value: string): number {
  const match = /^(\d*\.?\d+)(px|rem|em)$/.exec(value);
  if (match === null) throw new Error(`brand.json: ${name} "${value}" must be px, rem or em to size images`);
  return Number(match[1]) * (match[2] === 'px' ? 1 : 16);
}

export const themeColor = brand.themeColor;

/** Preloaded font files declared by each font role in the Brand contract (or the role's default face when omitted). */
export const fontPreloads: readonly FontPreload[] = resolveFontPreloads(brand.fonts, fontsourceFiles);

/** `--spacing-gutter` in px: the side padding of every section and the gap between grid columns. */
export const gutterPx = lengthPx('spacing.gutter', brand.spacing.gutter);
