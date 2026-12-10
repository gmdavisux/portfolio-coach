// Hand-edit tracking and the field-by-field merge used by "Revise with AI".
//
// A field path names one editable value:
//   title, subtitle, metaDescription, navLabel, slug, includeInNav
//   sections.<index>.heading | body | width | headingLevel | bodyStyle | breakBefore
//   images.<id>.suggestedShot | alt | description | caption | width | outline | breakBefore
//   facts.<index>.label | value
// Images are addressed by id (stable across revisions, so attached photos stay matched);
// sections and facts by position.
import type { Conflict, PortfolioPageV1 } from './types.ts';
import { toCols, widthPhrase } from './blocks.ts';

const TOP = ['title', 'subtitle', 'metaDescription', 'navLabel', 'slug', 'includeInNav'] as const;
const SECTION = ['heading', 'body', 'width', 'headingLevel', 'bodyStyle', 'breakBefore'] as const;
const IMAGE = ['suggestedShot', 'alt', 'description', 'width', 'outline', 'caption', 'breakBefore'] as const;
const FACT = ['label', 'value'] as const;

type Obj = Record<string, unknown>;

function container(p: PortfolioPageV1, path: string): { obj: Obj; key: string } | null {
  const parts = path.split('.');
  if (parts.length === 1) return (TOP as readonly string[]).includes(parts[0]) ? { obj: p as unknown as Obj, key: parts[0] } : null;
  const [list, ref, key] = parts;
  if (key === 'newRow') return null; // dropped feature; leftover paths must not put it back
  if (list === 'sections') { const s = p.sections[Number(ref)]; return s ? { obj: s as unknown as Obj, key } : null; }
  if (list === 'facts') { const f = p.facts[Number(ref)]; return f ? { obj: f as unknown as Obj, key } : null; }
  if (list === 'images') { const im = p.images.find((x) => x.id === ref); return im ? { obj: im as unknown as Obj, key } : null; }
  return null;
}

/** True when the path's container exists in this page (the section, image or fact is there). */
export const hasPath = (p: PortfolioPageV1, path: string): boolean => container(p, path) !== null;

export function getPath(p: PortfolioPageV1, path: string): unknown {
  const c = container(p, path);
  return c ? c.obj[c.key] : undefined;
}

/** Returns a new page with the value set. Undefined removes a field, as do the defaults: true for outline, false for breakBefore, 2 for headingLevel, "normal" for bodyStyle, and "" for subtitle, description and caption. */
export function setPath(page: PortfolioPageV1, path: string, value: unknown): PortfolioPageV1 {
  const p = structuredClone(page);
  const c = container(p, path);
  if (!c) return page;
  const isDefault = value === undefined
    || (value === '' && (c.key === 'subtitle' || c.key === 'description' || c.key === 'caption'))
    || (value === true && c.key === 'outline')
    || (value === false && c.key === 'breakBefore')
    || (value === 2 && c.key === 'headingLevel')
    || (value === 'normal' && c.key === 'bodyStyle');
  if (isDefault) delete c.obj[c.key];
  else c.obj[c.key] = value;
  return p;
}

