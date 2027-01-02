import { describe, expect, it } from 'vitest';
import { buildSite, renderPage } from '../src/core/render.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { idleBreaks, packRows, pageBlocks } from '../src/core/blocks.ts';
import { addEdited, changedPaths, displayValue, fieldLabel, mergeRevision } from '../src/core/merge.ts';
import { setBlockBreak } from '../src/core/edit.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { dropRemoved, removeImage, removeSection } from '../src/core/remove.ts';
import { buildPrompt } from '../src/core/prompt.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

// Case study rows with no breaks: [hero image] [S1 6, S2 6] [van-research] [sketches 4, cad-render 4] [S3] [prototype] [S4] [S5]
const project = filledExample();
const draft = () => project.pages.find((d) => d.pageType === 'caseStudy')!;
const base = () => structuredClone(draft().content!);
const rawReply = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';
const exported = (p: PortfolioPageV1) => renderPage(project, p);
const preview = (p: PortfolioPageV1) => renderPage(project, p, {}, { inlineCss: true, editable: true });
const rows = (p: PortfolioPageV1) => packRows(pageBlocks(p)).map((r) => r.map((b) => (b.kind === 'text' ? `t${b.sectionIndex}` : b.kind === 'image' ? `i${p.images[b.imageIndex].id}` : b.kind)));
const add = (c: PortfolioPageV1, ref: Parameters<typeof setBlockBreak>[1]) => setBlockBreak(c, ref, true).page;

