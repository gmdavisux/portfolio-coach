import { describe, expect, it } from 'vitest';
import { renderPage } from '../src/core/render.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { headingLevels, maxHeadingLevel } from '../src/core/blocks.ts';
import { addEdited, changedPaths, displayValue, fieldLabel, mergeRevision } from '../src/core/merge.ts';
import { insertSection, setBodyStyle, setHeadingLevel } from '../src/core/edit.ts';
import { dropRemoved, removeSection } from '../src/core/remove.ts';
import { buildPrompt, buildRevisePrompt } from '../src/core/prompt.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const csDraft = () => filledExample().pages.find((d) => d.pageType === 'caseStudy')!;
const base = () => csDraft().content!;
const rawReply = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';
const project = filledExample();
const exported = (p: PortfolioPageV1) => renderPage(project, p);
const preview = (p: PortfolioPageV1) => renderPage(project, p, {}, { inlineCss: true, editable: true });
// Section 1 "The problem" is the first heading block; sections 2 to 5 follow it.

describe('heading level and body style', () => {
  it('renders stock Bootstrap markup, and the page headline stays the only H1', () => {
    let c = setHeadingLevel(setBodyStyle(base(), 1, 'lead').page, 2, 3).page;
    c = setBodyStyle(setHeadingLevel(c, 3, 3).page, 4, 'small').page;
    c = setHeadingLevel(c, 4, 4).page; // allowed: the block before it is H3
    const out = exported(c);
    expect(out).toContain('<h2>The problem</h2>');
    expect(out).toContain('<h3 class="h5 fw-bold">Approach</h3>');
    expect(out).toContain('<h4 class="h6 fw-bold">Made to be molded</h4>');
    expect(out).toContain('<div class="pc-body lead">');
    expect(out).toContain('<div class="pc-body small">');
    expect(out).toContain('<div class="pc-body">');
    expect(out.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it('has the same markup in the preview plus editing hooks only, and nothing editable in the export', () => {
    const c = setBodyStyle(setHeadingLevel(base(), 2, 3).page, 2, 'lead').page;
    const strip = (h: string) => h.replace(/ (data-pc-[a-z-]+="[^"]*"|data-placeholder="[^"]*"|tabindex="0")/g, '');
    expect(preview(c)).toContain('<h3 class="h5 fw-bold" data-pc-field="heading" data-pc-section="2" data-placeholder="Add a heading">Approach</h3>');
    expect(preview(c)).toContain('<div class="pc-body lead" data-pc-field="body" data-pc-section="2" data-placeholder="Write your text here">');
    expect(exported(c)).not.toMatch(/data-pc-|contenteditable/);
    expect(strip(preview(c))).toContain('<h3 class="h5 fw-bold">Approach</h3>');
  });

  it('adds no site CSS: the defaults keep their old markup', () => {
    const out = exported(base());
    expect(out).toContain('<h2>The problem</h2>');
    expect(out).not.toMatch(/class="pc-body (lead|small)"|<h[34]/);
  });

  it('never skips a level: a stored H4 straight after H2 shows as H3, and the picker only offers what fits', () => {
    const c = base();
    expect(maxHeadingLevel(c.sections, 1)).toBe(2); // right after the H1 headline
    expect(maxHeadingLevel(c.sections, 2)).toBe(3);
    expect(setHeadingLevel(c, 1, 3).error).toMatch(/H2 at most/);
    expect(setHeadingLevel(c, 2, 4).error).toMatch(/H3 at most/);
    const stored = structuredClone(c);
    stored.sections[1].headingLevel = 4;
    stored.sections[2].headingLevel = 4;
    expect(headingLevels(stored.sections)).toEqual([null, 2, 3, 2, 2, 2]);
    expect(exported(stored)).toContain('<h3 class="h5 fw-bold">Approach</h3>');
    expect(exported(stored)).not.toContain('<h4');
  });

  it('refuses a heading level or a style on the intro; a level can be set on a heading-less block', () => {
    const c = base();
    expect(setHeadingLevel(c, 0, 3).error).toMatch(/no heading/);
    expect(setBodyStyle(c, 0, 'lead').error).toMatch(/intro/);
    expect(setHeadingLevel(c, 99, 3).error).toMatch(/No such section/);
    // A block added by hand has no heading words yet; giving it a level is how the
    // heading is added back, and the empty field shows for typing.
    const hand = insertSection(c, 2).page;
    const leveled = setHeadingLevel(hand, 2, 3);
    expect(leveled.error).toBeUndefined();
    expect(leveled.page.sections[2]).toMatchObject({ heading: '', headingLevel: 3 });
  });

  it('omits the defaults from the saved page', () => {
    const c = setHeadingLevel(setHeadingLevel(base(), 2, 3).page, 2, 2).page;
    expect('headingLevel' in c.sections[2]).toBe(false);
    expect('bodyStyle' in setBodyStyle(setBodyStyle(c, 2, 'small').page, 2, 'normal').page.sections[2]).toBe(false);
  });
});

describe('reading the optional reply fields', () => {
  it('accepts 3, "h3" and "Lead", and keeps them', () => {
    const o = rawReply();
    o.sections[2].headingLevel = 'H3';
    o.sections[3].headingLevel = 3;
    o.sections[3].bodyStyle = ' Lead ';
    o.sections[4].bodyStyle = 'small';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.map((s) => s.headingLevel)).toEqual([undefined, undefined, 3, 3, undefined, undefined]);
    expect(r.page.sections.map((s) => s.bodyStyle)).toEqual([undefined, undefined, undefined, 'lead', 'small', undefined]);
    expect(r.warnings.join('\n')).not.toMatch(/headingLevel|bodyStyle/);
  });

  it('ignores invalid values with a friendly warning', () => {
    const o = rawReply();
    o.sections[1].headingLevel = 1;
    o.sections[2].headingLevel = 'huge';
    o.sections[3].bodyStyle = 'giant';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.some((s) => s.headingLevel || s.bodyStyle)).toBe(false);
    expect(r.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Section 2\'s headingLevel was 1; it should be 2, 3, 4 or "none"'),
      expect.stringContaining('Section 3\'s headingLevel was "huge"'),
      expect.stringContaining('Section 4\'s bodyStyle was "giant"; it should be "normal", "lead", "small" or "none". Used normal.'),
    ]));
  });

  it('drops the defaults, and a level on a block with no heading', () => {
    const o = rawReply();
    o.sections[1].headingLevel = 2;
    o.sections[1].bodyStyle = 'normal';
    o.sections[0].headingLevel = 3;
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections[1]).not.toHaveProperty('headingLevel');
    expect(r.page.sections[1]).not.toHaveProperty('bodyStyle');
    expect(r.page.sections[0]).not.toHaveProperty('headingLevel');
    expect(r.warnings.join('\n')).not.toMatch(/headingLevel|bodyStyle/);
  });

  it('headingLevel is in the AI prompt for key-fact blocks; bodyStyle is not', () => {
    expect(buildPrompt(csDraft(), project)).toMatch(/headingLevel/);
    expect(buildPrompt(csDraft(), project)).not.toMatch(/bodyStyle/);
  });

  it('is in the page JSON a revise prompt sends, so the AI keeps it', () => {
    const d = { ...csDraft(), content: setBodyStyle(setHeadingLevel(base(), 2, 3).page, 2, 'lead').page };
    expect(buildRevisePrompt(d, project)).toMatch(/"headingLevel": 3/);
  });
});

