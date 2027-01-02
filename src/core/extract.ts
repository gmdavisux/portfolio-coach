// Finds the ```portfolio-page block in an AI reply, parses it, and validates it
// against schemaVersion 1. Never guesses: anything wrong becomes a friendly error.
import { defaultWidth, factInsertAt, factSections, parseBodyStyle, parseBool, parseHeadingLevel, parseWidth } from './blocks.ts';
import { newSectionId } from './edit.ts';
import { splitTitle } from './titles.ts';
import { IMAGE_PURPOSES, PAGE_TYPES, type ImagePurpose, type PageType, type PortfolioPageV1 } from './types.ts';

export const FENCE_LABEL = 'portfolio-page';

/** True when pasted text carries something the checker can use: a labeled
 *  portfolio-page block, or a bare JSON object with schemaVersion (the two
 *  shapes extractHandback accepts). Used to auto-check on paste only when
 *  the paste looks like an AI reply. */
export function looksLikeReply(text: string): boolean {
  return /(?:`{3,}|~{3,})\s*portfolio-page\b/i.test(text) || text.includes('"schemaVersion"');
}
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface ValidateOptions {
  expectedPageType?: PageType;
  takenSlugs?: string[];
  /** Site name and owner name; removed from titles like "Headline | Site name". */
  siteNames?: string[];
}

export type ExtractResult =
  | { ok: true; page: PortfolioPageV1; warnings: string[]; answers?: Record<string, string> }
  | { ok: false; errors: string[]; warnings: string[] };

interface Fence { lang: string; body: string; closed: boolean }

/** All fenced code blocks in a Markdown-ish text. Unclosed fences are returned with closed=false. */
export function findFences(text: string): Fence[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: Fence[] = [];
  let open: { marker: string; lang: string; buf: string[] } | null = null;
  for (const line of lines) {
    if (!open) {
      const m = /^\s{0,3}(`{3,}|~{3,})\s*([\w-]*)/.exec(line);
      if (m) open = { marker: m[1], lang: m[2].toLowerCase(), buf: [] };
    } else {
      const m = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (m && m[1][0] === open.marker[0] && m[1].length >= open.marker.length) {
        out.push({ lang: open.lang, body: open.buf.join('\n'), closed: true });
        open = null;
      } else {
        open.buf.push(line);
      }
    }
  }
  if (open) out.push({ lang: open.lang, body: open.buf.join('\n'), closed: false });
  return out;
}

/** First balanced {...} object in text that mentions schemaVersion (for replies with no fence at all). */
function findBareObject(text: string): string | null {
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = text.slice(start, i + 1);
          if (candidate.includes('"schemaVersion"')) return candidate;
          break;
        }
      }
    }
  }
  return null;
}

function describeJsonError(src: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  let pos: number | null = null;
  const p = /position (\d+)/.exec(msg);
  if (p) pos = Number(p[1]);
  const lc = /line (\d+) column (\d+)/.exec(msg);
  let where = '';
  if (lc) where = ` near line ${lc[1]}, column ${lc[2]}`;
  else if (pos !== null) {
    const before = src.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    where = ` near line ${line}, column ${col}`;
  }
  let hint = '';
  if (/[“”]/.test(src)) hint = ' It contains curly quotes (“ ”); JSON needs straight double quotes.';
  else if (/,\s*[}\]]/.test(src)) hint = ' It looks like there is a trailing comma before a } or ].';
  else if (/'[^']*'\s*:/.test(src)) hint = ' It uses single quotes; JSON needs double quotes.';
  return `The block is not valid JSON${where}.${hint} Ask the AI: "Please resend the portfolio-page block as valid JSON." (Details: ${msg})`;
}

