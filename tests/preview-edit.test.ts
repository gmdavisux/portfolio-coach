import { describe, expect, it } from 'vitest';
import { buildSite, renderPage } from '../src/core/render.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { addEdited, changedPaths, mergeRevision } from '../src/core/merge.ts';
import { setImageField, setSectionField } from '../src/core/edit.ts';
import { dropRemoved, removeImage, removeSection } from '../src/core/remove.ts';
import { buildRevisePrompt } from '../src/core/prompt.ts';
import { filledExample } from './helpers.ts';
import type { ImageFile, OutFile, PortfolioPageV1 } from '../src/core/types.ts';

const csDraft = (p = filledExample()) => p.pages.find((d) => d.pageType === 'caseStudy')!;
const base = () => csDraft().content!;
const body = (p: PortfolioPageV1, heading: string) => p.sections.find((s) => s.heading === heading)!.body;
const html = (files: OutFile[]) => files.filter((f) => f.path.endsWith('.html')).map((f) => f.content as string).join('\n');
const png: ImageFile = { ext: 'png', data: new Uint8Array([137, 80, 78, 71]) };

describe('captions', () => {
  it('reads an optional caption, trims it, and shows it under the image', () => {
    const o = JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
    o.images[1].caption = '  Inside a real van  ';
    o.images[2].caption = '   ';
    const r = extractHandback('```portfolio-page\n' + JSON.stringify(o) + '\n```');
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.images[1].caption).toBe('Inside a real van');
    expect('caption' in r.page.images[2]).toBe(false);
    expect(r.warnings.join('\n')).not.toMatch(/unknown field/);
    const p = filledExample();
    const out = renderPage(p, r.page, {}, { inlineCss: true });
    expect(out).toContain('<figcaption class="pc-caption">Inside a real van</figcaption>');
    expect(out.match(/<figcaption/g)).toHaveLength(1);
  });

  it('sets and clears a caption like a hand edit, and keeps it through a revision', () => {
    const c = base();
    const withCap = setImageField(c, 1, 'caption', 'A van').page;
    const id = c.images[1].id;
    expect(changedPaths(c, withCap)).toEqual([`images.${id}.caption`]);
    expect('caption' in setImageField(withCap, 1, 'caption', '  ').page.images[1]).toBe(false);
    const m = mergeRevision(withCap, structuredClone(c), [`images.${id}.caption`]);
    expect(m.page.images[1].caption).toBe('A van');
  });
});