describe('break: layout and markup', () => {
  it('has no break by default', () => {
    expect(rows(base())[0]).toEqual(['ihero']);
    expect(rows(base())[1]).toEqual(['t1', 't2']);
  });
  it('starts a new row at the block, even when it would fit beside the one before', () => {
    const c = add(base(), { kind: 'text', sectionIndex: 2 });
    expect(rows(c).slice(0, 4)).toEqual([['ihero'], ['t1'], ['t2'], ['ivan-research']]);
  });
  it('works on an image too', () => {
    const c = add(base(), { kind: 'image', imageIndex: 3 });
    expect(rows(c)).toContainEqual(['isketches']);
    expect(rows(c)).toContainEqual(['icad-render']);
  });
  it('exports plain grid rows with no marker, class, attribute or CSS for the break', () => {
    const c = add(base(), { kind: 'text', sectionIndex: 2 });
    const out = exported(c);
    expect(out).not.toMatch(/break|data-pc-|contenteditable|pc-break/i);
    expect(out.match(/<div class="pc-row">/g)).toHaveLength(9); // 8 rows before, one more now
    expect(exported(base()).match(/<div class="pc-row">/g)).toHaveLength(8);
    expect(out).toMatch(/<div class="pc-row">\s*<div class="pc-layout-col">\s*<div class="pc-col pc-w-6 pc-block">[\s\S]*?The problem[\s\S]*?<\/div>\s*<\/div>\s*<\/div>\s*<\/div>\s*<div class="pc-row">\s*<div class="pc-layout-col">\s*<div class="pc-col pc-w-6 pc-block">[\s\S]*?Approach/);
    const css = buildSite(project).files.find((f) => f.path === 'assets/site.css')!.content as string;
    // Print CSS legitimately uses break-after/break-inside; the row
    // break itself must leave no class, attribute, or rule behind.
    expect(css).not.toMatch(/pc-break|data-pc-break|breakBefore/i);
  });
  it('builds the same rows in the zip as in Preview', () => {
    const p = structuredClone(project);
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    cs.content = add(base(), { kind: 'text', sectionIndex: 2 });
    for (const im of cs.content.images) im.optional = false; // placeholders show in Preview only
    const zipHtml = buildSite(p).files.find((f) => f.path === 'work/pocket-loop/index.html')!.content as string;
    const prev = renderPage(p, cs.content, {}, { editable: true });
    const shape = (h: string) => [...h.matchAll(/<div class="pc-row">|class="(pc-col pc-w-\d+ pc-block)"/g)].map((m) => m[1] ?? 'ROW');
    expect(shape(zipHtml)).toEqual(shape(prev));
    expect(shape(zipHtml).filter((x) => x === 'ROW')).toHaveLength(9);
    expect(zipHtml).not.toMatch(/pc-break|data-pc-/);
  });
  it('shows a marker with a Remove break button in Preview only, before the row that starts at the break', () => {
    const c = add(base(), { kind: 'text', sectionIndex: 2 });
    const out = preview(c);
    expect(out).toContain('<div class="pc-break" role="group" aria-label="Row break before Approach" contenteditable="false" data-pc-break-section="2">');
    expect(out).toContain('data-pc-break-remove aria-label="Remove row break before Approach"');
    expect(out).not.toContain('>Remove break</button>');
    expect(out).not.toContain('pc-break-label');
    expect(out.indexOf('pc-break"')).toBeLessThan(out.indexOf('data-pc-section="2" tabindex'));
    expect(out.indexOf('pc-break"')).toBeGreaterThan(out.indexOf('data-pc-section="1" tabindex'));
    expect(out).not.toContain('data-pc-break="'); // no break button in the block toolbar
    expect(out).toContain('data-pc-break-toggle="remove"'); // the insert menu at that boundary offers Remove
    expect(out).toContain('>Remove row break</button>');
    expect(out).toContain('data-pc-break-toggle="add"'); // other boundaries offer Add
    expect(out).toContain('>Add row break here</button>');
    expect(preview(base())).not.toContain('class="pc-break"');
    expect(out).toContain('.pc-break{'); // the marker's CSS is inline in the Preview only
    // The marker is an absolute overlay in the row gap: zero flow height, hidden at rest.
    expect(out).toContain('.pc-break{position:absolute;left:0;right:0;top:-2rem;height:2rem;opacity:0;pointer-events:none;');
  });
  it('names an image marker by its id, with no idle text', () => {
    const c = add(add(base(), { kind: 'image', imageIndex: 1 }), { kind: 'text', sectionIndex: 3 });
    const out = preview(c);
    expect(out).toContain('aria-label="Row break before image van-research" contenteditable="false" data-pc-break-image="1"');
    expect(out).not.toContain('no effect right now');
    expect(idleBreaks(pageBlocks(add(base(), { kind: 'text', sectionIndex: 2 }))).size).toBe(0);
    expect(idleBreaks(pageBlocks(add(base(), { kind: 'text', sectionIndex: 3 }))).size).toBe(1);
  });
  it('escapes the heading in the marker label', () => {
    const c = base();
    c.sections[2].heading = 'A "quoted" <b>name</b>';
    const out = preview(add(c, { kind: 'text', sectionIndex: 2 }));
    expect(out).toContain('aria-label="Row break before A &quot;quoted&quot; &lt;b&gt;name&lt;/b&gt;"');
    expect(out).not.toContain('<b>name</b>"');
  });
  it('ignores a break on a block hidden because it is an optional image with no file', () => {
    const c = add(base(), { kind: 'image', imageIndex: 3 }); // cad-render is optional and has no file
    expect(rows(c)).toContainEqual(['icad-render']);
    expect(exported(c).match(/<div class="pc-row">/g)).toHaveLength(8); // hidden, so no extra row
  });
});

describe('break: add and remove', () => {
  it('stores true only when on, and removing it takes the field away', () => {
    const on = add(base(), { kind: 'text', sectionIndex: 2 });
    expect(on.sections[2].breakBefore).toBe(true);
    const off = setBlockBreak(on, { kind: 'text', sectionIndex: 2 }, false).page;
    expect(off.sections[2]).not.toHaveProperty('breakBefore');
    expect(rows(off)).toEqual(rows(base()));
    expect(exported(off)).toBe(exported(base()));
    const img = setBlockBreak(add(base(), { kind: 'image', imageIndex: 2 }), { kind: 'image', imageIndex: 2 }, false).page;
    expect(img.images[2]).not.toHaveProperty('breakBefore');
  });
  it('does not change the page it was given', () => {
    const c = base();
    setBlockBreak(c, { kind: 'text', sectionIndex: 2 }, true);
    expect(c.sections[2]).not.toHaveProperty('breakBefore');
  });
  it('refuses the intro and things that do not exist; the top image is an ordinary block', () => {
    expect(setBlockBreak(base(), { kind: 'text', sectionIndex: 0 }, true).error).toMatch(/intro/);
    expect(setBlockBreak(base(), { kind: 'image', imageIndex: 0 }, true).error).toBeUndefined();
    expect(setBlockBreak(base(), { kind: 'text', sectionIndex: 99 }, true).error).toMatch(/No such/);
    expect(setBlockBreak(base(), { kind: 'image', imageIndex: 99 }, true).error).toMatch(/No such/);
  });
  it('is tracked as a hand edit, labelled in plain words, for both add and remove', () => {
    const on = add(base(), { kind: 'text', sectionIndex: 2 });
    expect(changedPaths(base(), on)).toEqual(['sections.2.breakBefore']);
    expect(changedPaths(on, base())).toEqual(['sections.2.breakBefore']);
    expect(fieldLabel(on, 'sections.2.breakBefore')).toBe('"Approach" row break');
    expect(displayValue('sections.2.breakBefore', true)).toBe('Break before this block');
    expect(displayValue('sections.2.breakBefore', undefined)).toBe('No break');
    const img = add(base(), { kind: 'image', imageIndex: 2 });
    expect(changedPaths(base(), img)).toEqual(['images.sketches.breakBefore']);
  });
});

