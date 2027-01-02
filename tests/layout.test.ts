import { describe, expect, it } from 'vitest';
import { packRows, pageBlocks } from '../src/core/blocks.ts';
import { deriveLayout, layoutOrder, normalizeLayout } from '../src/core/layout.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { migratePage, migrateProject } from '../src/core/migrate.ts';
import { makeProjectFile, parseProjectFile } from '../src/core/project-file.ts';
import { buildSite, renderPage } from '../src/core/render.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1, SiteProject } from '../src/core/types.ts';

const page = (over: Partial<PortfolioPageV1> = {}): PortfolioPageV1 => ({
  schemaVersion: 1,
  pageType: 'caseStudy',
  slug: 'loop',
  title: 'Loop',
  metaDescription: 'A loop.',
  navLabel: 'Loop',
  includeInNav: true,
  sections: [{ id: 'intro', heading: null, body: 'Intro.' }],
  images: [],
  facts: [],
  openQuestions: [],
  assumptions: [],
  ...over,
});

const image = (id: string, width: number, extra: object = {}) => ({
  id, suggestedShot: id, purpose: 'inline' as const, width, alt: id,
  sectionIndex: 0, optional: false, ...extra,
});

/** Gary's layout: 8/12 large image beside a 4/12 column of two stacked
 *  images with captions. Flat packing cannot represent it (8+4+4 wraps
 *  the third image under the large one). */
const stackedPage = (): PortfolioPageV1 => page({
  images: [
    image('large', 8, { caption: 'Large' }),
    image('small-1', 4, { caption: 'Small one' }),
    image('small-2', 4, { caption: 'Small two' }),
  ],
  layout: {
    version: 1,
    rows: [{
      id: 'row-main',
      columns: [
        { id: 'col-large', span: 8, blocks: ['image:large'] },
        { id: 'col-stack', span: 4, blocks: ['image:small-1', 'image:small-2'] },
      ],
    }],
  },
});

const projectWith = (content: PortfolioPageV1): SiteProject => ({
  version: 1,
  settings: { siteUrl: 'https://jane.github.io', draftMode: 'paste', showCredit: false },
  pages: [{ id: 'case-1', pageType: 'caseStudy', answers: {}, content }],
});

describe('layout derivation from legacy packing', () => {
  it('derives one-block columns matching packRows spans, breaks, and overflow wrap', () => {
    const p = page({
      sections: [
        { id: 'intro', heading: null, body: 'Intro.' },
        { id: 'a', heading: 'A', body: 'A.', width: 6 },
        { id: 'b', heading: 'B', body: 'B.', width: 6 },
        { id: 'c', heading: 'C', body: 'C.', width: 6, breakBefore: true },
        { id: 'd', heading: 'D', body: 'D.', width: 8 },
        { id: 'e', heading: 'E', body: 'E.', width: 8 },
      ],
    });
    const layout = deriveLayout(p);
    expect(layout.rows.map((r) => r.columns.map((c) => c.span))).toEqual([[6, 6], [6], [8], [8]]);
    expect(layoutOrder(layout)).toEqual(['text:a', 'text:b', 'text:c', 'text:d', 'text:e']);
    // Same rows the legacy packer makes.
    expect(packRows(pageBlocks(p)).map((r) => r.map((b) => b.width)))
      .toEqual(layout.rows.map((r) => r.columns.map((c) => c.span)));
  });

  it('excludes the intro and header blocks, keeps media order', () => {
    const p = page({
      sections: [
        { id: 'intro', heading: null, body: 'Intro.' },
        { id: 'head-block', heading: 'In header', body: 'H.', width: 6, handAdded: true },
        { id: 'a', heading: 'A', body: 'A.', width: 6 },
      ],
      images: [image('one', 4, { sectionIndex: 2 }), image('two', 4, { sectionIndex: 2, seq: -1 })],
      header: { items: [{ kind: 'field', field: 'headline' }, { kind: 'text', id: 'head-block' }] },
    });
    expect(layoutOrder(deriveLayout(p))).toEqual(['text:a', 'image:two', 'image:one']);
  });

  it('deriving twice gives identical ids', () => {
    const p = stackedPage();
    delete p.layout;
    expect(deriveLayout(p)).toEqual(deriveLayout(p));
  });
});