describe('the editing layer never reaches the export', () => {
  it('has no click hooks, focus stops, panel markup or editing CSS in any exported page', () => {
    const p = filledExample();
    const c = csDraft(p).content!;
    c.images[1].caption = 'A van';
    c.images[2].outline = false;
    const key = `${c.slug}/${c.images[0].id}`;
    const out = buildSite(p, { [key]: png }).files;
    const all = html(out);
    expect(all).toContain('pc-caption');
    for (const banned of ['data-pc-', 'tabindex', 'contenteditable', 'pc-wctl', 'Options']) expect(all).not.toContain(banned);
    const css = out.find((f) => f.path === 'assets/site.css')!.content as string;
    for (const banned of ['data-pc-figure', 'data-pc-field', '.pc-wctl', '.pc-block:hover']) expect(css).not.toContain(banned);
  });

  it('marks every image and text block as clickable in the preview only', () => {
    const p = filledExample();
    const c = base();
    const edit = renderPage(p, c, {}, { inlineCss: true, editable: true });
    const nonOptional = c.images.length; // every image spot shows in the preview, placeholder or not
    expect(edit.match(/data-pc-figure="/g)).toHaveLength(nonOptional);
    expect(edit).toMatch(/data-pc-block="image" data-pc-image="0" tabindex="0"/); // the top image is an ordinary block
    expect(edit).not.toContain('pc-hero-figure');
    expect(edit).toMatch(/data-pc-block="text" data-pc-section="1" tabindex="0"/);
    expect(edit).toContain('data-pc-open');
    expect(edit).toContain('[data-pc-figure],.pc-file-figure,.pc-video-figure{cursor:pointer');
  });
});

describe('removing an image', () => {
  it('takes the image out, forgets its edits, and leaves the other images alone', () => {
    const c = base();
    const gone = c.images[1].id;
    const res = removeImage(c, 1);
    expect(res.page.images.map((i) => i.id)).toEqual(c.images.filter((i) => i.id !== gone).map((i) => i.id));
    expect(res.removal).toEqual({ kind: 'image', id: gone });
    expect(res.mapPath(`images.${gone}.alt`)).toBeNull();
    expect(res.mapPath(`images.${c.images[2].id}.alt`)).toBe(`images.${c.images[2].id}.alt`);
    expect(c.images).toHaveLength(res.page.images.length + 1); // input untouched
    expect(removeImage(c, 99).error).toBeTruthy();
  });

  it('is gone from the exported site, and an AI reply that brings it back is trimmed', () => {
    const p = filledExample();
    const c = csDraft(p).content!;
    const id = c.images[1].id;
    c.images[1].caption = 'caption of the van photo';
    expect(html(buildSite(p).files)).toContain('caption of the van photo');
    const res = removeImage(c, 1);
    csDraft(p).content = res.page;
    expect(html(buildSite(p).files)).not.toContain('caption of the van photo');
    const ai = structuredClone(c);
    expect(dropRemoved(ai, [res.removal!]).images.map((i) => i.id)).not.toContain(id);
    expect(dropRemoved(ai, [res.removal!]).images).toHaveLength(c.images.length - 1);
  });
});

describe('removing a text block', () => {
  const headings = (p: PortfolioPageV1) => p.sections.map((s) => s.heading);

  it('renumbers later hand edits so they stay on the same block', () => {
    const c = base();
    const mine = setSectionField(setSectionField(c, 4, 'body', 'My later edit.').page, 2, 'body', 'My earlier edit.').page;
    const edited = addEdited([], changedPaths(c, mine)); // sections.2.body, sections.4.body
    const res = removeSection(mine, 2);
    expect(res.error).toBeUndefined();
    expect(headings(res.page)).toEqual(headings(c).filter((_, i) => i !== 2));
    expect(edited.flatMap((x) => res.mapPath(x) ?? [])).toEqual(['sections.3.body']);
    expect(res.page.sections[3].body).toBe('My later edit.');
    expect(res.mapPath('sections.1.body')).toBe('sections.1.body');
    expect(res.mapPath('title')).toBe('title');
    expect(res.removal).toEqual({ kind: 'section', heading: c.sections[2].heading, body: 'My earlier edit.' });
  });

  it('moves images from the removed block to the block before it, and renumbers the rest', () => {
    const c = base();
    const at = (id: string) => c.images.find((i) => i.id === id)!.sectionIndex;
    expect(at('van-research')).toBe(2); // sits on the block we remove
    expect(at('prototype')).toBe(3);
    const res = removeSection(c, 2);
    const now = (id: string) => res.page.images.find((i) => i.id === id)!.sectionIndex;
    expect(now('van-research')).toBe(1);
    expect(now('prototype')).toBe(2);
    expect(now('hero')).toBe(0);
    for (const im of res.page.images) expect(im.sectionIndex).toBeLessThan(res.page.sections.length);
  });

  it('refuses the intro under the headline and the last block', () => {
    const c = base();
    expect(removeSection(c, 0).error).toMatch(/intro/);
    const one = { ...c, sections: [{ heading: 'Only', body: 'Only block.' }] } as PortfolioPageV1;
    expect(removeSection(one, 0).error).toMatch(/at least one/);
  });

  it('keeps later hand edits on the right block through Revise, even when the AI puts the block back', () => {
    const c = base();
    const mine0 = setSectionField(c, 4, 'body', 'My later edit.').page;
    const res = removeSection(mine0, 2);
    const edited = ['sections.4.body'].flatMap((x) => res.mapPath(x) ?? []);
    const removedHeading = c.sections[2].heading!;

    // The AI works from the current page: the block is already gone.
    const aiHonest = structuredClone(res.page);
    aiHonest.sections[3].body = 'AI rewrote this.';
    aiHonest.metaDescription = 'AI description.';
    const m1 = mergeRevision(res.page, dropRemoved(aiHonest, [res.removal!]), edited);
    expect(body(m1.page, c.sections[4].heading!)).toBe('My later edit.');
    expect(m1.page.metaDescription).toBe('AI description.');

    // The AI ignores the removal and returns the original layout.
    const aiPutsItBack = structuredClone(c);
    aiPutsItBack.metaDescription = 'AI description.';
    const trimmed = dropRemoved(aiPutsItBack, [res.removal!]);
    expect(trimmed.sections.map((s) => s.heading)).not.toContain(removedHeading);
    expect(trimmed.sections).toHaveLength(c.sections.length - 1);
    const m2 = mergeRevision(res.page, trimmed, edited);
    expect(body(m2.page, c.sections[4].heading!)).toBe('My later edit.');
    expect(m2.edited).toEqual(['sections.3.body']);
    expect(m2.dropped).toEqual([]);
    for (const im of m2.page.images) expect(im.sectionIndex).toBeLessThan(m2.page.sections.length);
  });

  it('matches a brought-back block by its text when the AI renames the heading, and never empties the page', () => {
    const c = base();
    const res = removeSection(c, 2);
    const ai = structuredClone(c);
    ai.sections[2].heading = 'A new name';
    expect(dropRemoved(ai, [res.removal!]).sections).toHaveLength(c.sections.length - 1);
    const lone = { ...c, sections: [{ heading: null, body: c.sections[2].body }] } as PortfolioPageV1;
    expect(dropRemoved(lone, [res.removal!]).sections).toHaveLength(1);
  });

  it('tells the AI what was removed in the revise prompt', () => {
    const p = filledExample();
    const d = csDraft(p);
    const res = removeSection(d.content!, 2);
    d.removed = [res.removal!, removeImage(res.page, 1).removal!];
    const prompt = buildRevisePrompt(d, p);
    expect(prompt).toContain('Parts the person removed by hand:');
    expect(prompt).toContain(`- Text block "${res.removal && res.removal.kind === 'section' ? res.removal.heading : ''}"`);
    expect(prompt).toMatch(/- Image "[a-z-]+"/);
    d.removed = undefined;
    expect(buildRevisePrompt(d, p)).toMatch(/Parts the person removed by hand:\n- None\./);
  });
});
