// The page's ordered list of blocks, and how blocks flow into grid rows.
//
// The saved data has no separate block list. The order is derived: each section's text
// block comes first, followed by the images attached to that section (in the order the
// images list gives them). That keeps old saved projects and old AI replies working.
import { BODY_STYLES, HEADER_FIELDS, HEADING_LEVELS, type BodyStyle, type FileBlock, type HeaderField, type HeaderItem, type HeadingLevel, type ImagePurpose, type ImageSlot, type PortfolioPageV1, type VideoBlock, type Width } from './types.ts';

export type { Width };

export const MIN_COLS = 1;
export const MAX_COLS = 12;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Reduced fraction of 12 columns, or "Full" for 12. */
export function widthLabel(cols: number): string {
  if (cols === MAX_COLS) return 'Full';
  if (!Number.isInteger(cols) || cols < MIN_COLS || cols > MAX_COLS) return `${cols}/12`;
  const g = gcd(cols, MAX_COLS);
  return `${cols / g}/${MAX_COLS / g}`;
}

/** Spoken or tooltip phrase: "1/2 width", or "Full width" for 12. */
export function widthPhrase(cols: number): string {
  return cols === MAX_COLS ? 'Full width' : `${widthLabel(cols)} width`;
}

/** Stacks full width on phones; uses the column span from the lg breakpoint (desktop) up. */
export const widthClass = (cols: number): string => `pc-col pc-w-${cols}`;

export type Block =
  | { kind: 'text'; sectionIndex: number; width: number; breakBefore: boolean }
  | { kind: 'image'; imageIndex: number; width: number; breakBefore: boolean }
  | { kind: 'file'; fileIndex: number; width: number; breakBefore: boolean }
  | { kind: 'video'; videoIndex: number; width: number; breakBefore: boolean };

export type BlockRef =
  | { kind: 'text'; sectionIndex: number }
  | { kind: 'image'; imageIndex: number }
  | { kind: 'file'; fileIndex: number }
  | { kind: 'video'; videoIndex: number };

/** The media kinds that attach to a section, in the order older saves sort them. */
export type MediaKind = 'image' | 'file' | 'video';
export type MediaBlock = ImageSlot | FileBlock | VideoBlock;

/** A media block's list on the page. Missing file/video lists read as empty. */
export function mediaList(p: PortfolioPageV1, kind: MediaKind): MediaBlock[] {
  return kind === 'image' ? p.images : kind === 'file' ? (p.files ?? []) : (p.videos ?? []);
}

/** The block a media ref points at, or undefined. */
export function mediaAt(p: PortfolioPageV1, ref: Exclude<BlockRef, { kind: 'text' }>): MediaBlock | undefined {
  const i = ref.kind === 'image' ? ref.imageIndex : ref.kind === 'file' ? ref.fileIndex : ref.videoIndex;
  return mediaList(p, ref.kind)[i];
}

/** Index a media ref carries, whichever kind it is. */
export const mediaIndex = (ref: Exclude<BlockRef, { kind: 'text' }>): number =>
  ref.kind === 'image' ? ref.imageIndex : ref.kind === 'file' ? ref.fileIndex : ref.videoIndex;

/** A media ref for a kind + index. */
export const mediaRef = (kind: MediaKind, index: number): Exclude<BlockRef, { kind: 'text' }> =>
  kind === 'image' ? { kind, imageIndex: index } : kind === 'file' ? { kind, fileIndex: index } : { kind, videoIndex: index };

/**
 * Order among the media on one section. A stored seq wins; without one an
 * image sorts by its index and a file/video after every image, which is
 * where older saves (images only) and hand-added blocks land. New blocks
 * get a seq past everything on the page (nextMediaSeq), and a drag
 * renumbers the page, so the order a person makes is the order kept.
 */
export function mediaSeq(kind: MediaKind, index: number, b: MediaBlock): number {
  if (typeof b.seq === 'number' && Number.isFinite(b.seq)) return b.seq;
  return kind === 'image' ? index : kind === 'file' ? 10000 + index : 20000 + index;
}

/** A seq past every media block on the page, for a block added by hand. */
export function nextMediaSeq(p: PortfolioPageV1): number {
  let max = -1;
  (['image', 'file', 'video'] as MediaKind[]).forEach((kind) =>
    mediaList(p, kind).forEach((b, i) => { max = Math.max(max, mediaSeq(kind, i, b)); }));
  return max + 1;
}

/** Width used when a block has none: full, except gallery images (a third, as before). */
export function defaultWidth(kind: 'text' | ImagePurpose): number {
  return kind === 'gallery' ? 4 : 12;
}

