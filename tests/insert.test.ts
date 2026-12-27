import { describe, expect, it } from 'vitest';
import { extractHandback } from '../src/core/extract.ts';
import { blankPage, insertImage, insertSection } from '../src/core/edit.ts';
import { migratePage } from '../src/core/migrate.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { dropRemoved } from '../src/core/remove.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const cs = (p = filledExample()) => p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
const raw = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';

describe('insertSection', () => {
  it('inserts a blank block that never becomes the intro, and moves later images down', () => {
    const p = cs();
    const res = insertSection(p, 2);
    expect(res.error).toBeUndefined();
    expect(res.index).toBe(2);
    const s = res.page.sections[2];
    expect(s.heading).toBe('');
    expect(s.body).toBe('');
    expect(s.handAdded).toBe(true);
    expect(res.page.sections).toHaveLength(p.sections.length + 1);
    expect(res.page.sections[3].heading).toBe('Approach');
    // Images on the inserted section or after it move down one.
    expect(res.page.images.find((im) => im.id === 'van-research')!.sectionIndex).toBe(3);
    expect(res.page.images.find((im) => im.id === 'prototype')!.sectionIndex).toBe(4);
    expect(res.page.images.find((im) => im.id === 'hero')!.sectionIndex).toBe(0);
    // The original page is untouched.
    expect(p.sections).toHaveLength(6);
    expect(p.images.find((im) => im.id === 'van-research')!.sectionIndex).toBe(2);
  });

  it('renumbers hand-edit paths at or after the insert, and leaves earlier ones alone', () => {
    const p = cs();
    const res = insertSection(p, 2);
    expect(res.mapPath('sections.1.body')).toBe('sections.1.body');
    expect(res.mapPath('sections.2.body')).toBe('sections.3.body');
    expect(res.mapPath('sections.5.body')).toBe('sections.6.body');
    expect(res.mapPath('title')).toBe('title');
    expect(res.mapPath('images.hero.alt')).toBe('images.hero.alt');
  });

  it('clamps the index to the page', () => {
    const p = cs();
    expect(insertSection(p, 99).index).toBe(p.sections.length);
    expect(insertSection(p, -3).index).toBe(1);
  });

  it('inserting at the top keeps the intro pinned and puts the new block after it', () => {
    const p = cs();
    const res = insertSection(p, 0);
    expect(res.error).toBeUndefined();
    expect(res.index).toBe(1);
    expect(res.page.sections[0].heading).toBeNull();
    expect(res.page.sections[0].body).toContain('Helion Tools asked');
    expect(res.page.sections[1].heading).toBe('');
    expect(res.page.sections[1].body).toBe('');
    expect(res.page.sections[1].handAdded).toBe(true);
    expect(res.page.sections).toHaveLength(p.sections.length + 1);
    expect(res.page.images.find((im) => im.id === 'hero')!.sectionIndex).toBe(0);
    expect(res.page.images.find((im) => im.id === 'van-research')!.sectionIndex).toBe(3);
    expect(res.page.images.find((im) => im.id === 'prototype')!.sectionIndex).toBe(4);
    expect(res.mapPath('sections.0.body')).toBe('sections.0.body');
    expect(res.mapPath('sections.1.body')).toBe('sections.2.body');
  });
});

