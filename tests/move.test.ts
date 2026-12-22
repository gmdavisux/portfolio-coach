import { describe, expect, it } from 'vitest';
import { canMoveSection, insertSection, moveBlock, moveSection } from '../src/core/edit.ts';
import { extractHandback } from '../src/core/extract.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const cs = (p = filledExample()) => p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
const headings = (p: PortfolioPageV1) => p.sections.map((s) => s.heading);

describe('moveSection', () => {
  it('moves a text block one step up and returns its new index', () => {
    const p = cs();
    const res = moveSection(p, 4, 'up');
    expect(res.error).toBeUndefined();
    expect(res.index).toBe(3);
    expect(headings(res.page)).toEqual([null, 'The problem', 'Approach', 'Made to be molded', 'Prototyping', 'Outcome']);
    // The original page is untouched.
    expect(headings(p)).toEqual([null, 'The problem', 'Approach', 'Prototyping', 'Made to be molded', 'Outcome']);
  });

  it('moves a text block one step down', () => {
    const p = cs();
    const res = moveSection(p, 2, 'down');
    expect(res.error).toBeUndefined();
    expect(res.index).toBe(3);
    expect(headings(res.page)).toEqual([null, 'The problem', 'Prototyping', 'Approach', 'Made to be molded', 'Outcome']);
  });

  it('moves only the heading and body text, not the images on other sections', () => {
    const p = cs();
    const res = moveSection(p, 3, 'up');
    // "Prototyping" moves up to 2; its prototype image moves with it.
    expect(res.page.images.find((im) => im.id === 'prototype')!.sectionIndex).toBe(2);
    // The images on "Approach" (now at 3) move with that section too.
    expect(res.page.images.find((im) => im.id === 'van-research')!.sectionIndex).toBe(3);
    expect(res.page.images.find((im) => im.id === 'sketches')!.sectionIndex).toBe(3);
    expect(res.page.images.find((im) => im.id === 'cad-render')!.sectionIndex).toBe(3);
    // The hero stays on the intro.
    expect(res.page.images.find((im) => im.id === 'hero')!.sectionIndex).toBe(0);
  });

  it('remaps hand-edit paths so they follow the moved block', () => {
    const p = cs();
    const res = moveSection(p, 4, 'up');
    expect(res.mapPath('sections.4.body')).toBe('sections.3.body');
    expect(res.mapPath('sections.3.body')).toBe('sections.4.body');
    expect(res.mapPath('sections.2.body')).toBe('sections.2.body');
    expect(res.mapPath('title')).toBe('title');
    expect(res.mapPath('images.hero.alt')).toBe('images.hero.alt');
    // A move removes nothing, so no path is dropped.
    expect(res.mapPath('sections.5.body')).toBe('sections.5.body');
  });

  it('cannot move the intro, and nothing can move above it', () => {
    const p = cs();
    expect(canMoveSection(p, 0, 'up')).toBe(false);
    expect(canMoveSection(p, 0, 'down')).toBe(false);
    expect(moveSection(p, 0, 'down').error).toMatch(/intro/i);
    expect(canMoveSection(p, 1, 'up')).toBe(false);
    expect(moveSection(p, 1, 'up').error).toMatch(/intro/i);
    // The section after the intro can still move down.
    expect(canMoveSection(p, 1, 'down')).toBe(true);
  });

  it('cannot move past the top or the bottom', () => {
    const p = cs();
    expect(canMoveSection(p, 1, 'up')).toBe(false);
    expect(canMoveSection(p, 5, 'down')).toBe(false);
    expect(moveSection(p, 5, 'down').error).toMatch(/bottom/i);
  });

  it('moves freely when the first section is not an intro', () => {
    const p = cs();
    const noLede = structuredClone(p);
    noLede.sections[0].heading = 'Opening';
    expect(canMoveSection(noLede, 0, 'down')).toBe(true);
    expect(canMoveSection(noLede, 1, 'up')).toBe(true);
    const res = moveSection(noLede, 1, 'up');
    expect(headings(res.page)[0]).toBe('The problem');
    expect(headings(res.page)[1]).toBe('Opening');
  });

  it('inserting a section gives it a stable id', () => {
    const p = cs();
    const res = insertSection(p, 2);
    const s = res.page.sections[2];
    expect(s.id).toMatch(/^sec-/);
    expect(s.handAdded).toBe(true);
    // Every section on the page has a different id.
    const ids = res.page.sections.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('mergeRevision keeps a hand-made order', () => {
  // The AI's revision of the page the user already had, with the ids echoed
  // (as the revise prompt asks) and the sections in the AI's order.
  const aiRevision = (p: PortfolioPageV1, mutate: (ai: PortfolioPageV1) => void = () => {}) => {
    const ai = structuredClone(p);
    mutate(ai);
    return ai;
  };

  it('keeps the person\'s order when the AI returns the old order', () => {
    const before = cs();
    const moved = moveSection(before, 4, 'up').page; // "Made to be molded" now at 3
    const ai = aiRevision(before, (a) => { a.sections[2].body = 'AI rewrote the approach.'; });
    const m = mergeRevision(moved, ai, []);
    expect(headings(m.page)).toEqual([null, 'The problem', 'Approach', 'Made to be molded', 'Prototyping', 'Outcome']);
    expect(m.page.sections[2].body).toBe('AI rewrote the approach.');
  });

  it('keeps a hand edit on the right section after a move and a revise', () => {
    const before = cs();
    const moved = moveSection(before, 4, 'up').page;
    // The person edited the body of "Made to be molded" (now at 3).
    const mine = structuredClone(moved);
    mine.sections[3].body = 'My molding text.';
    const ai = aiRevision(before, (a) => { a.sections[4].body = 'AI rewrote the molding.'; });
    const m = mergeRevision(mine, ai, ['sections.3.body']);
    expect(headings(m.page)).toEqual([null, 'The problem', 'Approach', 'Made to be molded', 'Prototyping', 'Outcome']);
    expect(m.page.sections[3].body).toBe('My molding text.');
    // The kept path points at the section in the merged page.
    expect(m.edited).toEqual(['sections.3.body']);
    expect(m.conflicts.map((c) => c.path)).toEqual(['sections.3.body']);
  });

  it('puts a section the AI added after the nearest section before it', () => {
    const before = cs();
    const moved = moveSection(before, 4, 'up').page;
    const ai = aiRevision(before, (a) => {
      // The AI adds a new section after "Approach" (its index 2) and gives it no id.
      a.sections.splice(3, 0, { heading: 'A new thought', body: 'The AI added this.', width: 12 });
    });
    const m = mergeRevision(moved, ai, []);
    expect(headings(m.page)).toEqual([null, 'The problem', 'Approach', 'A new thought', 'Made to be molded', 'Prototyping', 'Outcome']);
  });

  it('does not put a section the AI added above the intro', () => {
    const before = cs();
    const ai = aiRevision(before, (a) => {
      a.sections.unshift({ heading: 'Before the intro', body: 'The AI put this first.', width: 12 });
    });
    const m = mergeRevision(before, ai, []);
    expect(m.page.sections[0].heading).toBeNull();
    expect(headings(m.page)[1]).toBe('Before the intro');
  });

  it('does not duplicate a hand-added section the AI echoed back', () => {
    const p = cs();
    const withAdded = insertSection(p, 2).page;
    const addedId = withAdded.sections[2].id!;
    const ai = aiRevision(p, (a) => {
      // The AI echoes the hand-added section (it was in the prompt).
      a.sections.splice(2, 0, { id: addedId, heading: '', body: '', width: 12, handAdded: true } as never);
    });
    const m = mergeRevision(withAdded, ai, []);
    expect(m.page.sections.filter((s) => s.id === addedId)).toHaveLength(1);
    expect(m.page.sections[2].handAdded).toBe(true);
  });
});

describe('extractHandback section ids', () => {
  const reply = (sections: unknown[]) => '```portfolio-page\n' + JSON.stringify({
    schemaVersion: 1, pageType: 'caseStudy', slug: 'pocket-loop', title: 'Pocket Loop',
    metaDescription: 'A test.', navLabel: 'Pocket Loop', includeInNav: true,
    sections, images: [], openQuestions: [], assumptions: [], facts: [],
  }) + '\n```';

  it('keeps the id the AI echoed, so the merge can match the block', () => {
    const r = extractHandback(reply([
      { id: 'sec-aaa111', heading: null, body: 'Intro.', width: 12 },
      { id: 'sec-bbb222', heading: 'Outcome', body: 'Done.', width: 12 },
    ]), { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.page.sections.map((s) => s.id)).toEqual(['sec-aaa111', 'sec-bbb222']);
  });

  it('gives a fresh id when the AI leaves one out, and never repeats one', () => {
    const r = extractHandback(reply([
      { heading: null, body: 'Intro.', width: 12 },
      { id: 'sec-bbb222', heading: 'Outcome', body: 'Done.', width: 12 },
      { heading: 'More', body: 'Extra.', width: 12 },
    ]), { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.page.sections.map((s) => s.id);
    expect(ids[1]).toBe('sec-bbb222');
    expect(ids[0]).toMatch(/^sec-/);
    expect(ids[2]).toMatch(/^sec-/);
    expect(new Set(ids).size).toBe(3);
  });

  it('replaces a repeated id with a fresh one', () => {
    const r = extractHandback(reply([
      { id: 'sec-same', heading: null, body: 'Intro.', width: 12 },
      { id: 'sec-same', heading: 'Outcome', body: 'Done.', width: 12 },
    ]), { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.page.sections.map((s) => s.id);
    expect(ids[0]).toBe('sec-same');
    expect(ids[1]).toMatch(/^sec-/);
    expect(ids[1]).not.toBe('sec-same');
  });

  it('the worked example gets an id on every section', () => {
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy, { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.page.sections).toHaveLength(6);
    for (const s of r.page.sections) expect(s.id).toMatch(/^sec-/);
    expect(new Set(r.page.sections.map((s) => s.id)).size).toBe(6);
  });
});

describe('moveBlock (drag and drop)', () => {
  const order = (p: PortfolioPageV1) => {
    const out: string[] = [];
    p.sections.forEach((s, i) => {
      if (!(i === 0 && s.heading === null)) out.push(`text:${s.heading}`);
      p.images.forEach((im) => { if (im.sectionIndex === i && im.purpose !== 'hero') out.push(`image:${im.id}`); });
    });
    return out;
  };

  it('moves a text block before a later text block, photos along', () => {
    const p = cs();
    const res = moveBlock(p, { kind: 'text', sectionIndex: 2 }, { kind: 'text', sectionIndex: 5 }, 'before');
    expect(res.error).toBeUndefined();
    expect(res.ref).toEqual({ kind: 'text', sectionIndex: 4 });
    expect(headings(res.page)).toEqual([null, 'The problem', 'Prototyping', 'Made to be molded', 'Approach', 'Outcome']);
    // Approach photos followed their section.
    expect(res.page.images.find((im) => im.id === 'sketches')!.sectionIndex).toBe(4);
    expect(res.mapPath('sections.2.body')).toBe('sections.4.body');
    expect(res.mapPath('sections.5.body')).toBe('sections.5.body');
    expect(res.mapPath('sections.3.body')).toBe('sections.2.body');
  });

  it('moves a text block to the end and back above the intro is refused by clamping', () => {
    const p = cs();
    const end = moveBlock(p, { kind: 'text', sectionIndex: 1 }, 'end');
    expect(headings(end.page).at(-1)).toBe('The problem');
    const top = moveBlock(p, { kind: 'text', sectionIndex: 3 }, { kind: 'text', sectionIndex: 1 }, 'before');
    expect(headings(top.page)).toEqual([null, 'Prototyping', 'The problem', 'Approach', 'Made to be molded', 'Outcome']);
  });

  it('dropping text after a photo lands after that photo section', () => {
    const p = cs();
    const proto = p.images.findIndex((im) => im.id === 'prototype');
    const res = moveBlock(p, { kind: 'text', sectionIndex: 1 }, { kind: 'image', imageIndex: proto }, 'after');
    expect(headings(res.page)).toEqual([null, 'Approach', 'Prototyping', 'The problem', 'Made to be molded', 'Outcome']);
  });

  it('moves an image before a text block by attaching to the section above', () => {
    const p = cs();
    const proto = p.images.findIndex((im) => im.id === 'prototype');
    const res = moveBlock(p, { kind: 'image', imageIndex: proto }, { kind: 'text', sectionIndex: 2 }, 'before');
    expect(res.error).toBeUndefined();
    const o = order(res.page);
    expect(o.indexOf('image:prototype')).toBe(o.indexOf('text:Approach') - 1);
    expect(res.page.images[res.ref.kind === 'image' ? res.ref.imageIndex : -1].id).toBe('prototype');
  });

  it('moves an image after a text block, first among its images', () => {
    const p = cs();
    const proto = p.images.findIndex((im) => im.id === 'prototype');
    const res = moveBlock(p, { kind: 'image', imageIndex: proto }, { kind: 'text', sectionIndex: 2 }, 'after');
    const o = order(res.page);
    expect(o.indexOf('image:prototype')).toBe(o.indexOf('text:Approach') + 1);
  });

  it('reorders images within a section and moves one to the end', () => {
    const p = cs();
    const sketches = p.images.findIndex((im) => im.id === 'sketches');
    const van = p.images.findIndex((im) => im.id === 'van-research');
    const res = moveBlock(p, { kind: 'image', imageIndex: sketches }, { kind: 'image', imageIndex: van }, 'before');
    const o = order(res.page);
    expect(o.indexOf('image:sketches')).toBeLessThan(o.indexOf('image:van-research'));
    const end = moveBlock(p, { kind: 'image', imageIndex: van }, 'end');
    expect(order(end.page).at(-1)).toBe('image:van-research');
  });

  it('same block and intro targets are no-ops or errors, original untouched', () => {
    const p = cs();
    const before = headings(p);
    expect(moveBlock(p, { kind: 'text', sectionIndex: 2 }, { kind: 'text', sectionIndex: 2 }).page).toBe(p);
    expect(moveBlock(p, { kind: 'text', sectionIndex: 0 }, 'end').error).toBeTruthy();
    expect(headings(p)).toEqual(before);
  });
});
