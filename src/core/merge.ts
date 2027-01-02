// Hand-edit tracking and the field-by-field merge used by "Revise with AI".
//
// A field path names one editable value:
//   title, subtitle, metaDescription, navLabel, slug, includeInNav
//   sections.<index>.heading | body | width | headingLevel | bodyStyle | breakBefore
//   images.<id>.suggestedShot | alt | description | caption | width | outline | breakBefore
//   facts.<index>.label | value
// Images are addressed by id (stable across revisions, so attached photos stay matched);
// sections and facts by position. Sections also carry a stable id, used only
// to keep the person's block order across a revise (see reorderSectionsToCurrent).
import type { Conflict, PortfolioPageV1 } from './types.ts';
import { toCols, widthPhrase } from './blocks.ts';
import { syncPageLayout } from './layout.ts';

const TOP = ['title', 'subtitle', 'metaDescription', 'navLabel', 'slug', 'includeInNav'] as const;
const SECTION = ['heading', 'body', 'width', 'headingLevel', 'bodyStyle', 'breakBefore'] as const;
const IMAGE = ['suggestedShot', 'alt', 'description', 'width', 'outline', 'caption', 'breakBefore', 'beforeSection', 'crop', 'purpose'] as const;
const FILE = ['name', 'ext', 'size', 'caption', 'width', 'breakBefore', 'beforeSection'] as const;
const VIDEO = ['provider', 'videoId', 'hash', 'url', 'caption', 'width', 'breakBefore', 'beforeSection'] as const;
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
  if (list === 'files') { const b = (p.files ?? []).find((x) => x.id === ref); return b ? { obj: b as unknown as Obj, key } : null; }
  if (list === 'videos') { const b = (p.videos ?? []).find((x) => x.id === ref); return b ? { obj: b as unknown as Obj, key } : null; }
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
    ...(p.files ?? []).flatMap((b) => FILE.map((k) => `files.${b.id}.${k}`)),
    ...(p.videos ?? []).flatMap((b) => VIDEO.map((k) => `videos.${b.id}.${k}`)),
    ...p.facts.flatMap((_, i) => FACT.map((k) => `facts.${i}.${k}`)),
  ];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Field paths whose values differ between two versions of the same page. */
export function changedPaths(before: PortfolioPageV1, after: PortfolioPageV1): string[] {
  const paths = new Set([...allPaths(before), ...allPaths(after)]);
  return [...paths].filter((path) => !same(getPath(before, path), getPath(after, path)));
}

/** Un-edit one field: drop its hand-edit protection so the next AI revise may
 *  replace it. The AI's original wording lives in the returned JSON, kept as
 *  the draft's rawReply in every mode (Copypasta paste and Robot/Nerd alike,
 *  since both go through the same accept path). When that original is
 *  available and the field can be matched to it with confidence, restore the
 *  exact original value now as well:
 *  - top fields (title, subtitle, metaDescription, navLabel, slug,
 *    includeInNav): exact, same field;
 *  - sections: matched by stable section id wherever it now sits; without
 *    an id, same position only when heading or body still matches;
 *  - images: matched by image id;
 *  - facts: matched by label (for a value) or value (for a label), else the
 *    same position when one of the pair still matches. A hand-added fact has
 *    no original, so it is release-only.
 *  Anything unmatched (no reply kept, unparseable, field absent, ambiguous)
 *  is release-only: the words stay until the next revise replaces them. */
