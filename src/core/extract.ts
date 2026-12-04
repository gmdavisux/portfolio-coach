// Finds the ```portfolio-page block in an AI reply, parses it, and validates it
// against schemaVersion 1. Never guesses: anything wrong becomes a friendly error.
import { PAGE_TYPES, type PageType, type PortfolioPageV1 } from './types.ts';

export const FENCE_LABEL = 'portfolio-page';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type ExtractResult =
  | { ok: true; page: PortfolioPageV1; warnings: string[] }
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
  opts: { expectedPageType?: PageType; takenSlugs?: string[] } = {},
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
  assumptions: 'assumptions list', facts: 'facts list',
};
const REQUIRED = Object.keys(FIELD_NAMES);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const nonEmpty = (x: unknown): x is string => isStr(x) && x.trim().length > 0;

export function validatePage(
  data: unknown,
  opts: { expectedPageType?: PageType; takenSlugs?: string[] } = {},
  warnings: string[] = [],
): ExtractResult {
  const errors: string[] = [];
  if (!isObj(data)) return { ok: false, errors: ['The block must be a single JSON object ({ ... }).'], warnings };

  for (const k of REQUIRED) if (!(k in data)) errors.push(`There is no ${FIELD_NAMES[k]}.`);
  const extra = Object.keys(data).filter((k) => !REQUIRED.includes(k));
  if (extra.length) warnings.push(`Ignored unknown field(s): ${extra.join(', ')}.`);

  if ('schemaVersion' in data && data.schemaVersion !== 1) errors.push('schemaVersion must be the number 1.');

  const pt = data.pageType;
  if ('pageType' in data && !PAGE_TYPES.includes(pt as PageType))
    errors.push(`Page type must be one of: ${PAGE_TYPES.join(', ')} (got ${JSON.stringify(pt)}).`);
  else if (opts.expectedPageType && pt !== opts.expectedPageType)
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
  if (nonEmpty(data.metaDescription) && data.metaDescription.length > 200)
    warnings.push('The meta description is long; search results usually cut it off around 160 characters.');
  if ('includeInNav' in data && typeof data.includeInNav !== 'boolean') errors.push('includeInNav must be true or false.');

  let sectionCount = 0;
  if ('sections' in data) {
    if (!Array.isArray(data.sections) || data.sections.length === 0) errors.push('There must be at least one section.');
    else {
      sectionCount = data.sections.length;
      data.sections.forEach((s, i) => {
        const n = `Section ${i + 1}`;
        if (!isObj(s)) return errors.push(`${n} is not an object with heading and body.`);
        if (!('heading' in s)) errors.push(`${n} has no heading (use null for none).`);
        else if (s.heading !== null && !isStr(s.heading)) errors.push(`${n}'s heading must be text or null.`);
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
        if (!['hero', 'inline', 'gallery'].includes(im.purpose as string)) errors.push(`${n}'s purpose must be hero, inline, or gallery.`);
        if (!nonEmpty(im.alt)) errors.push(`${n} has no alt text.`);
        if (!Number.isInteger(im.sectionIndex) || (im.sectionIndex as number) < 0) errors.push(`${n}'s sectionIndex must be a whole number from 0.`);
        else if (sectionCount && (im.sectionIndex as number) >= sectionCount)
          errors.push(`${n} points to section ${(im.sectionIndex as number) + 1}, but there are only ${sectionCount} sections.`);
        if (typeof im.optional !== 'boolean') errors.push(`${n}'s optional must be true or false.`);
        const extraIm = Object.keys(im).filter((k) => !['id', 'suggestedShot', 'purpose', 'alt', 'sectionIndex', 'optional'].includes(k));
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
    });
  }

  if (!errors.length && pt === 'caseStudy') {
    const secs = data.sections as { heading: string | null; body: string }[];
    if (!secs.some((s) => /outcome|result|impact|what shipped/i.test(s.heading ?? '')))
      warnings.push('This case study has no outcome section. Clients look for the result first.');
  }

  if (errors.length) return { ok: false, errors, warnings };
  return { ok: true, page: normalize(data as unknown as PortfolioPageV1), warnings };
}

/** Keep only schema fields, trimmed, in a stable key order. */
function normalize(p: PortfolioPageV1): PortfolioPageV1 {
  return {
    schemaVersion: 1,
    pageType: p.pageType,
    slug: p.slug,
    title: p.title.trim(),
    metaDescription: p.metaDescription.trim(),
    navLabel: p.navLabel.trim(),
    includeInNav: p.includeInNav,
    sections: p.sections.map((s) => ({ heading: s.heading?.trim() || null, body: s.body.trim() })),
    images: p.images.map((i) => ({
      id: i.id, suggestedShot: i.suggestedShot.trim(), purpose: i.purpose, alt: i.alt.trim(),
      sectionIndex: i.sectionIndex, optional: i.optional,
    })),
    openQuestions: [...p.openQuestions],
    assumptions: [...p.assumptions],
    facts: p.facts.map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
  };
}