describe('insertImage', () => {
  it('adds an image spot on the section above the zone, not a new section', () => {
    const p = cs();
    const res = insertImage(p, 3); // zone before the Prototyping row
    expect(res.error).toBeUndefined();
    expect(res.sectionIndex).toBe(2);
    expect(res.createdSection).toBe(false);
    expect(res.page.sections).toHaveLength(p.sections.length);
    const im = res.page.images[res.imageIndex];
    expect(im.purpose).toBe('inline');
    expect(im.suggestedShot).toBe('Add a photo');
    expect(im.alt).toBe('Photo');
    expect(im.optional).toBe(false);
    expect(im.width).toBe(12);
    expect(im.sectionIndex).toBe(2);
    expect(im.handAdded).toBe(true);
    expect(im.id).toMatch(/^added-/);
  });

  it('a zone at the very top attaches to the first section', () => {
    const res = insertImage(cs(), 0);
    expect(res.sectionIndex).toBe(0);
    expect(res.createdSection).toBe(false);
  });

  it('two image inserts get different ids, and never an AI id', () => {
    const p = cs();
    const a = insertImage(p, 2);
    const b = insertImage(a.page, 2);
    expect(a.imageId).not.toBe(b.imageId);
    expect(p.images.map((im) => im.id)).not.toContain(a.imageId);
    expect(p.images.map((im) => im.id)).not.toContain(b.imageId);
  });

  it('a page with no sections gets a blank one first, so the image has somewhere to sit', () => {
    const blank = blankPage('caseStudy', []);
    const res = insertImage(blank, 0);
    expect(res.createdSection).toBe(true);
    expect(res.sectionIndex).toBe(0);
    expect(res.page.sections).toHaveLength(1);
    expect(res.page.sections[0]).toMatchObject({ heading: '', body: '', handAdded: true });
    expect(res.page.sections[0].id).toMatch(/^sec-/);
    expect(res.page.images).toHaveLength(1);
    expect(res.page.images[0].sectionIndex).toBe(0);
  });
});

describe('key facts become text blocks', () => {
  it('a reply with legacy facts converts them to quarter-width H5 blocks after the intro', () => {
    const o = raw();
    o.facts = [{ label: 'Role', value: 'Lead designer' }, { label: 'Year', value: '2024' }];
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.facts).toEqual([]);
    expect(r.page.sections[1]).toMatchObject({ id: 'fact-role', heading: 'Role', body: 'Lead designer', width: 3, headingLevel: 5 });
    expect(r.page.sections[2]).toMatchObject({ id: 'fact-year', heading: 'Year', body: '2024', width: 3, headingLevel: 5 });
    expect(r.page.sections[3].heading).toBe('The problem');
    expect(r.page.images.find((im) => im.id === 'van-research')!.sectionIndex).toBe(4);
  });

  it('saved facts migrate to blocks on case studies and drop elsewhere', () => {
    const p = cs();
    p.facts = [{ label: 'Role', value: 'Lead designer' }];
    const migrated = migratePage(p, []);
    expect(migrated.facts).toEqual([]);
    expect(migrated.sections[1]).toMatchObject({ heading: 'Role', body: 'Lead designer', width: 3, headingLevel: 5 });
    const home = filledExample().pages.find((d) => d.pageType === 'home')!.content!;
    home.facts = [{ label: 'Years', value: '30' }];
    expect(migratePage(home, []).facts).toEqual([]);
    expect(migratePage(home, []).sections.some((x) => x.heading === 'Years')).toBe(false);
  });
});

describe('blankPage', () => {
  it('is a real empty page: Untitled, no blocks, header only', () => {
    const b = blankPage('caseStudy', []);
    expect(b).toEqual({
      schemaVersion: 1,
      pageType: 'caseStudy',
      slug: 'untitled',
      title: 'Untitled',
      metaDescription: '',
      navLabel: 'Untitled',
      includeInNav: true,
      sections: [],
      images: [],
      openQuestions: [],
      assumptions: [],
      facts: [],
    });
  });

  it('makes the slug and title unique among the pages already there', () => {
    expect(blankPage('caseStudy', ['untitled']).slug).toBe('untitled-2');
    expect(blankPage('caseStudy', ['untitled']).title).toBe('Untitled 2');
    expect(blankPage('caseStudy', ['untitled', 'untitled-2']).slug).toBe('untitled-3');
    expect(blankPage('caseStudy', ['pocket-loop']).slug).toBe('untitled');
  });
});