const LEGACY: Record<string, number> = { full: 12, half: 6, third: 4 };

/** Columns from a stored width, migrating the old "full" / "half" / "third" values. */
export function toCols(w: unknown): number | undefined {
  if (typeof w === 'number' && Number.isInteger(w) && w >= MIN_COLS && w <= MAX_COLS) return w;
  if (typeof w === 'string' && LEGACY[w]) return LEGACY[w];
  return undefined;
}

export const sectionWidth = (s: { width?: unknown }): number => toCols(s.width) ?? 12;
export const imageWidth = (im: ImageSlot): number => toCols(im.width) ?? defaultWidth(im.purpose);
export const mediaWidth = (kind: MediaKind, b: MediaBlock): number =>
  toCols(b.width) ?? (kind === 'image' ? defaultWidth((b as ImageSlot).purpose) : 12);

/** A first section with no heading is the intro: it is shown at the top, not as a block. */
export const hasLede = (p: Pick<PortfolioPageV1, 'sections'>): boolean => p.sections[0]?.heading === null;

// ---------- the header section ----------

/** Stable key for one header item: "field:headline", "image:added-x1", ... */
export const headerItemKey = (item: HeaderItem): string =>
  item.kind === 'field' ? `field:${item.field}` : `${item.kind}:${item.id}`;

/** The header items as designed: headline, subtitle, intro, in that order. */
export function defaultHeaderItems(p: Pick<PortfolioPageV1, 'sections'>): HeaderItem[] {
  const items: HeaderItem[] = [{ kind: 'field', field: 'headline' }, { kind: 'field', field: 'subtitle' }];
  if (hasLede(p)) items.push({ kind: 'field', field: 'lede' });
  return items;
}

/**
 * The header row's items, cleaned: stored order when the person fiddled,
 * else the designed order. Items pointing at blocks that no longer exist
 * drop out; the headline is always present; the intro only when the page
 * has one. Fields the stored layout forgot come back after the headline
 * side, in designed order, so a field can never be lost by a bad save.
 */
export function headerItems(p: PortfolioPageV1): HeaderItem[] {
  const exists = (item: HeaderItem): boolean => {
    if (item.kind === 'field') return item.field !== 'lede' || hasLede(p);
    if (item.kind === 'text') return p.sections.some((s) => s.id === item.id);
    return mediaList(p, item.kind).some((b) => b.id === item.id);
  };
  const seen = new Set<string>();
  const items: HeaderItem[] = [];
  for (const item of p.header?.items ?? defaultHeaderItems(p)) {
    if (!item || typeof item !== 'object') continue;
    if (item.kind === 'field' && !HEADER_FIELDS.includes(item.field)) continue;
    if (item.kind !== 'field' && typeof item.id !== 'string') continue;
    const key = headerItemKey(item);
    if (seen.has(key) || !exists(item)) continue;
    seen.add(key);
    items.push(item);
  }
  // Restore any field the stored layout is missing, in designed order.
  for (const field of HEADER_FIELDS) {
    const item: HeaderItem = { kind: 'field', field };
    if (!seen.has(headerItemKey(item)) && exists(item)) items.push(item);
  }
  return items;
}

/** Keys ("text:<id>", "image:<id>", ...) of blocks living in the header row. */
export function headerBlockKeys(p: PortfolioPageV1): Set<string> {
  return new Set(headerItems(p).filter((i) => i.kind !== 'field').map(headerItemKey));
}

/** True when this block lives in the header row, not the body. */
export function inHeader(p: PortfolioPageV1, kind: 'text' | MediaKind, id: string | undefined): boolean {
  return !!id && headerBlockKeys(p).has(`${kind}:${id}`);
}

/** Desktop span the person set for a header field, or undefined for the design's default. */
export const headerFieldWidth = (p: PortfolioPageV1, field: HeaderField): number | undefined =>
  toCols(p.header?.widths?.[field]);

/**
 * The level each section's heading is shown at (null when it has none). The page headline is the
 * H1, and a heading may go at most one level deeper than the heading before it, so a stored
 * level that would skip one (H2 straight to H4) is shown one level shallower. A heading set
 * to 'none' is hidden, so it is null here and does not deepen the chain for the headings after it.
 */
export function headingLevels(sections: Pick<PortfolioPageV1, 'sections'>['sections']): (2 | 3 | 4 | 5 | null)[] {
  let prev = 1;
  return sections.map((s) => {
    if (!s.heading || s.headingLevel === 'none') return null;
    // H5 is the small key-fact label. It sits outside the H2-H4 chain, so
    // it neither clamps nor deepens the headings around it.
    if (s.headingLevel === 5) return 5;
    const level = Math.min(s.headingLevel ?? 2, prev + 1) as 2 | 3 | 4;
    prev = level;
    return level;
  });
}

