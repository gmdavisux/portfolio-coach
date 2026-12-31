// Pure edit operations on a page's validated content. Each returns a NEW page, or the same page
// plus an error message when the change is not allowed. The UI applies the result and saves it.
import { blockSectionIndex, defaultHeaderItems, hasLede, headerItemKey, headerItems, maxHeadingLevel, mediaAt, mediaIndex, mediaList, mediaRef, nextMediaSeq, pageBlocks, type MediaKind } from './blocks.ts';
import { VIDEO_URL_ERROR, extOf, fileTooLarge, fileTooLargeMessage, parseVideoUrl } from './file-video.ts';
import type { BlockRef } from './blocks.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type FileBlock, type HeaderField, type HeaderItem, type HeadingLevel, type PageType, type ImageCrop, type PortfolioPageV1, type Removal, type VideoBlock, type Width } from './types.ts';

export interface EditResult {
  page: PortfolioPageV1;
  error?: string;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The placeholder web address a blank page starts with ("untitled", "untitled-2", ...). */
const PLACEHOLDER_SLUG_RE = /^untitled(-\d+)?$/;
const clone = (p: PortfolioPageV1): PortfolioPageV1 => structuredClone(p);
const norm = (s: string) => s.replace(/\r\n?/g, '\n');

/** A title as a web address: lowercase, non-alphanumeric runs become one hyphen, ends trimmed. */
export function toKebabSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * When a page's title changes, the menu label and the web address follow it,
 * but only while they are still at their placeholder/default state. The menu
 * label follows while it still matches the old title, so once the person sets
 * a menu label of their own it stops following. The web address follows while
 * it is still the "untitled" placeholder, so a published link never breaks;
 * Home keeps "index". page.title is already the NEW title; oldTitle is the
 * title before this edit. Returns a new page.
 */
export function syncTitleFollowers(page: PortfolioPageV1, oldTitle: string, opts: { takenSlugs?: string[] } = {}): PortfolioPageV1 {
  const p = clone(page);
  const newTitle = p.title;
  if (p.navLabel === oldTitle) p.navLabel = newTitle;
  if (p.pageType !== 'home' && PLACEHOLDER_SLUG_RE.test(p.slug)) {
    const base = toKebabSlug(newTitle);
    const reserved = ['images', 'assets', 'work'].includes(base) && p.pageType !== 'caseStudy';
    if (base && SLUG_RE.test(base) && base !== 'index' && !reserved) {
      const taken = new Set(opts.takenSlugs ?? []);
      taken.delete(p.slug); // the page's own address is not a collision
      let slug = base;
      let n = 1;
      while (taken.has(slug)) { n += 1; slug = `${base}-${n}`; }
      p.slug = slug;
    }
  }
  return p;
}

export function setBlockWidth(page: PortfolioPageV1, ref: BlockRef, width: Width): EditResult {
  if (!Number.isInteger(width) || width < 1 || width > 12) return { page, error: 'Width must be 1 to 12 columns.' };
  const p = clone(page);
  if (ref.kind === 'text') {
    if (!p.sections[ref.sectionIndex]) return { page, error: 'No such section.' };
    p.sections[ref.sectionIndex].width = width;
  } else {
    const b = mediaAt(p, ref);
    if (!b) return { page, error: `No such ${ref.kind}.` };
    b.width = width;
  }
  return { page: p };
}

/**
 * Start a new row at this block (on), or stop forcing one (off). Stored only when on.
 * The intro under the headline is not part of the rows, so it cannot have one.
 */
export function setBlockBreak(page: PortfolioPageV1, ref: BlockRef, on: boolean): EditResult {
  const p = clone(page);
  if (ref.kind === 'text') {
    if (!p.sections[ref.sectionIndex]) return { page, error: 'No such section.' };
    if (isLedeSection(page, ref.sectionIndex)) return { page, error: 'The intro at the top of the page is not part of the rows.' };
    if (on) p.sections[ref.sectionIndex].breakBefore = true;
    else delete p.sections[ref.sectionIndex].breakBefore;
  } else {
    const b = mediaAt(p, ref);
    if (!b) return { page, error: `No such ${ref.kind}.` };
    if (on) b.breakBefore = true;
    else delete b.breakBefore;
  }
  return { page: p };
}

export function setSectionField(page: PortfolioPageV1, index: number, field: 'heading' | 'body', value: string): EditResult {
  const s = page.sections[index];
  if (!s) return { page, error: 'No such section.' };
  const v = norm(value).trim();
  if (field === 'body' && !v) return { page, error: 'The text cannot be empty.' };
  if (field === 'heading' && !v && index === 0 && s.heading !== null) return { page, error: 'The first heading cannot be empty.' };
  const p = clone(page);
  if (field === 'body') p.sections[index].body = v;
  else p.sections[index].heading = v || null;
  return { page: p };
}

/**
 * Heading level for a section's heading. H2 (the default) is omitted from the data.
 * 'none' hides the heading; its words stay, so picking a level brings it back. A level
 * can be set on a heading whose words are empty (a block added by hand, or one whose
 * heading was cleared), so the empty field shows for typing. The intro has no heading.
 */
export function setHeadingLevel(page: PortfolioPageV1, index: number, level: HeadingLevel): EditResult {
  const s = page.sections[index];
  if (!s) return { page, error: 'No such section.' };
  if (level !== 'none' && !HEADING_LEVELS.includes(level)) return { page, error: 'Heading level must be H2, H3, H4 or H5.' };
  if (isLedeSection(page, index)) return { page, error: 'The intro at the top of the page has no heading.' };
  const p = clone(page);
  if (level === 'none') p.sections[index].headingLevel = 'none';
  else if (level === 2) delete p.sections[index].headingLevel;
  else if (level === 5) p.sections[index].headingLevel = 5;
  else {
    const max = maxHeadingLevel(page.sections, index);
    if (level > max) return { page, error: `The heading before this one is H${max - 1}, so this can be H${max} at most. Headings go one level deeper at a time.` };
    p.sections[index].headingLevel = level;
  }
  return { page: p };
}

/**
 * Body text style for a text block. Normal (the default) is omitted from the data.
 * 'none' hides the body text; its words stay, so picking a style brings it back.
 */
export function setBodyStyle(page: PortfolioPageV1, index: number, style: BodyStyle): EditResult {
  if (!page.sections[index]) return { page, error: 'No such section.' };
  if (!BODY_STYLES.includes(style)) return { page, error: 'Body style must be Hide, Normal, Lead or Small.' };
  if (isLedeSection(page, index)) return { page, error: 'The intro at the top of the page has its own style.' };
  const p = clone(page);
  if (style === 'normal') delete p.sections[index].bodyStyle;
  else p.sections[index].bodyStyle = style;
  return { page: p };
}

/** Set or clear this image's hand crop. Full-image crops are stored as none. */
export function setImageCrop(page: PortfolioPageV1, index: number, crop: ImageCrop | undefined): EditResult {
  if (!page.images[index]) return { page, error: 'No such image.' };
  const p = clone(page);
  if (crop) p.images[index].crop = crop; else delete p.images[index].crop;
  return { page: p };
}

/** Turn the thin border on this image on or off. On is the default, so the field is omitted. */
export function setImageOutline(page: PortfolioPageV1, index: number, on: boolean): EditResult {
  if (!page.images[index]) return { page, error: 'No such image.' };
  const p = clone(page);
  if (on) delete p.images[index].outline;
  else p.images[index].outline = false;
  return { page: p };
}

export function setImageField(page: PortfolioPageV1, index: number, field: 'alt' | 'suggestedShot' | 'description' | 'caption', value: string): EditResult {
  if (!page.images[index]) return { page, error: 'No such image.' };
  const v = norm(value).trim();
  if (field !== 'description' && field !== 'caption' && !v) return { page, error: field === 'alt' ? 'Alt text cannot be empty.' : 'The suggested shot cannot be empty.' };
  const p = clone(page);
  if (field === 'description' || field === 'caption') {
    if (v) p.images[index][field] = v;
    else delete p.images[index][field];
  } else p.images[index][field] = v;
  return { page: p };
}

/** Caption under a file card or a video. Empty clears it. */
export function setMediaCaption(page: PortfolioPageV1, kind: 'file' | 'video', index: number, value: string): EditResult {
  const list = kind === 'file' ? page.files : page.videos;
  if (!list?.[index]) return { page, error: `No such ${kind}.` };
  const v = norm(value).trim();
  const p = clone(page);
  const b = (kind === 'file' ? p.files! : p.videos!)[index];
  if (v) b.caption = v; else delete b.caption;
  return { page: p };
}

/**
 * Point a file block at a picked file (or clear it back to the placeholder
 * with null, keeping the frame and caption). A file over the limit is
 * refused plainly and nothing changes.
 */
export function setFileMeta(
  page: PortfolioPageV1, index: number,
  meta: { name: string; size: number } | null,
): EditResult {
  if (!page.files?.[index]) return { page, error: 'No such file.' };
  if (meta && fileTooLarge(meta.size)) return { page, error: fileTooLargeMessage(meta.name, meta.size) };
  const p = clone(page);
  const b = p.files![index];
  if (meta) { b.name = meta.name; b.ext = extOf(meta.name); b.size = meta.size; }
  else { b.name = ''; b.ext = ''; b.size = 0; }
  return { page: p };
}

/**
 * Point a video block at a pasted YouTube/Vimeo address (or clear it with
 * an empty string, keeping the frame, cover and caption). An address that
 * is not an embeddable video is refused plainly and nothing changes.
 */
export function setVideoUrl(page: PortfolioPageV1, index: number, url: string): EditResult {
  if (!page.videos?.[index]) return { page, error: 'No such video.' };
  const text = url.trim();
  const parsed = text ? parseVideoUrl(text) : null;
  if (text && !parsed) return { page, error: VIDEO_URL_ERROR };
  const p = clone(page);
  const b = p.videos![index];
  if (!parsed) { b.url = ''; b.videoId = ''; delete b.hash; }
  else {
    b.url = text; b.provider = parsed.provider; b.videoId = parsed.videoId;
    if (parsed.hash) b.hash = parsed.hash; else delete b.hash;
  }
  return { page: p };
}

export function setPageField(
  page: PortfolioPageV1,
  field: 'title' | 'subtitle' | 'metaDescription' | 'navLabel' | 'slug' | 'includeInNav',
  value: string | boolean,
  opts: { takenSlugs?: string[] } = {},
): EditResult {
  const p = clone(page);
  if (field === 'includeInNav') {
    p.includeInNav = !!value;
    return { page: p };
  }
  const v = String(value).replace(/\s+/g, ' ').trim();
  if (field === 'subtitle') {
    if (v) p.subtitle = v;
    else delete p.subtitle;
    return { page: p };
  }
  if (!v) return { page, error: 'This cannot be empty.' };
  if (field === 'slug') {
    if (!SLUG_RE.test(v)) return { page, error: 'Use lowercase words joined by hyphens, like "pocket-loop".' };
    if (page.pageType === 'home' && v !== 'index') return { page, error: 'The Home page slug must stay "index".' };
    if (page.pageType !== 'home' && v === 'index') return { page, error: 'Only the Home page may use "index".' };
    if (['images', 'assets', 'work'].includes(v) && page.pageType !== 'caseStudy') return { page, error: `"${v}" is reserved.` };
    if (opts.takenSlugs?.includes(v)) return { page, error: `Another page already uses "${v}".` };
  }
  if (field === 'title') {
    const oldTitle = page.title;
    p.title = v;
    return { page: syncTitleFollowers(p, oldTitle, opts) };
  }
  p[field] = v;
  return { page: p };
}

/** True when the first section is shown as the intro in the hero band (so it has no width). */
export const isLedeSection = (p: PortfolioPageV1, index: number): boolean => index === 0 && hasLede(p);

/** A fresh section id ("sec-" plus a short random tag) not in this set. */
export function newSectionId(used: Set<string | undefined>): string {
  let id = '';
  do { id = `sec-${Math.random().toString(36).slice(2, 8)}`; } while (used.has(id));
  return id;
}

/** An id the AI would never write for a section: "sec-" plus a short random tag, unused on this page. */
export function nextSectionId(page: PortfolioPageV1): string {
  return newSectionId(new Set(page.sections.map((s) => s.id)));
}

/** Whether this text block can move one step up or down. The intro stays put, and nothing moves above it. */
export function canMoveSection(page: PortfolioPageV1, index: number, direction: 'up' | 'down'): boolean {
  if (!page.sections[index]) return false;
  if (direction === 'up') {
    if (index === 0) return false;
    if (index === 1 && hasLede(page)) return false;
    return true;
  }
  if (index >= page.sections.length - 1) return false;
  if (isLedeSection(page, index)) return false;
  return true;
}

export interface MoveResult {
  page: PortfolioPageV1;
  /** Section index the block moved to. */
  index: number;
  /** Where a hand-edit path (or conflict path) points after the move; never null, a move removes nothing. */
  mapPath: (path: string) => string | null;
  error?: string;
}

/**
 * Move a text block one step up or down. The section (heading and body)
 * moves; images attached to it move with it, since their sectionIndex is
 * remapped. The intro (section 0 with no heading) cannot move, and no
 * section can move above it. Hand-edit paths are swapped with the block,
 * so edits stay on the right section.
 */
export function moveSection(page: PortfolioPageV1, index: number, direction: 'up' | 'down'): MoveResult {
  const s = page.sections[index];
  if (!s) return { page, index, error: 'No such text block.', mapPath: (path) => path };
  if (!canMoveSection(page, index, direction)) {
    const error = isLedeSection(page, index)
      ? 'The intro at the top of the page stays where it is.'
      : direction === 'up'
        ? (index === 0 ? 'This block is already at the top.' : 'Nothing can move above the intro.')
        : 'This block is already at the bottom.';
    return { page, index, error, mapPath: (path) => path };
  }
  const target = direction === 'up' ? index - 1 : index + 1;
  const p = clone(page);
  [p.sections[index], p.sections[target]] = [p.sections[target], p.sections[index]];
  for (const kind of ['image', 'file', 'video'] as MediaKind[]) {
    for (const b of mediaList(p, kind)) {
      if (b.sectionIndex === index) b.sectionIndex = target;
      else if (b.sectionIndex === target) b.sectionIndex = index;
    }
  }
  return {
    page: p,
    index: target,
    mapPath: (path) => {
      const m = /^sections\.(\d+)\.(.+)$/.exec(path);
      if (!m) return path;
      const n = Number(m[1]);
      if (n === index) return `sections.${target}.${m[2]}`;
      if (n === target) return `sections.${index}.${m[2]}`;
      return path;
    },
  };
}

export interface MoveBlockResult {
  page: PortfolioPageV1;
  /** Where the dragged block ended up, for refocusing it after a redraw. */
  ref: BlockRef;
  mapPath: (path: string) => string | null;
  error?: string;
}

/**
 * Move a block (text or image) to just before or after another block, or to
 * the end of the page. This is the drag-and-drop move; moveSection above is
 * the one-step Options move.
 *
 * The saved order is derived (a section's text, then its images), so a drop
 * lands on the nearest spot that order can express:
 * - A text block moves its whole section; photos attached to it move along.
 *   Dropping it before a photo puts it before that photo's section, and
 *   dropping it after a photo puts it after that whole section.
 * - An image moves by attaching to the section its drop spot belongs to,
 *   ordered among that section's images. Dropping it before a text block
 *   attaches it to the section above, at the end, which renders it right
 *   before that text block.
 * The intro is not a block and cannot be a drop target, so nothing can move
 * above it. Hand-edit paths follow the moved section; image paths use the
 * image id, so they never change.
 */
export function moveBlock(
  page: PortfolioPageV1,
  ref: BlockRef,
  target: BlockRef | 'end',
  position: 'before' | 'after' = 'before',
): MoveBlockResult {
  const same = (a: BlockRef, b: BlockRef) => a.kind === b.kind
    && (a.kind === 'text' ? a.sectionIndex === (b as { sectionIndex: number }).sectionIndex
      : mediaIndex(a) === mediaIndex(b as Exclude<BlockRef, { kind: 'text' }>));
  const blocks = pageBlocks(page);
  if (!blocks.some((b) => same(b, ref))) {
    return { page, ref, error: 'That block cannot move.', mapPath: (path) => path };
  }
  if (target !== 'end') {
    if (!blocks.some((b) => same(b, target))) {
      return { page, ref, error: 'That spot is not on the page.', mapPath: (path) => path };
    }
    if (same(ref, target)) return { page, ref, mapPath: (path) => path };
  }
  const p = clone(page);

  if (ref.kind === 'text') {
    const from = ref.sectionIndex;
    // Section index to insert before, in the list with the dragged section removed.
    let insertAt: number;
    if (target === 'end') insertAt = p.sections.length;
    else if (target.kind === 'text') insertAt = target.sectionIndex + (position === 'after' ? 1 : 0);
    else {
      const owner = blockSectionIndex(p, target);
      insertAt = position === 'after' ? owner + 1 : owner;
    }
    if (insertAt > from) insertAt -= 1;
    insertAt = Math.max(hasLede(p) ? 1 : 0, Math.min(insertAt, p.sections.length - 1));
    if (insertAt === from) return { page, ref, mapPath: (path) => path };
    const [moved] = p.sections.splice(from, 1);
    p.sections.splice(insertAt, 0, moved);
    // Old section index -> new section index: the permutation is a rotation
    // between from and insertAt. Used for image owners and hand-edit paths.
    const remap = new Map<number, number>();
    page.sections.forEach((_, i) => {
      let n = i;
      if (i === from) n = insertAt;
      else if (from < insertAt && i > from && i <= insertAt) n = i - 1;
      else if (insertAt < from && i >= insertAt && i < from) n = i + 1;
      remap.set(i, n);
    });
    for (const kind of ['image', 'file', 'video'] as MediaKind[])
      for (const b of mediaList(p, kind)) b.sectionIndex = remap.get(b.sectionIndex) ?? b.sectionIndex;
    return {
      page: p,
      ref: { kind: 'text', sectionIndex: insertAt },
      mapPath: (path) => {
        const m = /^sections\.(\d+)\.(.+)$/.exec(path);
        if (!m) return path;
        const n = remap.get(Number(m[1]));
        return n === undefined ? path : `sections.${n}.${m[2]}`;
      },
    };
  }

  // Media (image, file or video): choose the owning section and the spot
  // among its media. The block keeps the list spot the old image move gave
  // it; the shared seq is then renumbered in rendered order with the moved
  // block at its drop spot, so files and videos interleave with images
  // exactly as dropped.
  const kind = ref.kind;
  const fromIndex = mediaIndex(ref);
  // The target's id, captured before the splice shifts same-kind indexes.
  const targetId = target !== 'end' && target.kind !== 'text' ? mediaAt(p, target)?.id : undefined;
  const list = mediaList(p, kind);
  let owner: number;
  let beforeAt: number | null; // index in this kind's list to insert before; null = end of owner's
  if (target === 'end') { owner = p.sections.length - 1; beforeAt = null; }
  else if (target.kind !== 'text') {
    owner = blockSectionIndex(p, target);
    beforeAt = target.kind === kind
      ? mediaIndex(target) + (position === 'after' ? 1 : 0)
      : null;
  } else if (position === 'after') {
    owner = target.sectionIndex;
    const first = list.findIndex((b, j) => j !== fromIndex && b.sectionIndex === owner);
    beforeAt = first === -1 ? null : first;
  } else {
    owner = target.sectionIndex;
    beforeAt = null;
  }
  if (!p.sections[owner]) return { page, ref, error: 'That spot is not on the page.', mapPath: (path) => path };
  const [moved] = list.splice(fromIndex, 1);
  moved.sectionIndex = owner;
  if (target !== 'end' && target.kind === 'text' && position === 'before') moved.beforeSection = true;
  else if (target !== 'end' && target.kind !== 'text' && mediaAt(p, target)?.beforeSection === true)
    moved.beforeSection = true;
  else delete moved.beforeSection;
  let at: number;
  if (beforeAt === null) {
    at = list.length;
    for (let j = list.length - 1; j >= 0; j--) {
      if (list[j].sectionIndex === owner) { at = j + 1; break; }
    }
  } else {
    at = beforeAt > fromIndex ? beforeAt - 1 : beforeAt;
    at = Math.max(0, Math.min(at, list.length));
  }
  list.splice(at, 0, moved);
  const movedRef = mediaRef(kind, at);
  const isMoved = (b: { kind: string }) => b.kind === kind
    && mediaIndex(b as Exclude<BlockRef, { kind: 'text' }>) === at;
  const without = pageBlocks(p).filter((b) => b.kind !== 'text' && !isMoved(b));
  let insertPos = without.length;
  if (target !== 'end' && target.kind === 'text') {
    const side = without.map((b, i) => ({ b, i })).filter(({ b }) =>
      blockSectionIndex(p, b) === target.sectionIndex
      && (mediaAt(p, b as Exclude<BlockRef, { kind: 'text' }>)?.beforeSection === true) === (position === 'before'));
    if (position === 'after') insertPos = side.length ? side[0].i : without.length;
    else insertPos = side.length ? side[side.length - 1].i + 1
      : without.findIndex((b) => blockSectionIndex(p, b) >= target.sectionIndex);
    if (insertPos < 0) insertPos = without.length;
  } else if (target !== 'end') {
    const ti = without.findIndex((b) => b.kind === target.kind
      && mediaAt(p, b as Exclude<BlockRef, { kind: 'text' }>)?.id === targetId);
    if (ti >= 0) insertPos = position === 'before' ? ti : ti + 1;
  }
  [...without.slice(0, insertPos), movedRef, ...without.slice(insertPos)]
    .forEach((b, i) => { const blk = mediaAt(p, b as Exclude<BlockRef, { kind: 'text' }>); if (blk) blk.seq = i; });
  return { page: p, ref: movedRef, mapPath: (path) => path };
}

// ---------- adding blocks by hand (the preview's insert zones) ----------

export interface InsertResult {
  page: PortfolioPageV1;
  /** Section index the new block was inserted at. */
  index: number;
  /** Where a hand-edit path (or conflict path) points after the insert; never null, insertion removes nothing. */
  mapPath: (path: string) => string | null;
  error?: string;
}

const clampIndex = (at: number, len: number): number => Math.max(0, Math.min(at, len));

/**
 * Insert a blank text block at this section index. The heading is '' (empty,
 * not null) so a first block never becomes the intro; the body is empty and
 * shows a placeholder until the user types. Images on the inserted section
 * or after it move down one, and hand-edit paths renumber with them.
 * The new section is marked handAdded so a revised AI reply cannot drop it.
 * If inserting at index 0 and the page has an intro, the block is inserted
 * after the intro (at index 1) instead.
 */
export function insertSection(page: PortfolioPageV1, at: number): InsertResult {
  const p = clone(page);
  let index = clampIndex(at, p.sections.length);
  if (index === 0 && isLedeSection(p, 0)) {
    index = 1;
  }
  p.sections.splice(index, 0, { id: nextSectionId(p), heading: '', body: '', handAdded: true });
  for (const kind of ['image', 'file', 'video'] as MediaKind[])
    for (const b of mediaList(p, kind)) if (b.sectionIndex >= index) b.sectionIndex += 1;
  return {
    page: p,
    index,
    mapPath: (path) => {
      const m = /^sections\.(\d+)\.(.+)$/.exec(path);
      if (!m) return path;
      const n = Number(m[1]);
      return n >= index ? `sections.${n + 1}.${m[2]}` : path;
    },
  };
}

export interface InsertImageResult {
  page: PortfolioPageV1;
  /** Index of the new image in page.images. */
  imageIndex: number;
  /** Id of the new image (unique on the page, never an AI id). */
  imageId: string;
  /** Section the image attached to. */
  sectionIndex: number;
  /** True when the page had no sections, so a blank one was made for the image to sit on. */
  createdSection: boolean;
  /** Where a hand-edit path points after the insert; never null, insertion removes nothing. */
  mapPath: (path: string) => string | null;
  error?: string;
}

/** An id the AI would never write: a prefix plus a short random tag, unused
 *  among every media block on this page (ids key the stored bytes, so an
 *  image, a file and a video cover must never share one). */
function nextMediaId(page: PortfolioPageV1, prefix: string): string {
  const used = new Set<string>();
  for (const kind of ['image', 'file', 'video'] as MediaKind[])
    for (const b of mediaList(page, kind)) { used.add(b.id); used.add(`${b.id}-cover`); }
  let id = '';
  do { id = `${prefix}-${Math.random().toString(36).slice(2, 8)}`; } while (used.has(id) || used.has(`${id}-cover`));
  return id;
}

/**
 * Add an image spot to the section above the insert point (the one just
 * before it, or the first section when the zone is at the very top). No new
 * section is made, unless the page has none at all: then a blank text block
 * is made first, so the image has a section to sit on. The spot is not
 * optional, so the preview shows the "Image needed" placeholder until a
 * photo is uploaded. Marked handAdded so a revised AI reply cannot drop it.
 */
export function insertImage(page: PortfolioPageV1, at: number): InsertImageResult {
  const p = clone(page);
  let createdSection = false;
  if (p.sections.length === 0) {
    p.sections.push({ id: nextSectionId(p), heading: '', body: '', handAdded: true });
    createdSection = true;
  }
  const sectionIndex = createdSection ? 0 : clampIndex(at - 1, p.sections.length - 1);
  const imageId = nextMediaId(p, 'added');
  p.images.push({
    id: imageId,
    suggestedShot: 'Add a photo',
    purpose: 'inline',
    width: 12,
    alt: 'Photo',
    sectionIndex,
    optional: false,
    seq: nextMediaSeq(p),
    handAdded: true,
  });
  return {
    page: p,
    imageIndex: p.images.length - 1,
    imageId,
    sectionIndex,
    createdSection,
    mapPath: (path) => path,
  };
}

export interface InsertMediaResult {
  page: PortfolioPageV1;
  /** Index of the new block in page.files or page.videos. */
  index: number;
  id: string;
  sectionIndex: number;
  createdSection: boolean;
  mapPath: (path: string) => string | null;
  error?: string;
}

/** The section a hand-added media block attaches to, making a blank one
 *  first when the page has none (the insertImage rule, shared). */
function mediaHome(p: PortfolioPageV1, at: number): { sectionIndex: number; createdSection: boolean } {
  if (p.sections.length === 0) {
    p.sections.push({ id: nextSectionId(p), heading: '', body: '', handAdded: true });
    return { sectionIndex: 0, createdSection: true };
  }
  return { sectionIndex: clampIndex(at - 1, p.sections.length - 1), createdSection: false };
}

/**
 * Add a download card to the section above the insert point, like an image.
 * It starts empty ("File needed") until a file is picked in its panel.
 * Marked handAdded so a revised AI reply cannot drop it.
 */
export function insertFile(page: PortfolioPageV1, at: number): InsertMediaResult {
  const p = clone(page);
  const { sectionIndex, createdSection } = mediaHome(p, at);
  const block: FileBlock = {
    id: nextMediaId(p, 'file'), name: '', ext: '', size: 0, width: 12,
    sectionIndex, seq: nextMediaSeq(p), handAdded: true,
  };
  p.files = [...(p.files ?? []), block];
  return { page: p, index: p.files.length - 1, id: block.id, sectionIndex, createdSection, mapPath: (path) => path };
}

/**
 * Add a click-to-play video to the section above the insert point. It
 * starts empty until a YouTube/Vimeo address is pasted in its panel.
 * Marked handAdded so a revised AI reply cannot drop it.
 */
export function insertVideo(page: PortfolioPageV1, at: number): InsertMediaResult {
  const p = clone(page);
  const { sectionIndex, createdSection } = mediaHome(p, at);
  const block: VideoBlock = {
    id: nextMediaId(p, 'video'), provider: 'youtube', videoId: '', url: '', width: 12,
    sectionIndex, seq: nextMediaSeq(p), handAdded: true,
  };
  p.videos = [...(p.videos ?? []), block];
  return { page: p, index: p.videos.length - 1, id: block.id, sectionIndex, createdSection, mapPath: (path) => path };
}

// ---------- the header section ----------

/** Materialize the header layout on a cloned page, starting from the designed order. */
function ensureHeader(p: PortfolioPageV1): NonNullable<PortfolioPageV1['header']> {
  if (!p.header) p.header = { items: defaultHeaderItems(p) };
  else p.header = { ...p.header, items: headerItems(p) };
  return p.header;
}

/** Desktop column span for a header field, like a block width. */
export function setHeaderFieldWidth(page: PortfolioPageV1, field: HeaderField, width: Width): EditResult {
  if (!Number.isInteger(width) || width < 1 || width > 12) return { page, error: 'Width must be 1 to 12 columns.' };
  const p = clone(page);
  const header = ensureHeader(p);
  header.widths = { ...header.widths, [field]: width };
  return { page: p };
}

export interface InsertHeaderResult {
  page: PortfolioPageV1;
  /** The new header item's key, e.g. "image:added-x1". */
  key: string;
  /** Index of the new block in its list (sections / images / files / videos). */
  index: number;
  id: string;
  error?: string;
}

/**
 * Add a block into the header row, after the item at `afterKey` (or at the
 * end). The block is handAdded and starts half width, so it can sit beside
 * a headline the person narrows; its content lives with the other blocks
 * and the header layout references it by id.
 */
export function insertHeaderBlock(
  page: PortfolioPageV1, kind: 'text' | MediaKind, afterKey?: string,
): InsertHeaderResult {
  const p = clone(page);
  if (p.sections.length === 0) p.sections.push({ id: nextSectionId(p), heading: '', body: '', handAdded: true });
  const header = ensureHeader(p);
  let id: string;
  let index: number;
  if (kind === 'text') {
    id = nextSectionId(p);
    p.sections.push({ id, heading: '', body: '', width: 6, handAdded: true });
    index = p.sections.length - 1;
  } else if (kind === 'image') {
    id = nextMediaId(p, 'added');
    p.images.push({
      id, suggestedShot: 'Add a photo', purpose: 'inline', width: 6, alt: 'Photo',
      sectionIndex: 0, optional: false, seq: nextMediaSeq(p), handAdded: true,
    });
    index = p.images.length - 1;
  } else if (kind === 'file') {
    id = nextMediaId(p, 'file');
    p.files = [...(p.files ?? []), {
      id, name: '', ext: '', size: 0, width: 6, sectionIndex: 0, seq: nextMediaSeq(p), handAdded: true,
    }];
    index = p.files.length - 1;
  } else {
    id = nextMediaId(p, 'video');
    p.videos = [...(p.videos ?? []), {
      id, provider: 'youtube', videoId: '', url: '', width: 6, sectionIndex: 0, seq: nextMediaSeq(p), handAdded: true,
    }];
    index = p.videos.length - 1;
  }
  const item: HeaderItem = { kind, id };
  const at = afterKey ? header.items.findIndex((i) => headerItemKey(i) === afterKey) : -1;
  header.items.splice(at >= 0 ? at + 1 : header.items.length, 0, item);
  return { page: p, key: headerItemKey(item), index, id };
}

/**
 * Move a header item before or after another header item. Fields move
 * within the header only; they never leave it, so the headline stays the
 * h1 and the intro keeps its role.
 */
export function moveHeaderItem(
  page: PortfolioPageV1, key: string, targetKey: string, position: 'before' | 'after' = 'before',
): EditResult {
  if (key === targetKey) return { page };
  const p = clone(page);
  const header = ensureHeader(p);
  const from = header.items.findIndex((i) => headerItemKey(i) === key);
  const to = header.items.findIndex((i) => headerItemKey(i) === targetKey);
  if (from < 0 || to < 0) return { page, error: 'That spot is not in the header.' };
  const [moved] = header.items.splice(from, 1);
  const at = header.items.findIndex((i) => headerItemKey(i) === targetKey) + (position === 'after' ? 1 : 0);
  header.items.splice(at, 0, moved);
  return { page: p };
}

/** Move a body block into the header row, before or after a header item. */
export function moveBlockIntoHeader(
  page: PortfolioPageV1, ref: BlockRef, targetKey: string, position: 'before' | 'after' = 'after',
): EditResult {
  const p = clone(page);
  const header = ensureHeader(p);
  let item: HeaderItem;
  if (ref.kind === 'text') {
    const s = p.sections[ref.sectionIndex];
    if (!s) return { page, error: 'No such section.' };
    if (isLedeSection(p, ref.sectionIndex)) return { page, error: 'The intro is already in the header.' };
    if (!s.id) s.id = nextSectionId(p);
    item = { kind: 'text', id: s.id };
  } else {
    const b = mediaAt(p, ref);
    if (!b) return { page, error: `No such ${ref.kind}.` };
    item = { kind: ref.kind, id: b.id };
  }
  if (header.items.some((i) => headerItemKey(i) === headerItemKey(item))) return { page };
  const at = header.items.findIndex((i) => headerItemKey(i) === targetKey);
  header.items.splice(at >= 0 ? at + (position === 'after' ? 1 : 0) : header.items.length, 0, item);
  return { page: p };
}

/**
 * Move an added header block back to the body. It rejoins the body rows
 * where its content sits (a text block at its section spot, media on its
 * section). Header fields cannot leave.
 */
export function moveHeaderBlockOut(page: PortfolioPageV1, key: string): EditResult {
  const p = clone(page);
  const header = ensureHeader(p);
  const at = header.items.findIndex((i) => headerItemKey(i) === key);
  if (at < 0) return { page, error: 'That block is not in the header.' };
  if (header.items[at].kind === 'field') return { page, error: 'The headline, subtitle, and intro stay in the header.' };
  header.items.splice(at, 1);
  return { page: p };
}

/**
 * A page with no copy yet, built by hand instead of by the AI. The preview
 * shows its header and one insert zone, so the user adds blocks directly.
 * The slug is made unique among the slugs already in use.
 */
/**
 * An empty page to start from by hand. The title defaults to "Untitled"; pass one (for
 * example the project name from the answers, or "New case study") when the page is being
 * created for a draft that already has a name, so the preview header stays the same
 * before and after the first block is added.
 */
export function blankPage(pageType: PageType, takenSlugs: string[] = [], title?: string): PortfolioPageV1 {
  const taken = new Set(takenSlugs);
  let slug = 'untitled';
  let suffix = 0;
  while (taken.has(slug)) { suffix += 1; slug = `untitled-${suffix + 1}`; }
  const name = title?.trim() || (suffix === 0 ? 'Untitled' : `Untitled ${suffix + 1}`);
  return {
    schemaVersion: 1,
    pageType,
    slug,
    title: name,
    metaDescription: '',
    navLabel: name,
    includeInNav: true,
    sections: [],
    images: [],
    openQuestions: [],
    assumptions: [],
    facts: [],
  };
}
