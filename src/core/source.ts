import type { PageDraft, PortfolioPageV1, Section } from './types.ts';
import { pageTypeLabel } from './questions.ts';

export type SourceChoice = 'keep' | 'improve';

/** True when this page starts from pasted writing instead of answers. */
export const fromSource = (d: PageDraft): boolean =>
  d.startPath === 'paste' && !!(d.sourceText ?? '').trim();

const slugify = (s: string): string =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';

/**
 * Animal mode, no AI: split pasted writing into blocks. A short first line
 * is the title. A short line on its own, followed by a paragraph, is a
 * heading. Everything else is body text, words unchanged.
 */
export function pageFromSource(d: PageDraft): PortfolioPageV1 {
  const text = (d.sourceText ?? '').replace(/\r\n?/g, '\n').trim();
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let title = pageTypeLabel(d.pageType, 'consultant');
  const first = paras[0] ?? '';
  if (first && !first.includes('\n') && first.length <= 80 && paras.length > 1) {
    title = first.replace(/^#+\s*/, '');
    paras.shift();
  }
  const sections: Section[] = [];
  for (const p of paras) {
    const lines = p.split('\n').map((l) => l.trim()).filter(Boolean);
    const head = lines[0]?.replace(/^#+\s*/, '');
    if (lines.length > 1 && head && head.length <= 60 && !/[.!?]$/.test(head)) {
      sections.push({ heading: head, body: lines.slice(1).join('\n') });
    } else if (lines.length === 1 && head && head.length <= 60 && sections.length && !/[.!?]$/.test(head)) {
      sections.push({ heading: head, body: '' });
    } else {
      sections.push({ heading: sections.length ? null : null, body: p });
    }
  }
  if (!sections.length) sections.push({ heading: null, body: text });
  if (sections[0].heading) sections.unshift({ heading: null, body: '' });
  const firstBody = sections.find((s) => s.body)?.body ?? title;
  return {
    schemaVersion: 1,
    pageType: d.pageType,
    slug: d.pageType === 'home' ? 'index' : slugify(title),
    title,
    metaDescription: firstBody.replace(/\s+/g, ' ').slice(0, 160),
    navLabel: title,
    includeInNav: d.pageType !== 'home',
    sections,
    images: [],
    openQuestions: [],
    assumptions: [],
    facts: [],
  };
}