describe('style as a hand edit', () => {
  const edit = () => {
    const c = base();
    const mine = setBodyStyle(setHeadingLevel(c, 2, 3).page, 4, 'small').page;
    return { c, mine, edited: addEdited([], changedPaths(c, mine)) };
  };

  it('is tracked as hand-edited paths with plain labels', () => {
    const { edited, mine } = edit();
    expect(edited).toEqual(['sections.2.headingLevel', 'sections.4.bodyStyle']);
    expect(fieldLabel(mine, 'sections.2.headingLevel')).toBe('"Approach" heading level');
    expect(displayValue('sections.2.headingLevel', 3)).toBe('H3');
    expect(displayValue('sections.2.headingLevel', undefined)).toBe('H2');
    expect(displayValue('sections.4.bodyStyle', 'lead')).toBe('Lead (larger)');
    expect(displayValue('sections.4.bodyStyle', undefined)).toBe('Normal');
  });

  it('survives Revise with AI, and the AI\'s other changes still come through', () => {
    const { c, mine, edited } = edit();
    const ai = structuredClone(c);
    ai.sections[2].headingLevel = 4; // the AI disagrees on the heading level
    ai.sections[4].bodyStyle = 'lead';
    ai.sections[3].bodyStyle = 'lead'; // an untouched block takes the AI's value
    ai.metaDescription = 'AI description.';
    const m = mergeRevision(mine, ai, edited);
    expect(m.page.sections[2].headingLevel).toBe(3);
    expect(m.page.sections[4].bodyStyle).toBe('small');
    expect(m.page.sections[3].bodyStyle).toBe('lead');
    expect(m.page.metaDescription).toBe('AI description.');
    expect(m.conflicts.map((x) => x.path).sort()).toEqual(['sections.2.headingLevel', 'sections.4.bodyStyle']);
    expect(exported(m.page)).toContain('<h3 class="h5 fw-bold">Approach</h3>');
  });

  it('puts a hand-set default back over an AI style (set to H2 or Normal on purpose)', () => {
    const c = base();
    const withLead = setBodyStyle(c, 3, 'lead').page;
    const back = setBodyStyle(withLead, 3, 'normal').page;
    const edited = addEdited([], changedPaths(withLead, back));
    expect(edited).toEqual(['sections.3.bodyStyle']);
    expect(mergeRevision(back, withLead, edited).page.sections[3]).not.toHaveProperty('bodyStyle');
  });

  it('stays on the same block after an earlier block is removed, through Revise too', () => {
    const { c, mine, edited } = edit();
    const res = removeSection(mine, 3); // "Prototyping" goes; "Made to be molded" is now section 3
    expect(res.error).toBeUndefined();
    const mapped = edited.flatMap((x) => res.mapPath(x) ?? []);
    expect(mapped).toEqual(['sections.2.headingLevel', 'sections.3.bodyStyle']);
    expect(res.page.sections[2]).toMatchObject({ heading: 'Approach', headingLevel: 3 });
    expect(res.page.sections[3]).toMatchObject({ heading: 'Made to be molded', bodyStyle: 'small' });

    const ai = dropRemoved(structuredClone(c), [res.removal!]); // the AI re-sends the original styles
    const m = mergeRevision(res.page, ai, mapped);
    expect(m.page.sections[2].headingLevel).toBe(3);
    expect(m.page.sections[3].bodyStyle).toBe('small');
    expect(exported(m.page)).toContain('<h3 class="h5 fw-bold">Approach</h3>');
    expect(exported(m.page)).not.toContain('Prototyping');
  });

  it('keeps the heading hierarchy sane when the block before it is removed', () => {
    const { mine } = edit();
    const res = removeSection(mine, 1); // "The problem" goes, so Approach is the first heading
    expect(res.page.sections[1].headingLevel).toBe(3); // the choice is kept...
    expect(exported(res.page)).toContain('<h2>Approach</h2>'); // ...but it is shown as H2 so no level is skipped
  });
});
