// Pure edit operations on a page's validated content. Each returns a NEW page, or the same page
// plus an error message when the change is not allowed. The UI applies the result and saves it.
import { hasLede, maxHeadingLevel, pageBlocks } from './blocks.ts';
import type { BlockRef } from './blocks.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type HeadingLevel, type PageType, type PortfolioPageV1, type Removal, type Width } from './types.ts';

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
    if (!p.images[ref.imageIndex]) return { page, error: 'No such image.' };
    p.images[ref.imageIndex].width = width;
  }
  return { page: p };
}

/**
 * Start a new row at this block (on), or stop forcing one (off). Stored only when on.
 * The intro under the headline and hero images are not part of the rows, so they cannot have one.
 */
export function setBlockBreak(page: PortfolioPageV1, ref: BlockRef, on: boolean): EditResult {
  const p = clone(page);
  if (ref.kind === 'text') {
    if (!p.sections[ref.sectionIndex]) return { page, error: 'No such section.' };
    if (isLedeSection(page, ref.sectionIndex)) return { page, error: 'The intro at the top of the page is not part of the rows.' };
    if (on) p.sections[ref.sectionIndex].breakBefore = true;
    else delete p.sections[ref.sectionIndex].breakBefore;
  } else {
    const im = p.images[ref.imageIndex];
    if (!im) return { page, error: 'No such image.' };
    if (im.purpose === 'hero') return { page, error: 'A hero image always sits at the top of the page.' };
    if (on) im.breakBefore = true;
    else delete im.breakBefore;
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
  if (level !== 'none' && !HEADING_LEVELS.includes(level)) return { page, error: 'Heading level must be H2, H3 or H4.' };
  if (isLedeSection(page, index)) return { page, error: 'The intro at the top of the page has no heading.' };
  const p = clone(page);
  if (level === 'none') p.sections[index].headingLevel = 'none';
  else if (level === 2) delete p.sections[index].headingLevel;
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

export function setFactField(page: PortfolioPageV1, index: number, field: 'label' | 'value', value: string): EditResult {
  if (!page.facts[index]) return { page, error: 'No such fact.' };
  const v = value.replace(/\s+/g, ' ').trim();
  if (!v) return { page, error: 'A fact needs both a label and a value.' };
  const p = clone(page);
  p.facts[index][field] = v;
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
  for (const im of p.images) {
    if (im.sectionIndex === index) im.sectionIndex = target;
    else if (im.sectionIndex === target) im.sectionIndex = index;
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
  const same = (a: BlockRef, b: BlockRef) => a.kind === b.kind &&
    (a.kind === 'text' ? a.sectionIndex === (b as { sectionIndex: number }).sectionIndex
      : a.imageIndex === (b as { imageIndex: number }).imageIndex);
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
      const owner = p.images[target.imageIndex].sectionIndex;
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
    for (const im of p.images) im.sectionIndex = remap.get(im.sectionIndex) ?? im.sectionIndex;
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

  // Image: choose the owning section and the spot among its images.
  const image = p.images[ref.imageIndex];
  if (image.purpose === 'hero') return { page, ref, error: 'A hero image always sits at the top of the page.', mapPath: (path) => path };
  let owner: number;
  let beforeImage: number | null; // image index to insert before in p.images; null = end of owner's images
  if (target === 'end') { owner = p.sections.length - 1; beforeImage = null; }
  else if (target.kind === 'image') {
    owner = p.images[target.imageIndex].sectionIndex;
    beforeImage = position === 'before' ? target.imageIndex : target.imageIndex + 1;
  } else if (position === 'after') {
    owner = target.sectionIndex;
    const first = p.images.findIndex((im, j) => j !== ref.imageIndex && im.sectionIndex === owner && im.purpose !== 'hero');
    beforeImage = first === -1 ? null : first;
  } else {
    owner = target.sectionIndex - 1;
    if (owner < 0) return { page, ref, error: 'Nothing can move above the first block.', mapPath: (path) => path };
    beforeImage = null;
  }
  if (!p.sections[owner]) return { page, ref, error: 'That spot is not on the page.', mapPath: (path) => path };
  const [movedImage] = p.images.splice(ref.imageIndex, 1);
  movedImage.sectionIndex = owner;
  let at: number;
  if (beforeImage === null) {
    // End of the owner's images: after the last image attached to it, else at the list end.
    at = p.images.length;
    for (let j = p.images.length - 1; j >= 0; j--) {
      if (p.images[j].sectionIndex === owner && p.images[j].purpose !== 'hero') { at = j + 1; break; }
    }
  } else {
    at = beforeImage > ref.imageIndex ? beforeImage - 1 : beforeImage;
    at = Math.max(0, Math.min(at, p.images.length));
  }
  p.images.splice(at, 0, movedImage);
  return { page: p, ref: { kind: 'image', imageIndex: at }, mapPath: (path) => path };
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
  for (const im of p.images) if (im.sectionIndex >= index) im.sectionIndex += 1;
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

/** An id the AI would never write: "added-" plus a short random tag, unused on this page. */
function nextImageId(page: PortfolioPageV1): string {
  const used = new Set(page.images.map((im) => im.id));
  let id = '';
  do { id = `added-${Math.random().toString(36).slice(2, 8)}`; } while (used.has(id));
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
  const imageId = nextImageId(p);
  p.images.push({
    id: imageId,
    suggestedShot: 'Add a photo',
    purpose: 'inline',
    width: 12,
    alt: 'Photo',
    sectionIndex,
    optional: false,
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

/** Add a fact at the end, empty so the user fills it in on the page. Marked handAdded. */
export function addFact(page: PortfolioPageV1): { page: PortfolioPageV1; index: number } {
  const p = clone(page);
  p.facts.push({ label: '', value: '', handAdded: true });
  return { page: p, index: p.facts.length - 1 };
}

export interface RemoveFactResult {
  page: PortfolioPageV1;
  /** Remembered on the draft so a revised AI reply cannot bring the fact back. */
  removal?: Removal;
  /** Where a hand-edit path (or conflict path) points after the removal; null when its field is gone. */
  mapPath: (path: string) => string | null;
  error?: string;
}

/** Remove one fact. Facts after it renumber, and their hand-edit paths move with them. */
export function removeFact(page: PortfolioPageV1, index: number): RemoveFactResult {
  if (!page.facts[index]) return { page, error: 'No such fact.', mapPath: (path) => path };
  const gone = page.facts[index];
  const p = clone(page);
  p.facts.splice(index, 1);
  return {
    page: p,
    removal: { kind: 'fact', label: gone.label, value: gone.value },
    mapPath: (path) => {
      const m = /^facts\.(\d+)\.(.+)$/.exec(path);
      if (!m) return path;
      const n = Number(m[1]);
      if (n === index) return null;
      return n > index ? `facts.${n - 1}.${m[2]}` : path;
    },
  };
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