describe('layout migration', () => {
  it('stores a derived layout and is idempotent', () => {
    const once = migratePage(page({
      sections: [
        { id: 'intro', heading: null, body: 'Intro.' },
        { id: 'a', heading: 'A', body: 'A.', width: 8 },
        { id: 'b', heading: 'B', body: 'B.', width: 4 },
      ],
    }), []);
    expect(once.layout?.rows).toHaveLength(1);
    expect(once.layout?.rows[0].columns.map((c) => c.span)).toEqual([8, 4]);
    expect(migratePage(once, [])).toEqual(once);
  });

  it('keeps a stored stacked layout through migration, ids and all', () => {
    const m = migratePage(stackedPage(), []);
    expect(m.layout).toEqual(stackedPage().layout);
    expect(migratePage(m, [])).toEqual(m);
  });

  it('drops a bogus stored layout back to derivation', () => {
    const p = page({
      sections: [
        { id: 'intro', heading: null, body: 'Intro.' },
        { id: 'a', heading: 'A', body: 'A.', width: 6 },
      ],
      layout: { version: 1, rows: [{ id: 'r', columns: [{ id: 'c', span: 99, blocks: ['image:ghost', 'text:a', 'text:a'] }] }] } as never,
    });
    const m = migratePage(p, []);
    expect(layoutOrder(m.layout!)).toEqual(['text:a']);
    expect(m.layout!.rows[0].columns[0].span).toBe(6);
  });

  it('stores no layout on a page with no body blocks', () => {
    expect(migratePage(page(), []).layout).toBeUndefined();
  });

  it('migrating the example project gives every page a layout, twice is a no-op', () => {
    const once = migrateProject(filledExample());
    for (const d of once.pages)
      if (d.content && pageBlocks(d.content).length) expect(d.content.layout?.rows.length).toBeGreaterThan(0);
    expect(migrateProject(once)).toEqual(once);
  });
});

describe('layout reconciliation with flat edits', () => {
  it('a width change re-derives a stack-free layout, keeping ids', () => {
    const p = migratePage(page({
      sections: [
        { id: 'intro', heading: null, body: 'Intro.' },
        { id: 'a', heading: 'A', body: 'A.', width: 6 },
        { id: 'b', heading: 'B', body: 'B.', width: 6 },
      ],
    }), []);
    const rowId = p.layout!.rows[0].id;
    p.sections[1].width = 12;
    const layout = normalizeLayout(p);
    expect(layout.rows.map((r) => r.columns.map((c) => c.span))).toEqual([[12], [6]]);
    expect(layout.rows[0].id).toBe(rowId);
  });

  it('removing a stacked block keeps the stack; removing both dissolves the column', () => {
    const one = stackedPage();
    one.images = one.images.filter((i) => i.id !== 'small-1');
    expect(normalizeLayout(one).rows[0].columns).toEqual([
      { id: 'col-large', span: 8, blocks: ['image:large'] },
      { id: 'col-stack', span: 4, blocks: ['image:small-2'] },
    ]);
    const both = stackedPage();
    both.images = both.images.filter((i) => i.id === 'large');
    expect(normalizeLayout(both).rows[0].columns).toEqual([
      { id: 'col-large', span: 8, blocks: ['image:large'] },
    ]);
  });

  it('a width change on a stacked block resizes its column', () => {
    const p = stackedPage();
    p.images[1].width = 6;
    expect(normalizeLayout(p).rows[0].columns[1].span).toBe(6);
  });

  it('a newly appeared block lands beside its flat-order neighbor, stack intact', () => {
    const p = stackedPage();
    p.images.push(image('new', 12, { seq: 99 }));
    const layout = normalizeLayout(p);
    expect(layout.rows[0].columns.map((c) => c.blocks)).toEqual([
      ['image:large'], ['image:small-1', 'image:small-2'], ['image:new'],
    ]);
  });
});

