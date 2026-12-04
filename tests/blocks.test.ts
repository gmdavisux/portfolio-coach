import { describe, expect, it } from 'vitest';
import { defaultWidth, hasLede, packRows, pageBlocks, parseWidth, WIDTH_CLASS, type Block } from '../src/core/blocks.ts';
import { setBlockWidth, setFactField, setImageField, setPageField, setSectionField } from '../src/core/edit.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const caseStudy = (): PortfolioPageV1 => filledExample().pages.find((p) => p.pageType === 'caseStudy')!.content!;
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';
const raw = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);

describe('parseWidth', () => {
  it('accepts exact values in any case', () => {
    expect(parseWidth('half')).toMatchObject({ value: 'half', coerced: false });
    expect(parseWidth('  THIRD ')).toMatchObject({ value: 'third' });
    expect(parseWidth('Full')).toMatchObject({ value: 'full' });
  });
  it('infers from hints', () => {
    for (const [text, want] of [
      ['half width', 'half'], ['1/2', 'half'], ['50%', 'half'], ['two columns', 'half'], ['side by side with the next block', 'half'],
      ['one third', 'third'], ['1/3', 'third'], ['33%', 'third'], ['three-column', 'third'],
      ['full width', 'full'], ['100%', 'full'],
    ] as const) expect(parseWidth(text)).toMatchObject({ value: want });
  });
  it('takes the earliest hint', () => {
    expect(parseWidth('half now, full later')).toMatchObject({ value: 'half' });
  });
  it('treats missing as missing and nonsense as unknown', () => {
    expect(parseWidth(undefined)).toEqual({ missing: true, value: null });
    expect(parseWidth('')).toEqual({ missing: true, value: null });
    expect(parseWidth('chunky')).toMatchObject({ missing: false, value: null, original: 'chunky' });
    expect(parseWidth(7)).toMatchObject({ value: null });
  });
});

