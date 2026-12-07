// Pure edit operations on a page's validated content. Each returns a NEW page, or the same page
// plus an error message when the change is not allowed. The UI applies the result and saves it.
import { hasLede, maxHeadingLevel } from './blocks.ts';
import type { BlockRef } from './blocks.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type HeadingLevel, type PortfolioPageV1, type Width } from './types.ts';

export interface EditResult {
  page: PortfolioPageV1;
  error?: string;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const clone = (p: PortfolioPageV1): PortfolioPageV1 => structuredClone(p);
const norm = (s: string) => s.replace(/\r\n?/g, '\n');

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

/** Heading level for a section's heading. H2 (the default) is omitted from the data. */
export function setHeadingLevel(page: PortfolioPageV1, index: number, level: HeadingLevel): EditResult {
  const s = page.sections[index];
  if (!s) return { page, error: 'No such section.' };
  if (!HEADING_LEVELS.includes(level)) return { page, error: 'Heading level must be H2, H3 or H4.' };
  if (!s.heading || isLedeSection(page, index)) return { page, error: 'This block has no heading.' };
  const max = maxHeadingLevel(page.sections, index);
  if (level > max) return { page, error: `The heading before this one is H${max - 1}, so this can be H${max} at most. Headings go one level deeper at a time.` };
  const p = clone(page);
  if (level === 2) delete p.sections[index].headingLevel;
  else p.sections[index].headingLevel = level;
  return { page: p };
}

/** Body text style for a text block. Normal (the default) is omitted from the data. */
export function setBodyStyle(page: PortfolioPageV1, index: number, style: BodyStyle): EditResult {
  if (!page.sections[index]) return { page, error: 'No such section.' };
  if (!BODY_STYLES.includes(style)) return { page, error: 'Body style must be Normal, Lead or Small.' };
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
  p[field] = v;
  return { page: p };
}

/** True when the first section is shown as the intro in the hero band (so it has no width). */
export const isLedeSection = (p: PortfolioPageV1, index: number): boolean => index === 0 && hasLede(p);