/** The deepest level this section's heading may use: one deeper than the heading before it. */
export function maxHeadingLevel(sections: Pick<PortfolioPageV1, 'sections'>['sections'], index: number): 2 | 3 | 4 {
  const before = headingLevels(sections.slice(0, index)).filter((l): l is 2 | 3 | 4 => l !== null && l !== 5);
  return Math.min(4, (before.at(-1) ?? 1) + 1) as 2 | 3 | 4;
}

const clampCols = (n: number) => Math.min(MAX_COLS, Math.max(MIN_COLS, Math.round(n)));

const WORDS: [RegExp, number][] = [
  [/\bthree[\s-]*quarters?\b/i, 9],
  [/\btwo[\s-]*thirds?\b/i, 8],
  [/\b(one[\s-]*)?quarter\b|\bone[\s-]*fourth\b/i, 3],
  [/\b(one[\s-]*)?third\b|\bthree[\s-]*columns?\b/i, 4],
  [/\bhalf\b|\btwo[\s-]*columns?\b|\bside[\s-]*by[\s-]*side\b/i, 6],
  [/\bfull\b|\bwhole\b|\bentire\b|\bwide\b/i, 12],
];

export type WidthParse =
  | { missing: true; value: null }
  | { missing: false; value: number; coerced: boolean }
  | { missing: false; value: null; coerced: true; original: string };

/**
 * Forgiving width parser. Accepts 1–12 columns (number or "6", "6 columns", "col-lg-6"),
 * fractions ("1/3", "5/12"), percentages ("33%", "75%"), decimals below 1 ("0.5"), the old
 * "full" / "half" / "third", and words ("two thirds", "a quarter", "side by side").
 * Unknown text gives value null so the caller can use the default and warn.
 */
export function parseWidth(raw: unknown): WidthParse {
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) return { missing: true, value: null };
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw >= 1 && raw <= 12) return { missing: false, value: raw, coerced: false };
    if (raw > 0 && raw < 1) return { missing: false, value: clampCols(raw * 12), coerced: true };
    if (raw > 12 && raw <= 100) return { missing: false, value: clampCols((raw / 100) * 12), coerced: true };
    return { missing: false, value: null, coerced: true, original: String(raw) };
  }
  const text = String(raw).trim();
  const lower = text.toLowerCase();
  if (LEGACY[lower]) return { missing: false, value: LEGACY[lower], coerced: lower !== 'full' && lower !== 'half' && lower !== 'third' };
  let m: RegExpExecArray | null;
  if ((m = /^(?:col(?:-[a-z]+)?-)?(\d{1,2})(?:\s*(?:\/\s*12|cols?|columns?))?$/i.exec(lower))) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return { missing: false, value: n, coerced: true };
  }
  if ((m = /(\d+)\s*\/\s*(\d+)/.exec(lower))) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (b > 0 && a > 0 && a <= b) return { missing: false, value: clampCols((a / b) * 12), coerced: true };
  }
  if ((m = /(\d+(?:\.\d+)?)\s*%/.exec(lower))) {
    const pct = Number(m[1]);
    if (pct > 0 && pct <= 100) return { missing: false, value: clampCols((pct / 100) * 12), coerced: true };
  }
  if ((m = /^0?\.(\d+)$/.exec(lower))) return { missing: false, value: clampCols(Number(lower) * 12), coerced: true };
  let best: { v: number; at: number } | null = null;
  for (const [re, v] of WORDS) {
    const w = re.exec(text);
    if (w && (best === null || w.index < best.at)) best = { v, at: w.index };
  }
  if (best) return { missing: false, value: best.v, coerced: true };
  return { missing: false, value: null, coerced: true, original: text };
}

/** Forgiving heading level: 2, 3, 4, "3", "h3", or "none". Undefined when absent, null when it is not one of those. */
export function parseHeadingLevel(raw: unknown): HeadingLevel | undefined | null {
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) return undefined;
  const t = String(raw).trim().toLowerCase();
  if (t === 'none') return 'none';
  const m = /^h?\s*([0-9])$/i.exec(t);
  const n = m ? Number(m[1]) : NaN;
  if (n === 6) return 5; // older replies used H6 for the key-fact label
  return HEADING_LEVELS.find((l) => l === n) ?? null;
}

