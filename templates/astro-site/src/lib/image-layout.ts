import { gutterPx } from './brand.ts';

/** Tailwind 4's default breakpoints, in px. */
const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 } as const;
type Breakpoint = keyof typeof BREAKPOINTS;
type Responsive<T> = { readonly base: T } & Partial<Record<Breakpoint, T>>;

/** `Section`'s content box: at most `max-w-5xl` wide, inset by the gutter on each side. */
export interface Frame {
  readonly maxWidth: number;
  readonly gutter: number;
}

/** How an image sits in a `Section`: the number of grid columns per breakpoint (gap: the gutter) and an optional crop. */
export interface ImageLayout {
  readonly columns: Responsive<number>;
  readonly aspect?: number;
}

export const IMAGE_LAYOUTS = {
  hero: { columns: { base: 1 }, aspect: 16 / 9 },
  card: { columns: { base: 1, md: 2, lg: 3 }, aspect: 4 / 3 },
} satisfies Record<string, ImageLayout>;

const WIDTH_LADDER = [320, 400, 480, 576, 720, 864, 1024, 1280, 1536, 1920, 2560];
const MAX_DENSITY = 2;
const COMMON_SCREENS: readonly (readonly [viewport: number, density: number])[] = [
  [320, 2],
  [360, 3],
  [375, 3],
  [390, 3],
  [412, 2.625],
  [430, 3],
  [768, 2],
  [820, 2],
  [1024, 2],
  [1280, 1],
  [1280, 2],
  [1366, 1],
  [1440, 1],
  [1440, 2],
  [1536, 1.25],
  [1920, 1],
  [2560, 1],
];

const ASCENDING = Object.keys(BREAKPOINTS) as Breakpoint[];

function columnsAt(layout: ImageLayout, viewport: number): number {
  const active = ASCENDING.filter((bp) => viewport >= BREAKPOINTS[bp] && layout.columns[bp] !== undefined).at(-1);
  return active === undefined ? layout.columns.base : (layout.columns[active] ?? layout.columns.base);
}

function renderedWidth(layout: ImageLayout, frame: Frame, viewport: number): number {
  const columns = columnsAt(layout, viewport);
  const content = Math.min(viewport - 2 * frame.gutter, frame.maxWidth);
  return Math.ceil((content - (columns - 1) * frame.gutter) / columns);
}

function fluidSize(layout: ImageLayout, frame: Frame, viewport: number): string {
  const columns = columnsAt(layout, viewport);
  const inset = 2 * frame.gutter + (columns - 1) * frame.gutter;
  return columns === 1 ? `calc(100vw - ${inset}px)` : `calc((100vw - ${inset}px) / ${columns})`;
}

/** The `sizes` attribute for a layout: a px width once the frame stops growing, a `calc()` of the viewport below it. */
export function layoutSizes(layout: ImageLayout, frame: Frame): string {
  const capped = frame.maxWidth + 2 * frame.gutter;
  const starts = [...new Set([...Object.values(BREAKPOINTS), capped])].sort((a, b) => b - a);
  const entries = starts.map((start) => ({
    media: `(min-width: ${start}px)`,
    size: start >= capped ? `${renderedWidth(layout, frame, start)}px` : fluidSize(layout, frame, start),
  }));
  const base = fluidSize(layout, frame, 0);
  const collapsed = entries.filter((entry, index) => entry.size !== (entries[index + 1]?.size ?? base));
  return [...collapsed.map(({ media, size }) => `${media} ${size}`), base].join(', ');
}

/** The `srcset` widths that serve common screens at up to 2x density without upscaling past the ladder. */
export function layoutWidths(layout: ImageLayout, frame: Frame): number[] {
  const picked = COMMON_SCREENS.map(([viewport, density]) => {
    const needed = renderedWidth(layout, frame, viewport) * Math.min(density, MAX_DENSITY);
    return WIDTH_LADDER.find((width) => width >= needed) ?? (WIDTH_LADDER.at(-1) as number);
  });
  return [...new Set(picked)].sort((a, b) => a - b);
}

/** The frame of every `Section`: `max-w-5xl` (64rem) and the brand's gutter. */
export const SECTION_FRAME: Frame = { maxWidth: 1024, gutter: gutterPx };
