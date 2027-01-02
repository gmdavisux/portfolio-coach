import type { PageDraft, PortfolioPageV1, Section } from './types.ts';
import { pageTypeLabel } from './questions.ts';
import { stripInline } from './markdown.ts';

export type SourceChoice = 'keep' | 'improve';

/** True when this page starts from pasted writing instead of answers. */
export const fromSource = (d: PageDraft): boolean =>
  d.startPath === 'paste' && !!(d.sourceText ?? '').trim();

export const slugify = (s: string): string =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';

/** A slug no other page is using: base, base-2, base-3... */
export function uniqueSlug(base: string, taken: string[] = []): string {
  const root = slugify(base);
  if (!taken.includes(root)) return root;
  for (let i = 2; ; i++) if (!taken.includes(`${root}-${i}`)) return `${root}-${i}`;
}

export interface ParsedChunk {
  heading: string | null;
  body: string;
  headingLevel?: Section['headingLevel'];
  bodyStyle?: Section['bodyStyle'];
}

const cleanHeading = (s: string): string =>
  stripInline(s.replace(/^#+\s*/, '').replace(/\s+#+\s*$/, '').trim()).trim();

/** A line that reads as a heading on its own: short, few words, no
 *  sentence-ending punctuation, not a list item, link, or metric. */
export function looksLikeHeading(line: string): boolean {
  const s = line.trim();
  if (!s || s.length > 60) return false;
  if (/^([-*+]|\d+[.)])\s+/.test(s)) return false;
  if (/[.!?;:]$/.test(s)) return false;
  if (/https?:|www\.|@/.test(s)) return false;
  if (isMetricLine(s)) return false;
  return s.split(/\s+/).length <= 8;
}

/** A short line carrying a number that reads as a result: a percent, a
 *  multiplier, money, or a number with a unit. Promoted to a lead
 *  Results block; the person reviews and edits, so a wrong guess is
 *  cheap to undo in the inspector. */
export function isMetricLine(line: string): boolean {
  const s = line.trim();
  if (!s || s.length > 110 || s.split(/\s+/).length > 16) return false;
  return /\d+(?:\.\d+)?\s*%/.test(s)
    || /\b\d+(?:\.\d+)?\s*(?:x|×|times)\b/i.test(s)
    || /[$£€]\s?\d/.test(s)
    || /\b\d+(?:\.\d+)?\s*(?:minutes?|hours?|days?|weeks?|months?|seconds?|users?|customers?|clients?|orders?|sales?|leads?|downloads?|signups?|points?)\b/i.test(s);
}

/** Bare addresses become links; the visible words stay exactly as
 *  typed. One pass, so a link just made is never re-matched, and an
 *  existing markdown link passes through untouched. */
export function linkify(text: string): string {
  const re = /(\[[^\]]+\]\([^)\s]+\))|(?<![\w@.(\[])([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})(?![\w@])|(?<![\w(\[])(https?:\/\/[^\s)]+|www\.[^\s)]+)|(?<![\w(\[/])((?:[a-z0-9-]+\.)+(?:com|org|net|io|co|dev|me|us|edu|gov)(?:\/[^\s)]*)?)/gi;
  return text.replace(re, (m, md, email, url, domain) => {
    if (md) return md;
    if (email) return `[${email}](mailto:${email})`;
    const raw = url ?? domain;
    const trail = /[.,;:!?]$/.test(raw) ? raw.slice(-1) : '';
    const shown = trail ? raw.slice(0, -1) : raw;
    const href = /^https?:/i.test(shown) ? shown : `https://${shown}`;
    return `[${shown}](${href})${trail}`;
  });
}

const LIST_RE = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;

/**
 * Split free writing into heading/body chunks, deterministically.
 * Markdown is honored when present (headings, lists, bold, italic,
 * links ride through in the body), never required: blank lines split
 * paragraphs, a short standalone line becomes a heading, list lines
 * stay a list, a "Label:" line heads its text, and a metric line is
 * promoted to a lead Results block. Words are never rewritten.
 */
export function parseTextChunks(text: string, opts: { listLike?: boolean } = {}): ParsedChunk[] {
  const normalized = (text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  if (opts.listLike) {
    const items = splitListItems(normalized);
    if (items) return [{ heading: null, body: items.map((x) => `- ${linkify(x)}`).join('\n') }];
  }
  const lines = normalized.split('\n');
  const chunks: ParsedChunk[] = [];
  let heading: string | null = null;
  let headingLevel: Section['headingLevel'];
  let body: string[] = [];

  const flush = () => {
    const b = body.join('\n').trim();
    if (heading !== null || b) {
      chunks.push({ heading, body: linkify(b), ...(headingLevel ? { headingLevel } : {}) });
    }
    heading = null; headingLevel = undefined; body = [];
  };
  const startHeading = (h: string, level?: Section['headingLevel']) => {
    flush();
    heading = cleanHeading(h);
    headingLevel = level;
  };

  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (/^```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) { body.push(raw); continue; }
    if (!line) {
      // Blank line: paragraph break. A heading waiting for its body
      // stays waiting; a body already written becomes its own chunk.
      if (body.some((x) => x.trim())) flush();
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) { flush(); continue; }
    const md = /^(#{1,6})\s+(.+)$/.exec(line);
    if (md) {
      const level = Math.min(5, Math.max(2, md[1].length)) as Section['headingLevel'];
      startHeading(md[2], level === 2 ? undefined : level);
      continue;
    }
    // Setext heading: a short line underlined with === or ---.
    const next = (lines[i + 1] ?? '').trim();
    if (/^(=+|-+)$/.test(next) && looksLikeHeading(line)) {
      startHeading(line);
      i++;
      continue;
    }
    const unquoted = line.replace(/^>\s?/, '');
    // "Label: the text" heads its own block when the label is short.
    const label = /^([A-Za-z][A-Za-z0-9 '&/-]{1,34}):\s+(.+)$/.exec(unquoted);
    const atBlockStart = body.every((x) => !x.trim());
    if (label && atBlockStart && !/^(https?|mailto)$/i.test(label[1])
      && /^[A-Z][A-Za-z0-9'&/-]*(\s+([A-Z][A-Za-z0-9'&/-]*|and|of|the|for|&))*$/.test(label[1])) {
      startHeading(label[1]);
      body.push(label[2]);
      continue;
    }
    if (isMetricLine(unquoted) && atBlockStart) {
      const metricHeading = heading ?? 'Results';
      heading = null; headingLevel = undefined;
      chunks.push({ heading: metricHeading, body: linkify(unquoted), bodyStyle: 'lead' });
      continue;
    }
    // A short line on its own, at a block start, with more text after
    // it (or nothing after it, once a body exists) is a heading.
    const restHasText = lines.slice(i + 1).some((x) => x.trim());
    if (atBlockStart && looksLikeHeading(unquoted)
      && (restHasText || chunks.length > 0 || heading !== null)) {
      // But a lone short answer with nothing after it stays body text:
      // it is the whole answer, not a heading over nothing.
      if (restHasText || chunks.length > 0) {
        startHeading(unquoted);
        continue;
      }
    }
    body.push(unquoted);
  }
  flush();
  // A trailing heading with no body and nothing after it was probably
  // a short final paragraph; keep it as a heading only when other
  // chunks exist (it may head a block the person fills in).
  return chunks.filter((c) => c.heading !== null || c.body);
}

/** Comma/semicolon/line lists for list-like answers (services, tools,
 *  clients, links). Returns null when the text reads as prose. */
export function splitListItems(text: string | undefined): string[] | null {
  const t = (text ?? '').trim().replace(/\.$/, '');
  if (!t) return null;
  const byLine = t.split('\n').map((x) => x.trim().replace(/^[-*+]\s+/, '')).filter(Boolean);
  if (byLine.length >= 2 && byLine.every((x) => x.length <= 90)) return byLine;
  if (/[.!?]/.test(t)) return null;
  const parts = t.split(/\s*[,;]\s*/).map((x) => x.replace(/^and\s+/i, '').trim()).filter(Boolean);
  if (parts.length >= 3 && parts.every((x) => x.length <= 70 && x.split(/\s+/).length <= 8)) return parts;
  return null;
}

/** First sentence of a text, and the rest. Exact words, split only. */
export function splitFirstSentence(text: string | undefined): { first: string; rest: string } {
  // Line breaks survive: the rest may carry markdown headings whose
  // body sits on the next line.
  const t = (text ?? '').trim();
  const m = /^([\s\S]{10,140}?[.!?])\s+([\s\S]+)$/.exec(t);
  if (!m) return { first: t, rest: '' };
  return { first: m[1].replace(/\s+/g, ' '), rest: m[2] };
}

/**
 * Animal mode, no AI: split pasted writing into blocks. A short first
 * line is the title. Headings, lists, and metric lines follow the
 * shared parser rules. Everything else is body text, words unchanged.
 * Section ids are deterministic, so a rerun merges against hand edits
 * the same way an AI revise does.
 */
export function pageFromSource(d: PageDraft, takenSlugs: string[] = []): PortfolioPageV1 {
  const text = (d.sourceText ?? '').replace(/\r\n?/g, '\n').trim();
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let title = pageTypeLabel(d.pageType, 'consultant');
  let rest = text;
  const first = paras[0] ?? '';
  const firstLine = first.split('\n')[0]?.trim() ?? '';
  if (first && paras.length > 1 && looksLikeHeading(firstLine)
    && (first === firstLine || /^#{1,6}\s+/.test(firstLine))) {
    title = cleanHeading(firstLine);
    rest = text.slice(text.indexOf(firstLine) + firstLine.length).trim();
  }
  const chunks = parseTextChunks(rest);
  const sections: Section[] = chunks.map((c, i) => ({
    id: `animal-source-${i}`,
    heading: c.heading,
    body: c.body,
    ...(c.headingLevel ? { headingLevel: c.headingLevel } : {}),
    ...(c.bodyStyle ? { bodyStyle: c.bodyStyle } : {}),
  }));
  if (!sections.length) sections.push({ id: 'animal-source-0', heading: null, body: linkify(text) });
  if (sections[0].heading) sections.unshift({ id: 'animal-intro', heading: null, body: '' });
  const firstBody = sections.find((s) => s.body)?.body ?? title;
  return {
    schemaVersion: 1,
    pageType: d.pageType,
    slug: d.pageType === 'home' ? 'index' : uniqueSlug(title, takenSlugs),
    title,
    metaDescription: stripInline(firstBody).replace(/\s+/g, ' ').slice(0, 160),
    navLabel: title,
    includeInNav: d.pageType !== 'home',
    sections,
    images: [],
    openQuestions: [],
    assumptions: [],
    facts: [],
  };
}