/** Forgiving body style: "none", "normal", "lead" or "small" in any case. Undefined when absent, null when unknown. */
export function parseBodyStyle(raw: unknown): BodyStyle | undefined | null {
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) return undefined;
  const t = String(raw).trim().toLowerCase();
  return BODY_STYLES.find((s) => s === t) ?? null;
}

/** Forgiving yes/no (used for outline). */
export function parseBool(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (['true', 'yes', 'y', '1', 'on'].includes(s)) return true;
    if (['false', 'no', 'n', '0', 'off', ''].includes(s)) return false;
  }
  if (raw === 1) return true;
  if (raw === 0) return false;
  return null;
}

/**
 * The blocks to show, in order. `include` lets the renderer leave out images that have no file
 * and are optional, so they do not take up a column.
 */
export function pageBlocks(p: PortfolioPageV1, include: (im: ImageSlot, index: number) => boolean = () => true): Block[] {
  const out: Block[] = [];
  const lede = hasLede(p);
  // Blocks added into the header row live there, never in the body rows:
  // the header is its own section and body blocks do not wrap onto it.
  const headerKeys = headerBlockKeys(p);
  p.sections.forEach((s, i) => {
    // Images, files and videos attached to this section, in their shared
    // order (see mediaSeq), split around the section's text.
    const attached = (before: boolean): Block[] => {
      const found: { seq: number; block: Block }[] = [];
      (['image', 'file', 'video'] as MediaKind[]).forEach((kind) => {
        mediaList(p, kind).forEach((b, j) => {
          if (headerKeys.has(`${kind}:${b.id}`)) return;
          if (b.sectionIndex !== i || (b.beforeSection === true) !== before) return;
          if (kind === 'image' && !include(b as ImageSlot, j)) return;
          const block: Block = kind === 'image'
            ? { kind, imageIndex: j, width: mediaWidth(kind, b), breakBefore: b.breakBefore === true }
            : kind === 'file'
              ? { kind, fileIndex: j, width: mediaWidth(kind, b), breakBefore: b.breakBefore === true }
              : { kind, videoIndex: j, width: mediaWidth(kind, b), breakBefore: b.breakBefore === true };
          found.push({ seq: mediaSeq(kind, j, b), block });
        });
      });
      return found.sort((a, b) => a.seq - b.seq).map((x) => x.block);
    };
    out.push(...attached(true));
    if (!(i === 0 && lede) && !(s.id && headerKeys.has(`text:${s.id}`)))
      out.push({ kind: 'text', sectionIndex: i, width: sectionWidth(s), breakBefore: s.breakBefore === true });
    out.push(...attached(false));
  });
  return out;
}

/** The section a block sits on (its own, for text; its owner's, for media). */
export function blockSectionIndex(p: PortfolioPageV1, b: Block | BlockRef): number {
  if (b.kind === 'text') return b.sectionIndex;
  return mediaAt(p, b)?.sectionIndex ?? 0;
}

/**
 * Fill rows left to right: blocks share a row while their columns add up to 12 or less.
 * A block with a break starts a new row, even when it would fit.
 */
export function packRows(blocks: Block[]): Block[][] {
  const rows: Block[][] = [];
  let row: Block[] = [];
  let used = 0;
  const flush = () => { if (row.length) rows.push(row); row = []; used = 0; };
  for (const b of blocks) {
    if (b.breakBefore || used + b.width > 12) flush();
    row.push(b);
    used += b.width;
  }
  flush();
  return rows;
}

/** The blocks whose break changes nothing right now: without it they would still start a row. */
export function idleBreaks(blocks: Block[]): Set<Block> {
  const idle = new Set<Block>();
  blocks.forEach((b, i) => {
    if (!b.breakBefore) return;
    const without = blocks.map((x, j) => (j === i ? { ...x, breakBefore: false } : x));
    if (packRows(without).some((row) => row[0] === without[i])) idle.add(b);
  });
  return idle;
}

/**
 * Key facts as ordinary quarter-width text blocks: an H5 label over plain
 * text. They move, resize, and edit like any other block. Ids come from the
 * label so an AI revise that repeats the facts matches the same blocks.
 */
export function factSections(
  facts: { label: string; value: string; handAdded?: boolean }[],
  taken: Set<string>,
): PortfolioPageV1['sections'] {
  return facts.map((f) => {
    const base = `fact-${f.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fact'}`;
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return {
      id, heading: f.label.trim(), body: f.value.trim(), width: 3, headingLevel: 5 as const,
      ...(f.handAdded ? { handAdded: true } : {}),
    };
  });
}

/** Where fact blocks go: right after the intro, before the story sections. */
export const factInsertAt = (sections: PortfolioPageV1['sections']): number =>
  sections[0]?.heading === null ? 1 : 0;
