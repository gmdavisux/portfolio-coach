// Animal mode, no AI: the answers themselves become the page.
// Known fields land where they belong (headline, subtitle, intro,
// headed sections, image slots); free text inside an answer is split
// by the shared parser rules (blank-line paragraphs, markdown or
// short-line headings, lists, metric lines). Deterministic, words
// exact, nothing invented or rewritten. Steering and must-stay-private
// answers are never published. Section ids are deterministic per
// answer, so updating from changed answers merges against hand edits
// exactly like an AI revise: hand edits stay, conflicts are named.
import type { ImageSlot, PageDraft, PortfolioPageV1, PresentAs, Section } from './types.ts';
import { pageTypeLabel, questionsFor } from './questions.ts';
import { linkify, parseTextChunks, slugify, splitFirstSentence, splitListItems, uniqueSlug } from './source.ts';
import { stripInline } from './markdown.ts';

export interface AnimalOptions {
  workType?: string;
  presentAs?: PresentAs;
  takenSlugs?: string[];
}

const clean = (s: string | undefined): string => (s ?? '').trim();
const oneLine = (s: string | undefined): string => stripInline(s ?? '').replace(/\s+/g, ' ').trim();

class Builder {
  sections: Section[] = [];
  images: ImageSlot[] = [];
  private imageIds = new Set<string>();

  constructor(private presentAs: PresentAs) {}

  /** The intro/lede block: always sections[0] with no heading, so it
   *  is editable in the header row even when empty. */
  intro(text: string): void {
    const chunks = parseTextChunks(text);
    const first = chunks[0];
    this.sections.push({
      id: 'animal-intro', heading: null,
      body: first && first.heading === null ? first.body : '',
      ...(first?.bodyStyle ? { bodyStyle: first.bodyStyle } : {}),
    });
    const rest = first && first.heading === null ? chunks.slice(1) : chunks;
    rest.forEach((c, i) => this.pushChunk('intro', i + 1, c));
  }

  private pushChunk(key: string, i: number, c: ReturnType<typeof parseTextChunks>[number]): void {
    this.sections.push({
      id: `animal-${key}-${i}`,
      heading: c.heading,
      body: c.body,
      ...(c.headingLevel ? { headingLevel: c.headingLevel } : {}),
      ...(c.bodyStyle ? { bodyStyle: c.bodyStyle } : {}),
    });
  }

  /** An answer as headed section(s). The first chunk takes the
   *  answer's heading unless the writing brought its own. */
  answer(key: string, heading: string, text: string, opts: { listLike?: boolean; lead?: boolean } = {}): void {
    if (!clean(text)) return;
    const chunks = parseTextChunks(text, { listLike: opts.listLike });
    chunks.forEach((c, i) => {
      const chunk = i === 0 && c.heading === null ? { ...c, heading } : c;
      if (opts.lead && i === 0 && !chunk.bodyStyle) chunk.bodyStyle = 'lead';
      this.pushChunk(key, i, chunk);
    });
  }

  /** An answer with no heading of its own (a closing personal line). */
  plain(key: string, text: string, bodyStyle?: Section['bodyStyle']): void {
    if (!clean(text)) return;
    parseTextChunks(text).forEach((c, i) => {
      this.pushChunk(key, i, bodyStyle && i === 0 && !c.bodyStyle ? { ...c, bodyStyle } : c);
    });
  }

  /** A described image becomes a slot to fill, attached to a section. */
  image(id: string, description: string, sectionIndex: number, optional = false): void {
    const shot = oneLine(description);
    if (!shot) return;
    let unique = id;
    for (let i = 2; this.imageIds.has(unique); i++) unique = `${id}-${i}`;
    this.imageIds.add(unique);
    this.images.push({
      id: unique,
      suggestedShot: shot,
      purpose: 'inline',
      alt: shot,
      sectionIndex: Math.max(0, Math.min(sectionIndex, this.sections.length - 1)),
      optional,
    });
  }

  /** Index of the section whose heading matches, else the last one. */
  sectionMatching(re: RegExp): number {
    const i = this.sections.findIndex((s) => s.heading && re.test(s.heading));
    return i >= 0 ? i : this.sections.length - 1;
  }

  label(pageType: PageDraft['pageType'], id: string, fallback: string): string {
    return questionsFor(pageType, this.presentAs).find((q) => q.id === id)?.label ?? fallback;
  }
}

/** Split a described-images answer into one slot per described image.
 *  Descriptions run longer than list items, so commas split on length
 *  alone here; a sentence stays one described image. */
function imageDescriptions(text: string | undefined): string[] {
  const items = splitListItems(text);
  if (items) return items;
  const t = clean(text).replace(/\.$/, '');
  if (t && !/[.!?]/.test(t)) {
    const parts = t.split(/\s*[,;]\s*/).map((x) => x.replace(/^and\s+/i, '').trim()).filter(Boolean);
    if (parts.length >= 3 && parts.every((x) => x.length <= 90)) return parts;
  }
  return clean(text) ? [clean(text)] : [];
}