export function releaseEditedField(
  page: PortfolioPageV1,
  edited: string[] | undefined,
  path: string,
  original?: PortfolioPageV1 | null,
): { page: PortfolioPageV1; edited: string[]; restored: boolean; matched: boolean } {
  const kept = (edited ?? []).filter((x) => x !== path);
  if (!(edited ?? []).includes(path) || !hasPath(page, path)) return { page, edited: kept, restored: false, matched: false };
  if (!original) return { page, edited: kept, restored: false, matched: false };
  const parts = path.split('.');
  let value: unknown;
  let found = false;
  if (parts.length === 1) {
    if (hasPath(original, path)) { value = getPath(original, path); found = true; }
  } else if (parts[0] === 'sections') {
    const cur = page.sections[Number(parts[1])];
    const orig = cur?.id
      ? original.sections.find((x) => x.id === cur.id)
      : original.sections[Number(parts[1])];
    const confident = !!orig && (cur?.id
      ? orig.id === cur.id
      : orig.heading === cur?.heading || orig.body === cur?.body);
    if (orig && confident) { value = (orig as unknown as Obj)[parts[2]]; found = true; }
  } else if (parts[0] === 'images') {
    const orig = original.images.find((x) => x.id === parts[1]);
    if (orig) { value = (orig as unknown as Obj)[parts[2]]; found = true; }
  } else if (parts[0] === 'facts') {
    const cur = page.facts[Number(parts[1])];
    if (cur && !cur.handAdded) {
      const byLabel = original.facts.filter((f) => f.label === cur.label);
      const byValue = original.facts.filter((f) => f.value === cur.value);
      const atIndex = original.facts[Number(parts[1])];
      const orig = parts[2] === 'value' && byLabel.length === 1 ? byLabel[0]
        : parts[2] === 'label' && byValue.length === 1 ? byValue[0]
        : atIndex && (atIndex.label === cur.label || atIndex.value === cur.value) ? atIndex
        : undefined;
      if (orig) { value = parts[2] === 'label' ? orig.label : orig.value; found = true; }
    }
  }
  if (!found) return { page, edited: kept, restored: false, matched: false };
  const next = setPath(page, path, value);
  return { page: next, edited: kept, restored: !same(getPath(page, path), value), matched: true };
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
    suggestedShot: 'suggested shot', alt: 'alt text', description: 'notes', caption: 'caption', outline: 'outline', crop: 'crop', purpose: 'image kind', label: 'label', value: 'value',
    name: 'file name', ext: 'file type', size: 'file size', provider: 'video provider', videoId: 'video', hash: 'video', url: 'video address',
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
  if (list === 'files') return `File download ${names[key]}`;
  if (list === 'videos') return `Video ${names[key]}`;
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
    // The AI may have echoed this section from the prompt (its id is in the
    // reply), so only put it back if it is not already there.
    if (s.id && p.sections.some((x) => x.id === s.id)) return;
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
  // Files and videos are always hand-added (the AI never writes them, and
  // extract drops any it echoes), so every one comes back as it was.
  for (const list of ['files', 'videos'] as const) {
    for (const b of current[list] ?? []) {
      if (p.sections.length === 0) continue;
      if ((p[list] ?? []).some((x) => x.id === b.id)) continue;
      const copy = structuredClone(b);
      copy.sectionIndex = Math.max(0, Math.min(copy.sectionIndex, lastSection));
      p[list] = [...(p[list] ?? []), copy] as never;
    }
  }
  // An image the person ordered among files/videos keeps its place: the
  // reply carries no seq, so carry the current one over by id.
  for (const im of p.images) {
    const cur = current.images.find((x) => x.id === im.id);
    if (cur && typeof cur.seq === 'number' && im.seq === undefined) im.seq = cur.seq;
  }
  // The header layout is the person's: fields, widths, and blocks added
  // into the header row (put back above) keep their places. Items whose
  // block did not survive drop out in headerItems when rendered.
  if (current.header) p.header = structuredClone(current.header);
  // The body layout is the person's too: rows, columns, and stacks keep
  // their membership for surviving blocks. The AI reply never carries a
  // layout (extract drops it), and mergeRevision reconciles the stored
  // one with the merged flat data before returning.
  if (current.layout) p.layout = structuredClone(current.layout);
  current.facts.forEach((f, i) => {
    if (!f.handAdded) return;
    p.facts.splice(Math.min(i, p.facts.length), 0, structuredClone(f));
  });
  return p;
}

/**
 * Put the revised page's sections in the person's order, by section id.
 * Sections the person moved by hand keep the place they put them; a section
 * the AI added lands after the nearest section before it that the person
 * already had (or just after the intro, so nothing goes above it). Sections
 * without an id, or that the person dropped, stay in the AI's order among
 * themselves. The sort is stable, so sections sharing a key keep their
 * order from the AI's reply.
 */