describe('hand-added blocks survive a revise', () => {
  // The current page has a hand-added section at index 2, a hand-added
  // image on the "Approach" section, and a hand-added fact, all recorded
  // as hand-edited. (Inserting the section first moves Approach to 3,
  // so the image goes in at zone 4, the section above it.)
  const withHandAdded = (): { page: PortfolioPageV1; edited: string[] } => {
    let page = cs();
    const sec = insertSection(page, 2);
    page = sec.page;
    const img = insertImage(page, 4);
    page = img.page;
    const edited = [
      'sections.2.heading', 'sections.2.body',
      `images.${img.imageId}.alt`, `images.${img.imageId}.suggestedShot`,
    ];
    return { page, edited };
  };

  it('a hand-added section and image survive a revise that rewrites the AI sections', () => {
    const { page, edited } = withHandAdded();
    const ai = structuredClone(raw());
    ai.sections[1].body = 'AI rewrote the problem.';
    ai.sections[4].body = 'AI rewrote the molding.';
    const m = mergeRevision(page, ai, edited);
    expect(m.page.sections[2]).toMatchObject({ heading: '', body: '', handAdded: true });
    expect(m.page.sections[1].body).toBe('AI rewrote the problem.');
    expect(m.page.sections[5].body).toBe('AI rewrote the molding.');
    const im = m.page.images.find((x) => x.handAdded);
    expect(im).toBeDefined();
    expect(im!.sectionIndex).toBe(3);
    expect(m.page.sections[im!.sectionIndex].heading).toBe('Approach');
    expect(im!.purpose).toBe('inline');
    // No spurious conflicts: the hand-added blocks agree with themselves.
    expect(m.conflicts.map((c) => c.path)).not.toContain('sections.2.body');
    expect(m.edited).toEqual(expect.arrayContaining(edited));
  });

  it('positions are preserved, clamped to the merged page', () => {
    const { page, edited } = withHandAdded();
    // The AI drops the first two sections, so the merged page is shorter.
    const ai = structuredClone(raw());
    ai.sections = ai.sections.slice(2);
    ai.images = ai.images.filter((im: { sectionIndex: number }) => im.sectionIndex >= 2)
      .map((im: { sectionIndex: number }) => ({ ...im, sectionIndex: im.sectionIndex - 2 }));
    const m = mergeRevision(page, ai, edited);
    // The hand-added section was at 2; the merged page has 4 AI sections, so it stays at 2.
    expect(m.page.sections[2]).toMatchObject({ heading: '', body: '', handAdded: true });
    expect(m.page.sections).toHaveLength(5);
    const im = m.page.images.find((x) => x.handAdded);
    expect(im).toBeDefined();
    expect(im!.sectionIndex).toBeGreaterThanOrEqual(0);
    expect(im!.sectionIndex).toBeLessThan(m.page.sections.length);
  });

  it('a hand-added image stays on its section when nothing before it is dropped', () => {
    const { page, edited } = withHandAdded();
    const ai = structuredClone(raw());
    ai.title = 'Pocket Loop, revised';
    const m = mergeRevision(page, ai, edited);
    const im = m.page.images.find((x) => x.handAdded)!;
    expect(im.sectionIndex).toBe(3);
    expect(m.page.sections[im.sectionIndex].heading).toBe('Approach');
    expect(m.page.title).toBe('Pocket Loop, revised');
  });
});

describe('extract strips the handAdded marker', () => {
  it('an AI reply that echoes handAdded comes back without it, and without a warning', () => {
    const o = raw();
    o.sections[1].handAdded = true;
    o.images[1].handAdded = true;
    o.facts = [{ label: 'Role', value: 'Lead', handAdded: true }];
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections[1]).not.toHaveProperty('handAdded');
    expect(r.page.images[1]).not.toHaveProperty('handAdded');
    expect(r.page.sections[1]).not.toHaveProperty('handAdded');
    expect(r.warnings.join('\n')).not.toMatch(/handAdded/);
  });
});