/** Every editable field path that exists in this page. */
export function allPaths(p: PortfolioPageV1): string[] {
  return [
    ...TOP,
    ...p.sections.flatMap((_, i) => SECTION.map((k) => `sections.${i}.${k}`)),
    ...p.images.flatMap((im) => IMAGE.map((k) => `images.${im.id}.${k}`)),
    ...p.facts.flatMap((_, i) => FACT.map((k) => `facts.${i}.${k}`)),
  ];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Field paths whose values differ between two versions of the same page. */
export function changedPaths(before: PortfolioPageV1, after: PortfolioPageV1): string[] {
  const paths = new Set([...allPaths(before), ...allPaths(after)]);
  return [...paths].filter((path) => !same(getPath(before, path), getPath(after, path)));
}

/** Add new hand-edited paths to the list (sorted, no duplicates). */
export function addEdited(edited: string[] | undefined, paths: string[]): string[] {
  return [...new Set([...(edited ?? []), ...paths])].sort();
}

/** Plain-language name for a field path, using the page for context. */
export function fieldLabel(p: PortfolioPageV1, path: string): string {
  const parts = path.split('.');
  const names: Record<string, string> = {
    title: 'Headline', subtitle: 'Line under the headline', metaDescription: 'Search description', navLabel: 'Menu label',
    slug: 'Web address name', includeInNav: 'Show in menu', heading: 'heading', body: 'text', width: 'width',
    suggestedShot: 'suggested shot', alt: 'alt text', description: 'notes', caption: 'caption', outline: 'outline', label: 'label', value: 'value',
    headingLevel: 'heading level', bodyStyle: 'text style', breakBefore: 'row break',
  };
  if (parts.length === 1) return names[parts[0]] ?? parts[0];
  const [list, ref, key] = parts;
  if (list === 'sections') {
    const i = Number(ref);
    const s = p.sections[i];
    const name = i === 0 && s?.heading === null ? 'Intro' : s?.heading ? `"${s.heading}"` : `Section ${i + 1}`;
    return `${name} ${names[key]}`;
  }
  if (list === 'images') return `Image "${ref}" ${names[key]}`;
  return `Fact ${Number(ref) + 1} ${names[key]}`;
}

export interface MergeResult {
  page: PortfolioPageV1;
  /** Hand edits that differ from the AI's new value. The hand edit is in `page`. */
  conflicts: Conflict[];
  /** Hand edits that could not be kept because the AI's version no longer has that section/image/fact. */
  dropped: Conflict[];
  /** Hand-edited paths still present after the merge. */
  edited: string[];
}

/**
 * Put the blocks the user added by hand back into a revised AI page. The AI
 * reply never has them (its extract strips the handAdded marker), so without
 * this a revise would drop them. Each one goes back at its original index,
 * clamped to the merged page, so the positional paths below still line up
 * with the current page. Images stay attached to their section; a section
 * the AI dropped leaves its image on the nearest section that survived.
 */
function reinsertHandAdded(current: PortfolioPageV1, incoming: PortfolioPageV1): PortfolioPageV1 {
  const p = structuredClone(incoming);
  // Sections, in their original order: each insert lands after the ones
  // already put back, so an original index still points at the right place.
  current.sections.forEach((s, i) => {
    if (!s.handAdded) return;
    p.sections.splice(Math.min(i, p.sections.length), 0, structuredClone(s));
  });
  const lastSection = Math.max(0, p.sections.length - 1);
  for (const im of current.images) {
    if (!im.handAdded) continue;
    if (p.sections.length === 0) continue; // nowhere to attach it
    if (p.images.some((x) => x.id === im.id)) continue; // the AI used this id after all
    const copy = structuredClone(im);
    copy.sectionIndex = Math.max(0, Math.min(copy.sectionIndex, lastSection));
    p.images.push(copy);
  }
  current.facts.forEach((f, i) => {
    if (!f.handAdded) return;
    p.facts.splice(Math.min(i, p.facts.length), 0, structuredClone(f));
  });
  return p;
}

/**
 * Merge a revised AI page into the current one, field by field.
 * Fields the user did not edit take the AI's new values. Hand-edited fields keep the user's value;
 * where the AI wanted something different, that is reported as a conflict so the user can choose.
 * Blocks the user added by hand are put back first, so their paths line up with the current page.
 */
export function mergeRevision(current: PortfolioPageV1, incoming: PortfolioPageV1, edited: string[] = []): MergeResult {
  const base = reinsertHandAdded(current, incoming);
  let page = structuredClone(base);
  const conflicts: Conflict[] = [];
  const dropped: Conflict[] = [];
  const kept: string[] = [];
  for (const path of [...new Set(edited)].sort()) {
    const mine = getPath(current, path);
    if (!hasPath(current, path)) continue;
    if (!hasPath(base, path)) {
      dropped.push({ path, label: fieldLabel(current, path), mine, ai: undefined });
      continue;
    }
    const ai = getPath(base, path);
    page = setPath(page, path, mine);
    kept.push(path);
    if (!same(mine, ai)) conflicts.push({ path, label: fieldLabel(current, path), mine, ai });
  }
  return { page, conflicts, dropped, edited: kept };
}

/** Use the AI's value for one conflict: the field stops counting as hand-edited. */
export function takeAi(page: PortfolioPageV1, edited: string[], c: Conflict): { page: PortfolioPageV1; edited: string[] } {
  return { page: setPath(page, c.path, c.ai), edited: edited.filter((x) => x !== c.path) };
}

/** A field value in plain words, for the review list. */
export function displayValue(path: string, v: unknown): string {
  const key = path.split('.').pop()!;
  if (key === 'outline') return v === false ? 'Off' : 'On';
  if (key === 'breakBefore') return v === true ? 'Break before this block' : 'No break';
  if (key === 'width') return widthPhrase(toCols(v) ?? 12);
  if (key === 'headingLevel') return `H${v ?? 2}`;
  if (key === 'bodyStyle') return { lead: 'Lead (larger)', small: 'Small' }[v as string] ?? 'Normal';
  if (key === 'includeInNav') return v ? 'Shown in the menu' : 'Not in the menu';
  if (v === undefined || v === null || v === '') return '';
  return typeof v === 'string' ? v : JSON.stringify(v);
}