function reorderSectionsToCurrent(current: PortfolioPageV1, base: PortfolioPageV1): PortfolioPageV1 {
  const p = structuredClone(base);
  const currentIndex = new Map<string, number>();
  current.sections.forEach((s, i) => { if (s.id) currentIndex.set(s.id, i); });
  const lede = current.sections[0]?.heading === null;
  let prevMatched = -1;
  const keys = p.sections.map((s) => {
    const i = s.id ? currentIndex.get(s.id) : undefined;
    if (i !== undefined) { prevMatched = i; return i * 2; }
    // A section the AI added: just after the nearest matched section
    // before it, or at the start (just after the intro, if there is one).
    const key = prevMatched === -1 ? (lede ? 1 : -1) : prevMatched * 2 + 1;
    return key;
  });
  p.sections = p.sections
    .map((s, i) => ({ s, key: keys[i] }))
    .sort((a, b) => a.key - b.key)
    .map(({ s }) => s);
  return p;
}

/**
 * Merge a revised AI page into the current one, field by field.
 * Fields the user did not edit take the AI's new values. Hand-edited fields keep the user's value;
 * where the AI wanted something different, that is reported as a conflict so the user can choose.
 * Blocks the user added by hand are put back first, so their paths line up with the current page.
 */
export function mergeRevision(current: PortfolioPageV1, incoming: PortfolioPageV1, edited: string[] = []): MergeResult {
  const base = reorderSectionsToCurrent(current, reinsertHandAdded(current, incoming));
  let page = structuredClone(base);
  const conflicts: Conflict[] = [];
  const dropped: Conflict[] = [];
  const kept: string[] = [];
  for (const path of [...new Set(edited)].sort()) {
    const mine = getPath(current, path);
    if (!hasPath(current, path)) continue;
    // The merged page may hold this section at a different index (the
    // person moved it, or the AI added a section above it), so find it by
    // id. Without an id, fall back to the same position.
    const basePath = translateSectionPath(current, base, path);
    if (basePath === null || !hasPath(base, basePath)) {
      dropped.push({ path, label: fieldLabel(current, path), mine, ai: undefined });
      continue;
    }
    const ai = getPath(base, basePath);
    page = setPath(page, basePath, mine);
    kept.push(basePath);
    if (!same(mine, ai)) conflicts.push({ path: basePath, label: fieldLabel(current, path), mine, ai });
  }
  // Reconcile the preserved layout with the merged page: surviving
  // blocks keep their columns, removed blocks purge out, and genuinely
  // new AI blocks are placed beside their flat-order neighbors.
  syncPageLayout(page);
  return { page, conflicts, dropped, edited: kept };
}

/**
 * Where a hand-edit path points in the merged page. Section paths are
 * matched by the section's id (the person may have moved it, or the AI may
 * have added a section above it). When the id is not in the merged page
 * (the AI dropped it, or did not echo it), fall back to the same position,
 * which is what the merge did before sections had ids; the caller then
 * treats a missing position as dropped.
 */
function translateSectionPath(current: PortfolioPageV1, base: PortfolioPageV1, path: string): string | null {
  const m = /^sections\.(\d+)\.(.+)$/.exec(path);
  if (!m) return path;
  const s = current.sections[Number(m[1])];
  if (!s) return null;
  if (!s.id) return path;
  const bi = base.sections.findIndex((x) => x.id === s.id);
  if (bi === -1) return path;
  return `sections.${bi}.${m[2]}`;
}

/** Use the AI's value for one conflict: the field stops counting as hand-edited. */
export function takeAi(page: PortfolioPageV1, edited: string[], c: Conflict): { page: PortfolioPageV1; edited: string[] } {
  return { page: setPath(page, c.path, c.ai), edited: edited.filter((x) => x !== c.path) };
}

/** A field value in plain words, for the review list. */
export function displayValue(path: string, v: unknown): string {
  const key = path.split('.').pop()!;
  if (key === 'outline') return v === false ? 'Off' : 'On';
  if (key === 'crop') return v ? 'Cropped' : 'Full image';
  if (key === 'breakBefore') return v === true ? 'Break before this block' : 'No break';
  if (key === 'width') return widthPhrase(toCols(v) ?? 12);
  if (key === 'headingLevel') return v === 'none' ? 'No heading' : `H${v ?? 2}`;
  if (key === 'bodyStyle') return { none: 'No body text', lead: 'Lead (larger)', small: 'Small' }[v as string] ?? 'Normal';
  if (key === 'includeInNav') return v ? 'Shown in the menu' : 'Not in the menu';
  if (v === undefined || v === null || v === '') return '';
  return typeof v === 'string' ? v : JSON.stringify(v);
}