export function extractHandback(
  reply: string,
  opts: ValidateOptions = {},
): ExtractResult {
  const warnings: string[] = [];
  if (!reply.trim()) return { ok: false, errors: ['Paste the AI\'s reply first.'], warnings };

  const fences = findFences(reply);
  const labeled = fences.filter((f) => f.lang === FENCE_LABEL);
  let json: string | null = null;

  if (labeled.length) {
    const last = labeled[labeled.length - 1];
    if (labeled.length > 1) warnings.push(`Found ${labeled.length} portfolio-page blocks; using the last one.`);
    if (!last.closed) {
      return {
        ok: false,
        errors: ['The portfolio-page block looks cut off (it has no closing ```). Ask the AI to "continue" or resend the whole block.'],
        warnings,
      };
    }
    json = last.body;
  } else {
    const fallback = [...fences].reverse().find((f) => f.closed && f.body.includes('"schemaVersion"'));
    if (fallback) {
      json = fallback.body;
      warnings.push('The block was not labeled ```portfolio-page, but it looks right, so it was used.');
    } else {
      const bare = findBareObject(reply);
      if (bare) {
        json = bare;
        warnings.push('No fenced block was found, but a JSON object with schemaVersion was, so it was used.');
      }
    }
  }

  if (json === null) {
    return {
      ok: false,
      errors: [
        'No portfolio-page block was found in the reply. If the AI asked clarifying questions, answer them in that chat, then paste its final reply here.',
      ],
      warnings,
    };
  }

  let data: unknown;
  try {
    data = JSON.parse(json.trim());
  } catch (e) {
    return { ok: false, errors: [describeJsonError(json, e)], warnings };
  }
  return validatePage(data, opts, warnings);
}

const FIELD_NAMES: Record<string, string> = {
  schemaVersion: 'schemaVersion', pageType: 'page type', slug: 'slug', title: 'title',
  metaDescription: 'meta description', navLabel: 'menu label (navLabel)', includeInNav: 'includeInNav',
  sections: 'sections', images: 'images list', openQuestions: 'openQuestions list',
  assumptions: 'assumptions list',
};
const REQUIRED = Object.keys(FIELD_NAMES);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const nonEmpty = (x: unknown): x is string => isStr(x) && x.trim().length > 0;

const IMAGE_KEYS = ['id', 'suggestedShot', 'purpose', 'description', 'width', 'newRow', 'breakBefore', 'outline', 'caption', 'alt', 'sectionIndex', 'optional', 'handAdded'];
const OPTIONAL_TOP = ['subtitle', 'answers', 'files', 'videos', 'header', 'layout']; // files/videos/header/layout are the person's; an echoed copy is ignored, normalize drops them

/** An optional "breakBefore": true is kept (it is not in the prompt, but a saved or hand-made reply may carry it). Anything else is dropped; unreadable values get a warning. */
function keepBreak(o: Record<string, unknown>, name: string, notInRows: boolean, warnings: string[]): void {
  const raw = o.breakBefore;
  if (raw === undefined) return;
  const v = parseBool(raw);
  if (v === null) warnings.push(`${name}'s breakBefore was ${JSON.stringify(raw)}; it should be true or false. Ignored it.`);
  if (v === true && !notInRows) o.breakBefore = true; else delete o.breakBefore;
}

/** First enum value that appears as a whole word in text, by earliest index. */
function firstWordMatch<T extends string>(text: string, values: readonly T[]): T | null {
  const lower = text.toLowerCase();
  let best: { value: T; index: number } | null = null;
  for (const v of values) {
    const m = new RegExp(`\\b${v}\\b`, 'i').exec(lower);
    if (m && (best === null || m.index < best.index)) best = { value: v, index: m.index };
  }
  return best?.value ?? null;
}

/**
 * Normalize an image purpose. Trim + lowercase first. If the text is not exactly
 * inline|gallery, look for one of those words inside it; otherwise default
 * to inline. An old reply's "hero" becomes inline, full width, section 0.
 */