describe('stacked layout rendering', () => {
  it('renders 8 beside a 4 stack, captions inside, narrow order column by column', () => {
    const p = stackedPage();
    const html = renderPage(projectWith(p), p, {});
    expect(html).toContain('pc-row pc-row-stacked');
    expect(html).toContain('pc-layout-stack pc-col pc-w-4');
    const order = ['Large', 'Small one', 'Small two'].map((c) => html.indexOf(`>${c}<`));
    expect(order[0]).toBeGreaterThan(-1);
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    // Both small captions sit inside the stack column, after the large image.
    const stackAt = html.indexOf('pc-layout-stack');
    expect(html.indexOf('>Small one<')).toBeGreaterThan(stackAt);
    expect(html.indexOf('>Large<')).toBeLessThan(stackAt);
    // Published HTML carries structure, never editor attributes.
    expect(html).not.toMatch(/data-pc-layout|contenteditable/);
  });

  it('editable preview names row and column ids for later slices', () => {
    const p = stackedPage();
    const html = renderPage(projectWith(p), p, {}, { editable: true });
    expect(html).toContain('data-pc-layout-row="row-main"');
    expect(html).toContain('data-pc-layout-column="col-stack"');
  });

  it('export contains the stack structure and stack CSS', () => {
    const { files } = buildSite(projectWith(stackedPage()));
    const html = files.find((f) => f.path === 'work/loop/index.html')!.content as string;
    const css = files.find((f) => f.path === 'assets/site.css')!.content as string;
    expect(html).toContain('pc-layout-stack pc-col pc-w-4');
    expect(css).toContain('.pc-layout-col{display:contents}');
    expect(css).toContain('.pc-layout-stack{display:flex');
  });

  it('a migrated legacy page renders the same blocks in the same rows as packing', () => {
    const project = migrateProject(filledExample());
    const cs = project.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const html = renderPage(project, cs, {});
    const rowSpans = [...html.matchAll(/<div class="pc-row">([\s\S]*?)\n    <\/div>/g)]
      .map((m) => [...m[1].matchAll(/class="pc-col pc-w-(\d+) pc-block/g)].map((x) => Number(x[1])));
    const packed = packRows(pageBlocks(cs, (im) => !im.optional))
      .map((r) => r.map((b) => b.width));
    // Text measure spans can shrink a full-width text block per design;
    // every other span matches packing exactly.
    expect(rowSpans.length).toBe(packed.length);
    rowSpans.forEach((spans, i) => spans.forEach((s, j) => expect(s).toBeLessThanOrEqual(packed[i][j])));
  });
});

describe('layout preservation across AI revise and project file', () => {
  it('merge keeps the stack for surviving blocks and places new AI blocks', () => {
    const current = stackedPage();
    const incoming = page({
      images: [
        image('large', 8, { caption: 'Large, revised' }),
        image('small-1', 4), image('small-2', 4),
        image('fresh', 12, { seq: 50 }),
      ],
    });
    const merged = mergeRevision(current, incoming, []);
    expect(merged.page.layout?.rows[0].columns.map((c) => c.blocks)).toEqual([
      ['image:large'], ['image:small-1', 'image:small-2'], ['image:fresh'],
    ]);
    expect(merged.page.images.find((i) => i.id === 'large')?.caption).toBe('Large, revised');
  });

  it('merge purges a block the AI dropped from the stack', () => {
    const merged = mergeRevision(stackedPage(), page({
      images: [image('large', 8), image('small-2', 4)],
    }), []);
    expect(layoutOrder(merged.page.layout!)).toEqual(['image:large', 'image:small-2']);
  });

  it('project file round-trips the stacked layout', () => {
    const bytes = makeProjectFile(projectWith(stackedPage()), {}, {
      owner: 'jane', repo: 'jane.github.io', branch: 'main', enablePages: true,
    });
    const back = parseProjectFile(bytes);
    expect(back.project.pages[0].content?.layout).toEqual(stackedPage().layout);
  });
});
