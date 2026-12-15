import { describe, expect, it } from 'vitest';
import { renderPage, buildSite } from '../src/core/render.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { headingLevels, maxHeadingLevel } from '../src/core/blocks.ts';
import { addEdited, changedPaths, displayValue, mergeRevision } from '../src/core/merge.ts';
import { setBodyStyle, setHeadingLevel } from '../src/core/edit.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const csDraft = () => filledExample().pages.find((d) => d.pageType === 'caseStudy')!;
const base = () => csDraft().content!;
const project = filledExample();
const exported = (p: PortfolioPageV1) => renderPage(project, p);
const preview = (p: PortfolioPageV1) => renderPage(project, p, {}, { inlineCss: true, editable: true });
const built = (p: PortfolioPageV1) => {
  const proj = structuredClone(project);
  proj.pages.find((d) => d.pageType === 'caseStudy')!.content = p;
  return buildSite(proj).files.find((f) => f.path === 'work/pocket-loop/index.html')!.content as string;
};
// Section 1 "The problem" is the first heading block; sections 2 to 5 follow it.

describe('removing a heading or a body text', () => {
  it('sets the level or style to none, keeps the words, and brings them back on picking a level or style', () => {
    const c = base();
    const noHeading = setHeadingLevel(c, 2, 'none').page;
    expect(noHeading.sections[2]).toMatchObject({ heading: 'Approach', headingLevel: 'none' });
    const noBody = setBodyStyle(noHeading, 2, 'none').page;
    expect(noBody.sections[2]).toMatchObject({ body: expect.stringContaining('field electricians'), bodyStyle: 'none' });
    // Picking a level or style back restores the element with its words.
    const back = setBodyStyle(setHeadingLevel(noBody, 2, 3).page, 2, 'lead').page;
    expect(back.sections[2]).toMatchObject({ heading: 'Approach', headingLevel: 3, bodyStyle: 'lead' });
    // Back to the defaults drops the stored fields, as before.
    const defaults = setBodyStyle(setHeadingLevel(back, 2, 2).page, 2, 'normal').page;
    expect(defaults.sections[2]).not.toHaveProperty('headingLevel');
    expect(defaults.sections[2]).not.toHaveProperty('bodyStyle');
    expect(defaults.sections[2].heading).toBe('Approach');
  });

  it('refuses none on the intro, and a level past the depth chain', () => {
    const c = base();
    expect(setHeadingLevel(c, 0, 'none').error).toMatch(/no heading/);
    expect(setBodyStyle(c, 0, 'none').error).toMatch(/intro/);
    expect(setHeadingLevel(c, 1, 4).error).toMatch(/H2 at most/);
    expect(setHeadingLevel(c, 99, 'none').error).toMatch(/No such section/);
    expect(setBodyStyle(c, 99, 'none').error).toMatch(/No such section/);
  });

  it('a removed heading does not deepen the chain for the headings after it', () => {
    const c = setHeadingLevel(setHeadingLevel(base(), 2, 3).page, 3, 3).page;
    expect(headingLevels(c.sections)).toEqual([null, 2, 3, 3, 2, 2]);
    const removed = setHeadingLevel(c, 2, 'none').page;
    expect(headingLevels(removed.sections)).toEqual([null, 2, null, 3, 2, 2]);
    expect(maxHeadingLevel(removed.sections, 3)).toBe(3);
    expect(maxHeadingLevel(removed.sections, 4)).toBe(4);
  });

  it('skips the removed element in the built site and in the preview, and keeps the other one', () => {
    const c = setBodyStyle(setHeadingLevel(base(), 2, 'none').page, 3, 'none').page;
    const out = exported(c);
    expect(out).not.toContain('>Approach</h');
    expect(out).toContain('>Prototyping</h2>'); // section 3 keeps its heading (now H2, since Approach is gone)
    expect(out).not.toContain('I modeled the caddy in SolidWorks'); // section 3's body is gone
    expect(out).toContain('<h2>The problem</h2>');
    expect(out).toContain('I interviewed eight field electricians'); // section 2 keeps its body
    expect(out).not.toContain('I modeled the caddy in SolidWorks'); // section 3's body is gone
    const prev = preview(c);
    expect(prev).not.toContain('data-pc-field="heading" data-pc-section="2"');
    expect(prev).toContain('data-pc-field="body" data-pc-section="2"'); // the body stays
    expect(prev).not.toContain('data-pc-field="body" data-pc-section="3"');
    expect(prev).toContain('data-pc-field="heading" data-pc-section="3"'); // the heading stays
    // The remove buttons are preview-only.
    expect(prev).toContain('data-pc-remove-field="heading"');
    expect(prev).toContain('data-pc-remove-field="body"');
    expect(prev).toContain('aria-label="Remove heading"');
    expect(prev).toContain('aria-label="Remove body text"');
    expect(out).not.toContain('pc-field-remove');
    expect(out).not.toContain('data-pc-remove-field');
    expect(out).not.toMatch(/data-pc-|contenteditable/);
  });

  it('shows an empty editable field with a placeholder when the element is present but its words are empty', () => {
    const c = base();
    const cleared = structuredClone(c);
    cleared.sections[2].heading = '';
    cleared.sections[2].headingLevel = 3;
    const prev = preview(cleared);
    expect(prev).toContain('data-pc-field="heading" data-pc-section="2" data-placeholder="Add a heading"');
    expect(prev).toContain('<h3 class="h5 fw-bold" data-pc-field="heading" data-pc-section="2" data-placeholder="Add a heading"></h3>');
    // The built site renders no empty heading.
    expect(exported(cleared)).not.toContain('data-pc-field="heading" data-pc-section="2"');
    expect(exported(cleared)).not.toMatch(/<h3[^>]*><\/h3>/);
  });

  it('a block with both elements removed stays an empty block in the preview and renders nothing in the built site', () => {
    const c = setBodyStyle(setHeadingLevel(base(), 2, 'none').page, 2, 'none').page;
    const prev = preview(c);
    expect(prev).toContain('data-pc-block="text" data-pc-section="2"'); // still a block, so it can be clicked
    expect(prev).toContain('pc-empty-block');
    expect(prev).toContain('Empty block. Open Options to add a heading or body text back.');
    expect(prev).not.toContain('data-pc-field="heading" data-pc-section="2"');
    expect(prev).not.toContain('data-pc-field="body" data-pc-section="2"');
    const out = built(c);
    expect(out).not.toContain('Approach');
    expect(out).not.toContain('I interviewed eight field electricians');
    // The block takes no column in the built site.
    expect(out).not.toMatch(/data-pc-block="text" data-pc-section="2"/);
    // The other blocks still render.
    expect(out).toContain('<h2>The problem</h2>');
    expect(out).toContain('Prototyping');
  });

  it('images attached to the section stay when its heading or body is removed', () => {
    const c = setBodyStyle(setHeadingLevel(base(), 2, 'none').page, 2, 'none').page;
    // Section 2 carries the van photo, the sketches, and the CAD render.
    expect(c.images.filter((im) => im.sectionIndex === 2).map((im) => im.id)).toEqual(['van-research', 'sketches', 'cad-render']);
    const out = exported(c);
    // Their placeholders still render (the CAD render is optional with no file, so it renders nothing, as before).
    expect(out).toContain('A research photo of how an electrician packs a van');
    expect(out).toContain('One page of sketches comparing the reel, comb, and flat caddy');
    expect(c.sections[2].width).toBe(base().sections[2].width);
    expect(c.sections[2].breakBefore).toBe(base().sections[2].breakBefore);
  });

  it('a removed element survives Revise with AI, and the AI\'s value is reported as a conflict', () => {
    const c = base();
    const mine = setBodyStyle(setHeadingLevel(c, 2, 'none').page, 3, 'none').page;
    const edited = addEdited([], changedPaths(c, mine));
    expect(edited).toEqual(['sections.2.headingLevel', 'sections.3.bodyStyle']);
    expect(displayValue('sections.2.headingLevel', 'none')).toBe('No heading');
    expect(displayValue('sections.3.bodyStyle', 'none')).toBe('No body text');
    const ai = structuredClone(c);
    ai.sections[2].headingLevel = 3; // the AI puts the heading back
    ai.sections[3].bodyStyle = 'lead';
    ai.metaDescription = 'AI description.';
    const m = mergeRevision(mine, ai, edited);
    expect(m.page.sections[2].headingLevel).toBe('none');
    expect(m.page.sections[2].heading).toBe('Approach');
    expect(m.page.sections[3].bodyStyle).toBe('none');
    expect(m.page.metaDescription).toBe('AI description.');
    expect(m.conflicts.map((x) => x.path).sort()).toEqual(['sections.2.headingLevel', 'sections.3.bodyStyle']);
    expect(exported(m.page)).not.toContain('>Approach</h');
    expect(exported(m.page)).toContain('<h2>The problem</h2>');
  });

  it('accepts "none" from an AI reply and keeps it', () => {
    const o = JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
    o.sections[2].headingLevel = 'none';
    o.sections[3].bodyStyle = 'None';
    const r = extractHandback('```portfolio-page\n' + JSON.stringify(o) + '\n```');
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections[2].headingLevel).toBe('none');
    expect(r.page.sections[3].bodyStyle).toBe('none');
    expect(r.warnings.join('\n')).not.toMatch(/headingLevel|bodyStyle/);
  });
});