export function coerceImagePurpose(raw: unknown, imageIndex: number): { value: ImagePurpose; coerced: boolean; original?: string } {
  if (isStr(raw)) {
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if ((IMAGE_PURPOSES as readonly string[]).includes(lower)) return { value: lower as ImagePurpose, coerced: false };
    const found = firstWordMatch(trimmed, IMAGE_PURPOSES);
    if (found) return { value: found, coerced: true, original: trimmed };
    if (trimmed) return { value: 'inline', coerced: true, original: trimmed };
  } else if (raw != null && raw !== '') {
    return { value: 'inline', coerced: true, original: JSON.stringify(raw) };
  }
  return { value: 'inline', coerced: true };
}

const PAGE_TYPE_ALIASES: Record<string, PageType> = {
  home: 'home', homepage: 'home', index: 'home',
  about: 'about', services: 'about', aboutservices: 'about',
  casestudy: 'caseStudy',
  contact: 'contact',
};

/** Normalize a pageType. Accepts "Case Study", "about / services", etc. */
export function coercePageType(raw: unknown): { value: PageType | null; coerced: boolean } {
  if (!isStr(raw)) return { value: null, coerced: false };
  const trimmed = raw.trim();
  if ((PAGE_TYPES as readonly string[]).includes(trimmed)) return { value: trimmed as PageType, coerced: false };
  const compact = trimmed.toLowerCase().replace(/[\s_/-]+/g, '');
  if (PAGE_TYPE_ALIASES[compact]) return { value: PAGE_TYPE_ALIASES[compact], coerced: true };
  const patterns: [RegExp, PageType][] = [
    [/\bcase[\s_-]*stud(?:y|ies)\b/i, 'caseStudy'],
    [/\bcontact\b/i, 'contact'],
    [/\babout\b/i, 'about'],
    [/\bhome(?:page)?\b/i, 'home'],
  ];
  for (const [re, v] of patterns) if (re.test(trimmed)) return { value: v, coerced: true };
  return { value: null, coerced: false };
}

function keepOriginalText(target: Record<string, unknown>, field: string, original: string): void {
  const existing = isStr(target[field]) ? (target[field] as string).trim() : '';
  if (!existing) target[field] = original;
  else if (existing !== original && !existing.includes(original)) target[field] = `${existing}\n${original}`;
}