export function pageFromAnswers(d: PageDraft, opts: AnimalOptions = {}): PortfolioPageV1 {
  const a = d.answers ?? {};
  const presentAs = opts.presentAs ?? 'consultant';
  const b = new Builder(presentAs);
  let title = pageTypeLabel(d.pageType, presentAs);
  let subtitle: string | undefined;
  let navLabel = title;
  let slug = d.pageType === 'home' ? 'index' : slugify(title);

  if (d.pageType === 'home') {
    const whatWho = clean(a.whatWho);
    const { first, rest } = splitFirstSentence(whatWho);
    // The value line is the headline when it fits as one; otherwise
    // the person's name heads the page and the full answer is intro.
    if (first && first.length <= 120) {
      title = oneLine(first);
      b.intro(rest);
    } else {
      title = oneLine(a.name) || title;
      b.intro(whatWho);
    }
    subtitle = oneLine(a.subhead) || undefined;
    navLabel = 'Home';
    b.answer('wantedClients', b.label('home', 'wantedClients', 'Clients wanted'), a.wantedClients, { listLike: true });
    b.image('hero', a.heroImage, 0, true);
  } else if (d.pageType === 'about') {
    subtitle = oneLine(a.namedCredential) || undefined;
    b.intro(a.whoYou);
    b.answer('whoHelp', b.label('about', 'whoHelp', 'Who you help'), a.whoHelp);
    b.answer('services', b.label('about', 'services', 'Services'), a.services, { listLike: true });
    b.answer('background', 'Background', a.background);
    b.answer('tools', 'Tools', a.tools, { listLike: true });
    b.plain('personalLine', a.personalLine, 'lead');
    b.image('headshot', a.photo, 0, true);
  } else if (d.pageType === 'contact') {
    title = 'Contact';
    navLabel = 'Contact';
    subtitle = oneLine(a.location) || undefined;
    b.intro(a.howStart);
    if (clean(a.email)) b.answer('email', 'Email', a.email);
    if (clean(a.links)) {
      const items = splitListItems(a.links) ?? [clean(a.links)];
      b.answer('links', b.label('contact', 'links', 'Professional links'),
        items.map((x) => `- ${linkify(x)}`).join('\n'));
    }
    if (clean(a.resume)) {
      b.answer('resume', b.label('contact', 'resume', 'Resume or capability sheet'), linkify(clean(a.resume)));
    }
    if (clean(a.location) && !subtitle) b.answer('location', 'Location', a.location);
  } else {
    // Case study. Client and year ride in the subtitle; the role is
    // the intro, so the header says who did what before the story.
    title = oneLine(a.projectName) || title;
    navLabel = title;
    slug = uniqueSlug(title, opts.takenSlugs ?? []);
    subtitle = [oneLine(a.client), oneLine(a.yearDuration)].filter(Boolean).join(' · ') || undefined;
    b.intro(a.role);
    b.answer('problem', 'The problem', a.problem);
    b.answer('reframe', 'The real problem', a.reframe);
    b.answer('constraints', 'Constraints', a.constraints);
    b.answer('research', 'Research', a.research);
    b.answer('concepts', 'Concepts and sketches', a.concepts);
    b.answer('cad', 'CAD and prototyping', a.cad);
    b.answer('dfm', 'Manufacturing and DFM', a.dfm);
    b.answer('outcome', 'Outcome', a.outcome);
    b.answer('results', 'Results', a.results, { lead: true });
    b.answer('testimonial', 'Testimonial', a.testimonial);
    // Described images become slots: the first is the hero on the
    // intro, the rest attach near the section they sound like.
    imageDescriptions(a.imagesHave).forEach((shot, i) => {
      const where = i === 0 ? 0
        : /research|interview|van|user/i.test(shot) ? b.sectionMatching(/research/i)
        : /sketch|concept/i.test(shot) ? b.sectionMatching(/concept/i)
        : /cad|render|model|prototype|print/i.test(shot) ? b.sectionMatching(/cad|prototyp/i)
        : /production|final|shipped|in use/i.test(shot) ? b.sectionMatching(/outcome/i)
        : b.sections.length - 1;
      b.image(i === 0 ? 'hero' : `image-${i + 1}`, shot, where, i > 0);
    });
  }

  if (!b.sections.length) b.intro('');
  const firstBody = b.sections.find((s) => s.body)?.body ?? '';
  const meta = oneLine(firstBody) || [title, subtitle, clean(opts.workType)].filter(Boolean).join(' · ');
  return {
    schemaVersion: 1,
    pageType: d.pageType,
    slug,
    title,
    ...(subtitle ? { subtitle } : {}),
    metaDescription: meta.slice(0, 160),
    navLabel,
    includeInNav: d.pageType !== 'home',
    sections: b.sections,
    images: b.images,
    openQuestions: [],
    assumptions: [],
    facts: [],
  };
}