describe('width in the hand-back', () => {
  it('defaults to full (gallery images: third) and fills explicit values in', () => {
    const r = extractHandback(wrap(raw()));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.map((s) => s.width)).toEqual(['full', 'half', 'half', 'full', 'full', 'full']);
    expect(r.page.images.map((i) => i.width)).toEqual(['full', 'full', 'third', 'third', 'full']);
    expect(r.warnings).toEqual([]);
  });
  it('is forgiving: infers, warns on nonsense, forces hero to full', () => {
    const o = raw();
    o.sections[1].width = 'Half';
    o.sections[2].width = 'about 1/3 of the row';
    o.sections[3].width = 'chunky';
    o.images[0].width = 'half'; // hero
    o.images[1].width = '50%';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.slice(1, 4).map((s) => s.width)).toEqual(['half', 'third', 'full']);
    expect(r.page.images[0].width).toBe('full');
    expect(r.page.images[1].width).toBe('half');
    const w = r.warnings.join('\n');
    expect(w).not.toMatch(/Section 2's width/); // plain "Half" is just case
    expect(w).toMatch(/Section 3's width was "about 1\/3 of the row"; used "third"/);
    expect(w).toMatch(/Section 4's width was "chunky"; it must be "full", "half", or "third". Used "full"/);
    expect(w).toMatch(/Image 2's width was "50%"; used "half"/);
  });
});

describe('blocks and rows', () => {
  it('lists blocks in order: each section, then its images; the intro is not a block', () => {
    const p = caseStudy();
    expect(hasLede(p)).toBe(true);
    const blocks = pageBlocks(p);
    expect(blocks.map((b) => (b.kind === 'text' ? `t${b.sectionIndex}` : `i${b.imageIndex}`))).toEqual(
      ['t1', 't2', 'i1', 'i2', 'i3', 't3', 'i4', 't4', 't5']);
    expect(blocks.find((b) => b.kind === 'text' && b.sectionIndex === 1)!.width).toBe('half');
  });
  it('keeps old saved content (no widths) loading with the defaults', () => {
    const p = caseStudy();
    for (const s of p.sections) delete s.width;
    for (const i of p.images) delete i.width;
    expect(pageBlocks(p).map((b) => b.width)).toEqual(['full', 'full', 'full', 'third', 'third', 'full', 'full', 'full', 'full']);
    expect(defaultWidth('gallery')).toBe('third');
    expect(defaultWidth('inline')).toBe('full');
  });
  it('includes images attached to the intro section (e.g. an About headshot)', () => {
    const about = filledExample().pages.find((p) => p.pageType === 'about')!.content!;
    expect(pageBlocks(about)[0]).toMatchObject({ kind: 'image', imageIndex: 0 });
  });
  it('can leave images out', () => {
    expect(pageBlocks(caseStudy(), (im) => !im.optional).some((b) => b.kind === 'image' && b.imageIndex === 3)).toBe(false);
  });
  const b = (w: Block['width']): Block => ({ kind: 'text', sectionIndex: 0, width: w });
  it('packs consecutive blocks into 12-column rows', () => {
    expect(packRows([b('half'), b('half'), b('full'), b('third'), b('third'), b('third'), b('half')]).map((r) => r.map((x) => x.width)))
      .toEqual([['half', 'half'], ['full'], ['third', 'third', 'third'], ['half']]);
  });
  it('starts a new row when a block does not fit', () => {
    expect(packRows([b('half'), b('third'), b('third')]).map((r) => r.map((x) => x.width))).toEqual([['half', 'third'], ['third']]);
    expect(packRows([b('third'), b('half')]).map((r) => r.map((x) => x.width))).toEqual([['third', 'half']]);
    expect(packRows([])).toEqual([]);
  });
  it('maps widths to Bootstrap classes that stack on mobile', () => {
    expect(WIDTH_CLASS).toEqual({ full: 'col-12 col-lg-12', half: 'col-12 col-lg-6', third: 'col-12 col-lg-4' });
  });
});

describe('edit operations', () => {
  it('sets a block width without changing the original', () => {
    const p = caseStudy();
    const r = setBlockWidth(p, { kind: 'text', sectionIndex: 3 }, 'third');
    expect(r.page.sections[3].width).toBe('third');
    expect(p.sections[3].width).toBe('full');
    expect(setBlockWidth(p, { kind: 'image', imageIndex: 1 }, 'half').page.images[1].width).toBe('half');
    expect(setBlockWidth(p, { kind: 'text', sectionIndex: 99 }, 'half').error).toBeTruthy();
  });
  it('edits section text and headings, refusing empty bodies', () => {
    const p = caseStudy();
    expect(setSectionField(p, 1, 'body', '  New **text**\r\nline  ').page.sections[1].body).toBe('New **text**\nline');
    expect(setSectionField(p, 1, 'heading', 'Why it mattered').page.sections[1].heading).toBe('Why it mattered');
    expect(setSectionField(p, 2, 'heading', '').page.sections[2].heading).toBeNull();
    expect(setSectionField(p, 1, 'body', '   ').error).toMatch(/cannot be empty/);
    expect(setSectionField(p, 0, 'heading', 'x').page.sections[0].heading).toBe('x');
  });
  it('edits image notes; description may be cleared, alt may not', () => {
    const p = caseStudy();
    expect(setImageField(p, 0, 'alt', ' New alt ').page.images[0].alt).toBe('New alt');
    expect(setImageField(p, 0, 'description', 'x').page.images[0].description).toBe('x');
    expect('description' in setImageField(p, 0, 'description', '').page.images[0]).toBe(false);
    expect(setImageField(p, 0, 'alt', '').error).toBeTruthy();
  });
  it('edits facts and page fields, validating the slug', () => {
    const p = caseStudy();
    expect(setFactField(p, 0, 'value', ' Helion  Tools ').page.facts[0].value).toBe('Helion Tools');
    expect(setFactField(p, 0, 'label', '').error).toBeTruthy();
    expect(setPageField(p, 'title', ' Pocket  Loop 2 ').page.title).toBe('Pocket Loop 2');
    expect(setPageField(p, 'slug', 'pocket-loop-2').page.slug).toBe('pocket-loop-2');
    expect(setPageField(p, 'slug', 'Pocket Loop').error).toMatch(/lowercase/);
    expect(setPageField(p, 'slug', 'trail-lamp', { takenSlugs: ['trail-lamp'] }).error).toMatch(/already uses/);
    expect(setPageField(p, 'slug', 'index').error).toMatch(/Only the Home/);
    expect(setPageField(p, 'includeInNav', false).page.includeInNav).toBe(false);
    expect(setPageField(p, 'navLabel', '').error).toBeTruthy();
  });
});
