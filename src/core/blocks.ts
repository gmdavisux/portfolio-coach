// The page's ordered list of blocks, and how blocks flow into Bootstrap rows.
//
// The saved data has no separate block list. The order is derived: each section's text
// block comes first, followed by the images attached to that section (in the order the
// images list gives them). That keeps old saved projects and old AI replies working.
import { WIDTHS, type ImagePurpose, type ImageSlot, type PortfolioPageV1, type Width } from './types.ts';

export { WIDTHS };
export type { Width };

export const WIDTH_COLS: Record<Width, number> = { full: 12, half: 6, third: 4 };
/** Stacks full width on phones; uses the column width from the lg breakpoint (desktop) up. */
export const WIDTH_CLASS: Record<Width, string> = {
  full: 'col-12 col-lg-12',
  half: 'col-12 col-lg-6',
  third: 'col-12 col-lg-4',
};
export const WIDTH_LABEL: Record<Width, string> = { full: 'Full', half: 'Half', third: 'Third' };

export type Block =
  | { kind: 'text'; sectionIndex: number; width: Width }
  | { kind: 'image'; imageIndex: number; width: Width };

export type BlockRef = { kind: 'text'; sectionIndex: number } | { kind: 'image'; imageIndex: number };

/** Width used when a block has none: full, except gallery images (third, as before widths existed). */
export function defaultWidth(kind: 'text' | ImagePurpose): Width {
  return kind === 'gallery' ? 'third' : 'full';
}

export const imageWidth = (im: ImageSlot): Width => im.width ?? defaultWidth(im.purpose);

/** A first section with no heading is the intro: it is shown in the hero band, not as a block. */
export const hasLede = (p: Pick<PortfolioPageV1, 'sections'>): boolean => p.sections[0]?.heading === null;

const WIDTH_PATTERNS: [RegExp, Width][] = [
  [/\bthird\b|\b1\s*\/\s*3\b|\b33\s*%|\bthree[\s-]*col|\b3[\s-]*col/i, 'third'],
  [/\bhalf\b|\b1\s*\/\s*2\b|\b50\s*%|\btwo[\s-]*col|\b2[\s-]*col|side[\s-]*by[\s-]*side/i, 'half'],
  [/\bfull\b|\b100\s*%|\bwhole\b|\bentire\b|\bwide\b/i, 'full'],
];

export type WidthParse =
  | { missing: true; value: null }
  | { missing: false; value: Width; coerced: boolean }
  | { missing: false; value: null; coerced: true; original: string };

/**
 * Forgiving width parser. Exact values (any case, spaces trimmed) pass. Otherwise the earliest
 * hint wins ("1/2", "50%", "two columns", "one third"...). Unknown text gives value null so the
 * caller can use the default and warn.
 */
export function parseWidth(raw: unknown): WidthParse {
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) return { missing: true, value: null };
  const text = typeof raw === 'string' ? raw.trim() : JSON.stringify(raw);
  const lower = text.toLowerCase();
  if ((WIDTHS as readonly string[]).includes(lower)) return { missing: false, value: lower as Width, coerced: lower !== raw };
  let best: { v: Width; at: number } | null = null;
  for (const [re, v] of WIDTH_PATTERNS) {
    const m = re.exec(text);
    if (m && (best === null || m.index < best.at)) best = { v, at: m.index };
  }
  if (best) return { missing: false, value: best.v, coerced: true };
  return { missing: false, value: null, coerced: true, original: text };
}

/**
 * The blocks to show, in order. `include` lets the renderer leave out images that have no file
 * and are optional, so they do not take up a column.
 */
export function pageBlocks(p: PortfolioPageV1, include: (im: ImageSlot, index: number) => boolean = () => true): Block[] {
  const out: Block[] = [];
  const lede = hasLede(p);
  p.sections.forEach((s, i) => {
    if (!(i === 0 && lede)) out.push({ kind: 'text', sectionIndex: i, width: s.width ?? 'full' });
    p.images.forEach((im, j) => {
      if (im.sectionIndex === i && im.purpose !== 'hero' && include(im, j))
        out.push({ kind: 'image', imageIndex: j, width: imageWidth(im) });
    });
  });
  return out;
}

/** Fill rows left to right, 12 columns each; a block that does not fit starts a new row. */
export function packRows(blocks: Block[]): Block[][] {
  const rows: Block[][] = [];
  let row: Block[] = [];
  let used = 0;
  for (const b of blocks) {
    const cols = WIDTH_COLS[b.width];
    if (used + cols > 12) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(b);
    used += cols;
    if (used >= 12) {
      rows.push(row);
      row = [];
      used = 0;
    }
  }
  if (row.length) rows.push(row);
  return rows;
}