export function validatePage(
  data: unknown,
  opts: ValidateOptions = {},
  warnings: string[] = [],
): ExtractResult {
  const errors: string[] = [];
  if (!isObj(data)) return { ok: false, errors: ['The block must be a single JSON object ({ ... }).'], warnings };

  for (const k of REQUIRED) if (!(k in data)) errors.push(`There is no ${FIELD_NAMES[k]}.`);
  const extra = Object.keys(data).filter((k) => !REQUIRED.includes(k) && !OPTIONAL_TOP.includes(k));
  if (extra.length) warnings.push(`Ignored unknown field(s): ${extra.join(', ')}.`);

  if ('schemaVersion' in data && data.schemaVersion !== 1) errors.push('schemaVersion must be the number 1.');

  if ('pageType' in data) {
    const coerced = coercePageType(data.pageType);
    if (!coerced.value) {
      errors.push(`Page type must be one of: ${PAGE_TYPES.join(', ')} (got ${JSON.stringify(data.pageType)}).`);
    } else {
      if (coerced.coerced) {
        warnings.push(`Page type was ${JSON.stringify(data.pageType)}; used "${coerced.value}". It must be exactly one of: ${PAGE_TYPES.join(', ')}.`);
      }
      data.pageType = coerced.value;
    }
  }
  const pt = data.pageType;
  if (opts.expectedPageType && typeof pt === 'string' && PAGE_TYPES.includes(pt as PageType) && pt !== opts.expectedPageType)
    errors.push(`This reply is for a "${String(pt)}" page, but you are working on a "${opts.expectedPageType}" page.`);

  if ('slug' in data) {
    const s = data.slug;
    if (!isStr(s) || !SLUG_RE.test(s)) errors.push('The slug must be lowercase words joined by hyphens, like "pocket-loop".');
    else if (pt === 'home' && s !== 'index') errors.push('The Home page slug must be "index".');
    else if (pt !== 'home' && s === 'index') errors.push('Only the Home page may use the slug "index".');
    else if (['images', 'assets', 'work'].includes(s) && pt !== 'caseStudy') errors.push(`The slug "${s}" is reserved; pick another.`);
    else if (opts.takenSlugs?.includes(s)) errors.push(`Another page already uses the slug "${s}". Pick a different one.`);
  }

  for (const k of ['title', 'metaDescription', 'navLabel'] as const)
    if (k in data && !nonEmpty(data[k])) errors.push(`The ${FIELD_NAMES[k]} is empty.`);
  if ('subtitle' in data && data.subtitle != null && !isStr(data.subtitle)) {
    warnings.push('The subtitle was not text, so it was left out.');
    delete data.subtitle;
  }
  if (nonEmpty(data.title)) {
    // The heading must be the headline alone: move "| Client case study | Site name" parts out.
    const split = splitTitle(data.title, opts.siteNames);
    if (split.headline !== data.title.trim()) {
      const moved = split.extra.join(' · ');
      if (moved && !nonEmpty(data.subtitle)) data.subtitle = moved;
      warnings.push(`The title was ${JSON.stringify(data.title)}. The heading now shows just "${split.headline}"${moved && data.subtitle === moved ? `, with "${moved}" in smaller text below it` : ''}. The site name only appears in the browser tab.`);
      data.title = split.headline;
    }
  }
  if (nonEmpty(data.metaDescription) && data.metaDescription.length > 200)
    warnings.push('The meta description is long; search results usually cut it off around 160 characters.');
  if ('includeInNav' in data && typeof data.includeInNav !== 'boolean') errors.push('includeInNav must be true or false.');

  let sectionCount = 0;
  if ('sections' in data) {
    if (!Array.isArray(data.sections) || data.sections.length === 0) errors.push('There must be at least one section.');
    else {
      sectionCount = data.sections.length;
      const seenSectionIds = new Set<string>();
      data.sections.forEach((s, i) => {
        const n = `Section ${i + 1}`;
        if (!isObj(s)) return errors.push(`${n} is not an object with heading and body.`);
        if (!('heading' in s)) errors.push(`${n} has no heading (use null for none).`);
        else if (s.heading !== null && !isStr(s.heading)) errors.push(`${n}'s heading must be text or null.`);
        const w = parseWidth(s.width);
        if (!w.missing && w.value === null) warnings.push(`${n}'s width was ${JSON.stringify(s.width)}; it should be 1 to 12 columns (12 = full, 6 = half, 4 = a third). Used full width.`);
        s.width = w.value ?? 12;
        const level = parseHeadingLevel(s.headingLevel);
        if (level === null) warnings.push(`${n}'s headingLevel was ${JSON.stringify(s.headingLevel)}; it should be 2, 3, 4 or "none" (the page headline is the only H1). Used H2.`);
        if (level && s.heading) s.headingLevel = level; else delete s.headingLevel;
        const style = parseBodyStyle(s.bodyStyle);
        if (style === null) warnings.push(`${n}'s bodyStyle was ${JSON.stringify(s.bodyStyle)}; it should be "normal", "lead", "small" or "none". Used normal.`);
        if (style) s.bodyStyle = style; else delete s.bodyStyle;
        delete s.newRow; // dropped; still a known key, so an old reply does not warn
        delete s.handAdded; // hand-added is this app's marker, never the AI's; normalize would drop it anyway
        // Keep the section id the AI echoed (the revise prompt shows it), so the
        // merge can match this section to the person's and keep their order.
        // A missing, unusable or repeated id gets a fresh one.
        const echoed = isStr(s.id) ? s.id.trim() : '';
        const id = echoed && !seenSectionIds.has(echoed) ? echoed : newSectionId(seenSectionIds);
        s.id = id;
        seenSectionIds.add(id);
        keepBreak(s, n, i === 0 && s.heading === null, warnings);
        if (!nonEmpty(s.body)) errors.push(`${n} has no body text.`);
        else {
          if (/<\/?[a-z][^>]*>/i.test(s.body)) warnings.push(`${n} contains raw HTML; it will be shown as plain text.`);
          if (/^\s{0,3}#{1,6}\s/m.test(s.body)) warnings.push(`${n} has a Markdown heading inside the body; it will be shown as plain text.`);
          if (/!\[[^\]]*\]\(/.test(s.body)) warnings.push(`${n} has an image inside the body; images belong in the images list.`);
        }
      });
    }
  }

  if ('images' in data) {
    if (!Array.isArray(data.images)) errors.push('images must be a list (use [] for none).');
    else {
      const seen = new Set<string>();
      data.images.forEach((im, i) => {
        const n = `Image ${i + 1}`;
        if (!isObj(im)) return errors.push(`${n} is not an object.`);
        if (!isStr(im.id) || !SLUG_RE.test(im.id)) errors.push(`${n} needs an id made of lowercase words and hyphens, like "sketches".`);
        else if (seen.has(im.id)) errors.push(`Two images share the id "${im.id}".`);
        else seen.add(im.id);
        if (!nonEmpty(im.suggestedShot)) errors.push(`${n} has no suggestedShot.`);
        const purpose = coerceImagePurpose(im.purpose, i);
        if (purpose.coerced) {
          if (purpose.original) keepOriginalText(im, 'description', purpose.original);
          const shown = im.purpose == null || im.purpose === '' ? 'missing' : JSON.stringify(im.purpose);
          warnings.push(`${n}'s purpose was ${shown}; it must be exactly "inline" or "gallery". Used "${purpose.value}" instead${purpose.original ? ', and kept the original text in "description"' : ''}.`);
        }
        im.purpose = purpose.value;
        const w = parseWidth(im.width);
        if (!w.missing && w.value === null) warnings.push(`${n}'s width was ${JSON.stringify(im.width)}; it should be 1 to 12 columns. Used the default.`);
        im.width = w.value ?? defaultWidth(purpose.value);
        if (purpose.original?.toLowerCase() === 'hero') { im.width = 12; im.sectionIndex = 0; }
        delete im.newRow; // dropped; still a known key, so an old reply does not warn
        delete im.handAdded; // hand-added is this app's marker, never the AI's; normalize would drop it anyway
        keepBreak(im, n, false, warnings);
        const ol = parseBool(im.outline);
        if (im.outline !== undefined && ol === null) warnings.push(`${n}'s outline was ${JSON.stringify(im.outline)}; it should be true or false. Left the outline on.`);
        if (ol === false) im.outline = false; else delete im.outline;
        if (!nonEmpty(im.alt)) errors.push(`${n} has no alt text.`);
        if (!Number.isInteger(im.sectionIndex) || (im.sectionIndex as number) < 0) errors.push(`${n}'s sectionIndex must be a whole number from 0.`);
        else if (sectionCount && (im.sectionIndex as number) >= sectionCount)
          errors.push(`${n} points to section ${(im.sectionIndex as number) + 1}, but there are only ${sectionCount} sections.`);
        if (typeof im.optional !== 'boolean') errors.push(`${n}'s optional must be true or false.`);
        if (isStr(im.description)) im.description = im.description.trim();
        if (im.caption !== undefined && !isStr(im.caption)) { warnings.push(`${n}'s caption must be text. Ignored it.`); delete im.caption; }
        const extraIm = Object.keys(im).filter((k) => !IMAGE_KEYS.includes(k));
        if (extraIm.length) warnings.push(`${n}: ignored unknown field(s) ${extraIm.join(', ')}.`);
      });
    }
  }

  for (const k of ['openQuestions', 'assumptions'] as const)
    if (k in data && (!Array.isArray(data[k]) || !(data[k] as unknown[]).every(isStr)))
      errors.push(`${k} must be a list of text (use [] for none).`);

  if ('facts' in data) {
    if (!Array.isArray(data.facts)) errors.push('facts must be a list (use [] for none).');
    else data.facts.forEach((f, i) => {
      if (!isObj(f) || !nonEmpty(f.label) || !nonEmpty(f.value)) errors.push(`Fact ${i + 1} needs both a label and a value.`);
      else delete f.handAdded; // hand-added is this app's marker, never the AI's; normalize would drop it anyway
    });
  }

  if (!errors.length && pt === 'caseStudy') {
    const secs = data.sections as { heading: string | null; body: string }[];
    if (!secs.some((s) => /outcome|result|impact|what shipped/i.test(s.heading ?? '')))
      warnings.push('This case study has no outcome section. Clients look for the result first.');
  }

  if (errors.length) return { ok: false, errors, warnings };
  const mined: Record<string, string> = {};
  if (isObj(data.answers))
    for (const [k, v] of Object.entries(data.answers))
      if (isStr(v) && v.trim()) mined[k] = v.trim();
  return { ok: true, page: normalize(data as unknown as PortfolioPageV1), warnings, ...(Object.keys(mined).length ? { answers: mined } : {}) };
}

/** Keep only schema fields, trimmed, in a stable key order. */
function normalize(p: PortfolioPageV1): PortfolioPageV1 {
  const sections: PortfolioPageV1['sections'] = p.sections.map((s) => ({
    ...(s.id ? { id: s.id } : {}),
    heading: s.heading?.trim() || null, body: s.body.trim(), width: s.width ?? 12,
    ...(s.headingLevel && s.headingLevel !== 2 && s.heading?.trim() ? { headingLevel: s.headingLevel } : {}),
    ...(s.bodyStyle && s.bodyStyle !== 'normal' ? { bodyStyle: s.bodyStyle } : {}),
    ...(s.breakBefore === true ? { breakBefore: true } : {}),
  }));
  // Key facts become quarter-width text blocks after the intro. Only case
  // studies have them; facts sent for other pages are dropped.
  const factBlocks = p.pageType === 'caseStudy'
    ? factSections(p.facts ?? [], new Set(sections.map((s) => s.id).filter(Boolean) as string[]))
    : [];
  const insertAt = factInsertAt(sections);
  sections.splice(insertAt, 0, ...factBlocks);
  return {
    schemaVersion: 1,
    pageType: p.pageType,
    slug: p.slug,
    title: p.title.trim(),
    ...(p.subtitle?.trim() ? { subtitle: p.subtitle.trim() } : {}),
    metaDescription: p.metaDescription.trim(),
    navLabel: p.navLabel.trim(),
    includeInNav: p.includeInNav,
    sections,
    images: p.images.map((i) => ({
      id: i.id, suggestedShot: i.suggestedShot.trim(), purpose: i.purpose,
      ...(i.description?.trim() ? { description: i.description.trim() } : {}),
      width: i.width ?? defaultWidth(i.purpose),
      ...(i.outline === false ? { outline: false } : {}),
      ...(i.breakBefore === true ? { breakBefore: true } : {}),
      ...(i.beforeSection === true ? { beforeSection: true } : {}),
      ...(i.caption?.trim() ? { caption: i.caption.trim() } : {}),
      alt: i.alt.trim(),
      sectionIndex: i.sectionIndex >= insertAt ? i.sectionIndex + factBlocks.length : i.sectionIndex,
      optional: i.optional,
    })),
    openQuestions: [...p.openQuestions],
    assumptions: [...p.assumptions],
    facts: [],
  };
}