describe('break: persistence', () => {
  const edited = (c: PortfolioPageV1) => addEdited([], changedPaths(base(), c));

  it('survives a reload: a saved page keeps it through migration', () => {
    const p = structuredClone(project);
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    cs.content = add(add(base(), { kind: 'text', sectionIndex: 2 }), { kind: 'image', imageIndex: 2 });
    const back = JSON.parse(JSON.stringify(migrateProject(p)));
    const c = back.pages.find((d: { pageType: string }) => d.pageType === 'caseStudy').content as PortfolioPageV1;
    expect(c.sections[2].breakBefore).toBe(true);
    expect(c.images[2].breakBefore).toBe(true);
  });
  it('migration cleans stray values, and leaves none on the intro; an old hero becomes an ordinary image', () => {
    const p = structuredClone(project);
    const c = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    (c.sections[1] as { breakBefore?: unknown }).breakBefore = 'yes';
    c.sections[0].breakBefore = true;
    (c.images[0] as { purpose: string }).purpose = 'hero';
    c.images[0].breakBefore = true;
    c.images[2].breakBefore = false;
    const m = migrateProject(p).pages.find((d) => d.pageType === 'caseStudy')!.content!;
    expect(m.sections[1]).not.toHaveProperty('breakBefore');
    expect(m.sections[0]).not.toHaveProperty('breakBefore');
    expect(m.images[0]).toMatchObject({ purpose: 'inline', width: 12, sectionIndex: 0, breakBefore: true });
    expect(m.images[2]).not.toHaveProperty('breakBefore');
  });
  it('survives Revise with AI: the AI cannot move it, and its other changes still come through', () => {
    const mine = add(add(base(), { kind: 'text', sectionIndex: 2 }), { kind: 'image', imageIndex: 2 });
    const ai = base();
    ai.metaDescription = 'AI description.';
    const m = mergeRevision(mine, ai, edited(mine));
    expect(m.page.sections[2].breakBefore).toBe(true);
    expect(m.page.images[2].breakBefore).toBe(true);
    expect(m.page.metaDescription).toBe('AI description.');
    expect(rows(m.page)).toEqual(rows(mine));
  });
  it('a removed break stays removed through Revise, even if the AI sends one', () => {
    const withBreak = add(base(), { kind: 'text', sectionIndex: 2 });
    const removed = setBlockBreak(withBreak, { kind: 'text', sectionIndex: 2 }, false).page;
    const ai = structuredClone(withBreak);
    const m = mergeRevision(removed, ai, edited(withBreak)); // path was edited, then undone
    expect(m.page.sections[2]).not.toHaveProperty('breakBefore');
    expect(m.conflicts.map((x) => x.path)).toEqual(['sections.2.breakBefore']);
  });
  it('an AI break on an untouched block is taken, like any field the user did not edit', () => {
    const ai = add(base(), { kind: 'text', sectionIndex: 2 });
    expect(mergeRevision(base(), ai, []).page.sections[2].breakBefore).toBe(true);
  });
  it('stays on the same block after an earlier block is removed, through Revise too', () => {
    const mine = add(add(base(), { kind: 'text', sectionIndex: 4 }), { kind: 'image', imageIndex: 4 });
    const paths = edited(mine);
    expect(paths).toEqual(['images.prototype.breakBefore', 'sections.4.breakBefore']);
    const res = removeSection(mine, 3); // "Prototyping" goes; "Made to be molded" is now section 3
    expect(res.error).toBeUndefined();
    const mapped = paths.flatMap((x) => res.mapPath(x) ?? []);
    expect(mapped.sort()).toEqual(['images.prototype.breakBefore', 'sections.3.breakBefore']);
    expect(res.page.sections[3]).toMatchObject({ heading: 'Made to be molded', breakBefore: true });
    const ai = dropRemoved(base(), [res.removal!]);
    const m = mergeRevision(res.page, ai, mapped);
    expect(m.page.sections[3]).toMatchObject({ heading: 'Made to be molded', breakBefore: true });
    expect(m.page.sections[2]).not.toHaveProperty('breakBefore');
    expect(m.page.images.find((i) => i.id === 'prototype')!.breakBefore).toBe(true);
  });
  it('is forgotten with the block it belonged to', () => {
    const mine = add(add(base(), { kind: 'text', sectionIndex: 2 }), { kind: 'image', imageIndex: 2 });
    const paths = edited(mine);
    const sec = removeSection(mine, 2);
    expect(paths.flatMap((x) => sec.mapPath(x) ?? [])).toEqual(['images.sketches.breakBefore']);
    const img = removeImage(mine, 2);
    expect(paths.flatMap((x) => img.mapPath(x) ?? [])).toEqual(['sections.2.breakBefore']);
    expect(JSON.stringify(sec.page)).not.toContain('"breakBefore":true,"headingLevel"');
    expect(sec.page.sections.some((s) => s.heading === 'Approach')).toBe(false);
  });
});

