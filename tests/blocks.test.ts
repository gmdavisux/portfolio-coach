import { describe, expect, it } from 'vitest';
import { COMMON_WIDTHS, OTHER_WIDTHS, defaultWidth, hasLede, packRows, pageBlocks, parseWidth, toCols, widthClass, widthLabel, type Block } from '../src/core/blocks.ts';
import { setBlockNewRow, setBlockWidth, setFactField, setImageField, setImageOutline, setPageField, setSectionField } from '../src/core/edit.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const caseStudy = (): PortfolioPageV1 => filledExample().pages.find((p) => p.pageType === 'caseStudy')!.content!;
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';
const raw = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);

describe('parseWidth', () => {
  const v = (x: unknown) => parseWidth(x).value;
  it('accepts 1 to 12 columns as numbers or text', () => {
    for (let n = 1; n <= 12; n++) expect(parseWidth(n)).toMatchObject({ value: n, coerced: false });
    expect(v('8')).toBe(8);
    expect(v('5 columns')).toBe(5);
    expect(v('col-lg-7')).toBe(7);
    expect(v('9/12')).toBe(9);
  });
  it('migrates the old full / half / third words', () => {
    expect(parseWidth('half')).toMatchObject({ value: 6, coerced: false });
    expect(v('  THIRD ')).toBe(4);
    expect(v('Full')).toBe(12);
    expect(toCols('full')).toBe(12);
    expect(toCols('half')).toBe(6);
    expect(toCols('third')).toBe(4);
    expect(toCols(8)).toBe(8);
    expect(toCols('chunky')).toBeUndefined();
    expect(toCols(13)).toBeUndefined();
  });
  it('accepts fractions, percentages, decimals and words', () => {
    for (const [text, want] of [
      ['1/4', 3], ['1/3', 4], ['5/12', 5], ['1/2', 6], ['7/12', 7], ['2/3', 8], ['3/4', 9], ['1/1', 12],
      ['25%', 3], ['33%', 4], ['50%', 6], ['66.6%', 8], ['75%', 9], ['100%', 12], [50, 6], [0.25, 3], ['0.5', 6],
      ['two thirds', 8], ['two-thirds of the row', 8], ['a quarter', 3], ['three quarters', 9], ['one third', 4],
      ['half width', 6], ['side by side with the next block', 6], ['two columns', 6], ['three-column', 4], ['full width', 12],
    ] as const) expect([text, v(text)]).toEqual([text, want]);
  });
  it('takes the earliest hint', () => {
    expect(v('half now, full later')).toBe(6);
  });
  it('treats missing as missing and nonsense as unknown', () => {
    expect(parseWidth(undefined)).toEqual({ missing: true, value: null });
    expect(parseWidth('')).toEqual({ missing: true, value: null });
    expect(parseWidth('chunky')).toMatchObject({ missing: false, value: null, original: 'chunky' });
    expect(v(0)).toBeNull();
    expect(v(-3)).toBeNull();
    expect(v(250)).toBeNull();
  });
  it('labels widths as fractions where it can', () => {
    expect([12, 6, 4, 8, 3, 9, 5, 7, 1, 2, 10, 11].map(widthLabel)).toEqual(
      ['Full', '1/2', '1/3', '2/3', '1/4', '3/4', '5/12', '7/12', '1/12', '1/6', '5/6', '11/12']);
    expect([...COMMON_WIDTHS, ...OTHER_WIDTHS].map(([c]) => c).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe('width in the hand-back', () => {
  it('defaults to 12 (gallery images: 4) and fills explicit values in', () => {
    const r = extractHandback(wrap(raw()));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.map((s) => s.width)).toEqual([12, 6, 6, 12, 12, 12]);
    expect(r.page.images.map((i) => i.width)).toEqual([12, 12, 4, 4, 12]);
    expect(r.warnings).toEqual([]);
  });
  it('is forgiving: old words, fractions, nonsense, hero forced to full', () => {
    const o = raw();
    o.sections[1].width = 'Half';
    o.sections[2].width = 'about 1/3 of the row';
    o.sections[3].width = 'chunky';
    o.sections[4].width = '2/3';
    o.images[0].width = 4; // hero
    o.images[1].width = '50%';
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.slice(1, 5).map((s) => s.width)).toEqual([6, 4, 12, 8]);
    expect(r.page.images[0].width).toBe(12);
    expect(r.page.images[1].width).toBe(6);
    const w = r.warnings.join('\n');
    expect(w).not.toMatch(/Section 2's width|Section 3's width|Section 5's width|Image 2's width/);
    expect(w).toMatch(/Section 4's width was "chunky"; it should be 1 to 12 columns/);
  });
  it('reads newRow forgivingly and only keeps it when true', () => {
    const o = raw();
    o.sections[2].newRow = true;
    o.sections[3].newRow = 'yes';
    o.sections[4].newRow = false;
    o.sections[5].newRow = 'maybe';
    o.images[0].newRow = true; // hero: ignored
    const r = extractHandback(wrap(o));
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.sections.map((s) => s.newRow ?? false)).toEqual([false, false, true, true, false, false]);
    expect('newRow' in r.page.sections[4]).toBe(false);
    expect('newRow' in r.page.images[0]).toBe(false);
    expect(r.warnings.join('\n')).toMatch(/Section 6's newRow was "maybe"/);
  });
});

describe('blocks and rows', () => {
  it('lists blocks in order: each section, then its images; the intro is not a block', () => {
    const p = caseStudy();
    expect(hasLede(p)).toBe(true);
    const blocks = pageBlocks(p);
    expect(blocks.map((b) => (b.kind === 'text' ? `t${b.sectionIndex}` : `i${b.imageIndex}`))).toEqual(
      ['t1', 't2', 'i1', 'i2', 'i3', 't3', 'i4', 't4', 't5']);
    expect(blocks.find((b) => b.kind === 'text' && b.sectionIndex === 1)!.width).toBe(6);
  });
  it('keeps old saved content loading: no widths gives defaults, old words become columns', () => {
    const p = caseStudy();
    for (const s of p.sections) delete s.width;
    for (const i of p.images) delete i.width;
    expect(pageBlocks(p).map((b) => b.width)).toEqual([12, 12, 12, 4, 4, 12, 12, 12, 12]);
    (p.sections[1] as { width?: unknown }).width = 'half';
    (p.sections[2] as { width?: unknown }).width = 'third';
    expect(pageBlocks(p).slice(0, 2).map((b) => b.width)).toEqual([6, 4]);
    expect(defaultWidth('gallery')).toBe(4);
    expect(defaultWidth('inline')).toBe(12);
  });
  it('includes images attached to the intro section (e.g. an About headshot)', () => {
    const about = filledExample().pages.find((p) => p.pageType === 'about')!.content!;
    expect(pageBlocks(about)[0]).toMatchObject({ kind: 'image', imageIndex: 0 });
  });
  it('can leave images out', () => {
    expect(pageBlocks(caseStudy(), (im) => !im.optional).some((b) => b.kind === 'image' && b.imageIndex === 3)).toBe(false);
  });
  const b = (w: number, newRow = false): Block => ({ kind: 'text', sectionIndex: 0, width: w, newRow });
  const widths = (rows: Block[][]) => rows.map((r) => r.map((x) => x.width));
  it('puts blocks in one row while they add up to 12 or less', () => {
    expect(widths(packRows([b(4), b(8)]))).toEqual([[4, 8]]);
    expect(widths(packRows([b(3), b(3), b(6)]))).toEqual([[3, 3, 6]]);
    expect(widths(packRows([b(4), b(4), b(4), b(4)]))).toEqual([[4, 4, 4], [4]]);
    expect(widths(packRows([b(6), b(6), b(12), b(3), b(9)]))).toEqual([[6, 6], [12], [3, 9]]);
  });
  it('wraps when a block does not fit', () => {
    expect(widths(packRows([b(8), b(6)]))).toEqual([[8], [6]]);
    expect(widths(packRows([b(5), b(5), b(5)]))).toEqual([[5, 5], [5]]);
    expect(packRows([])).toEqual([]);
  });
  it('starts a new row for a block marked newRow, even when it would fit', () => {
    expect(widths(packRows([b(4), b(4, true), b(4)]))).toEqual([[4], [4, 4]]);
    expect(widths(packRows([b(6, true), b(6)]))).toEqual([[6, 6]]); // first block: no empty row
    expect(widths(packRows([b(12), b(6, true)]))).toEqual([[12], [6]]);
  });
  it('maps columns to Bootstrap classes that stack on mobile', () => {
    expect(widthClass(4)).toBe('col-12 col-lg-4');
    expect(widthClass(12)).toBe('col-12 col-lg-12');
  });
});

describe('edit operations', () => {
  it('sets a block width without changing the original', () => {
    const p = caseStudy();
    const r = setBlockWidth(p, { kind: 'text', sectionIndex: 3 }, 4);
    expect(r.page.sections[3].width).toBe(4);
    expect(p.sections[3].width).toBe(12);
    expect(setBlockWidth(p, { kind: 'image', imageIndex: 1 }, 7).page.images[1].width).toBe(7);
    expect(setBlockWidth(p, { kind: 'text', sectionIndex: 99 }, 6).error).toBeTruthy();
    expect(setBlockWidth(p, { kind: 'text', sectionIndex: 3 }, 13).error).toMatch(/1 to 12/);
    expect(setBlockWidth(p, { kind: 'text', sectionIndex: 3 }, 2.5).error).toBeTruthy();
  });
  it('toggles a row break', () => {
    const p = caseStudy();
    const on = setBlockNewRow(p, { kind: 'text', sectionIndex: 2 }, true).page;
    expect(on.sections[2].newRow).toBe(true);
    expect('newRow' in setBlockNewRow(on, { kind: 'text', sectionIndex: 2 }, false).page.sections[2]).toBe(false);
    expect(setBlockNewRow(p, { kind: 'image', imageIndex: 2 }, true).page.images[2].newRow).toBe(true);
    expect(p.sections[2].newRow).toBeUndefined();
  });
  it('edits the subtitle; clearing it removes it', () => {
    const p = caseStudy();
    expect(setPageField(p, 'subtitle', '  Helion  Tools ').page.subtitle).toBe('Helion Tools');
    expect('subtitle' in setPageField(p, 'subtitle', ' ').page).toBe(false);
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
  it('turns an image outline off, and omits the field when it is on', () => {
    const p = caseStudy();
    expect(p.images[0].outline).toBeUndefined();
    const off = setImageOutline(p, 0, false).page;
    expect(off.images[0].outline).toBe(false);
    expect('outline' in setImageOutline(off, 0, true).page.images[0]).toBe(false);
    expect(setImageOutline(p, 99, false).error).toBeTruthy();
    expect(p.images[0].outline).toBeUndefined();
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