describe('break: replies and the old New row', () => {
  it('is not in the AI prompt, so no fresh prompt is needed', () => {
    expect(buildPrompt(draft(), project)).not.toMatch(/break|newRow/i);
  });
  it('keeps breakBefore: true from a reply, and nothing else', () => {
    const o = rawReply();
    o.sections[2].breakBefore = true;
    o.sections[3].breakBefore = false;
    o.images[2].breakBefore = 'yes';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections[2].breakBefore).toBe(true);
    expect(r.page.sections[3]).not.toHaveProperty('breakBefore');
    expect(r.page.images[2].breakBefore).toBe(true);
    expect(r.page.sections[1]).not.toHaveProperty('breakBefore');
    expect(r.warnings.join('\n')).not.toMatch(/breakBefore|unknown/);
  });
  it('ignores one on the intro, keeps one on the top image, and warns about an unreadable value', () => {
    const o = rawReply();
    o.sections[0].breakBefore = true;
    o.images[0].breakBefore = true;
    o.sections[2].breakBefore = 'sometimes';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections[0]).not.toHaveProperty('breakBefore');
    expect(r.page.images[0].breakBefore).toBe(true);
    expect(r.page.sections[2]).not.toHaveProperty('breakBefore');
    expect(r.warnings.join('\n')).toMatch(/Section 3's breakBefore was "sometimes"/);
  });
  it('still drops the old newRow silently and never turns it into a break', () => {
    const o = rawReply();
    o.sections[2].newRow = true;
    o.images[2].newRow = true;
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.warnings.join('\n')).not.toMatch(/newRow/);
    expect(JSON.stringify(r.page)).not.toMatch(/newRow|breakBefore/);
    expect(rows(r.page)[1]).toEqual(['t1', 't2']);

    const p = structuredClone(project);
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    (cs.content!.sections[2] as { newRow?: boolean }).newRow = true;
    // Title already the project name, so the title sync (migrate.test.ts) stays out of this test.
    cs.content!.title = 'Pocket Loop';
    cs.editedFields = ['sections.2.newRow', 'sections.2.body'];
    const m = migrateProject(p).pages.find((d) => d.pageType === 'caseStudy')!;
    expect(JSON.stringify(m.content)).not.toMatch(/newRow|breakBefore/);
    expect(m.editedFields).toEqual(['sections.2.body']);
  });
});
