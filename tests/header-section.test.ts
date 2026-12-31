import { describe, expect, it } from 'vitest';
import { headerItems, headerItemKey, pageBlocks } from '../src/core/blocks.ts';
import { applyDesignChoice } from '../src/core/design.ts';
import {
  insertHeaderBlock, moveBlockIntoHeader, moveHeaderBlockOut, moveHeaderItem,
  setBlockWidth, setHeaderFieldWidth,
} from '../src/core/edit.ts';
import { setElementOverride, elementOverride } from '../src/core/inspector.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { makeProjectFile, parseProjectFile } from '../src/core/project-file.ts';
import { renderPage } from '../src/core/render.ts';
import { siteCss } from '../src/core/style.ts';
import { resolvedDesign } from '../src/core/design.ts';
import { PRESET_IDS } from '../src/core/types.ts';
import { filledExample } from './helpers.ts';

const setup = () => {
  const p = migrateProject(filledExample());
  const home = p.pages.find((d) => d.pageType === 'home')!;
  return { p, home, page: home.content! };
};

describe('header section model', () => {
  it('defaults to headline, subtitle, intro with no stored layout', () => {
    const { page } = setup();
    expect(page.header).toBeUndefined();
    expect(headerItems(page).map(headerItemKey)).toEqual(['field:headline', 'field:subtitle', 'field:lede']);
  });

  it('adds an image into the header row beside a narrowed headline; body never wraps onto it', () => {
    const { p, home, page } = setup();
    const added = insertHeaderBlock(page, 'image', 'field:headline');
    expect(added.error).toBeUndefined();
    let next = setHeaderFieldWidth(added.page, 'headline', 6).page;
    next = setBlockWidth(next, { kind: 'image', imageIndex: added.index }, 6).page;
    expect(headerItems(next).map(headerItemKey)).toEqual(
      ['field:headline', added.key, 'field:subtitle', 'field:lede']);
    // The header image is not a body block, and no body block is in the header.
    expect(pageBlocks(next).some((b) => b.kind === 'image' && b.imageIndex === added.index)).toBe(false);
    home.content = next;
    const html = renderPage(p, next, {}, { editable: true, inlineCss: true });
    const body = html.slice(html.indexOf('<body'));
    const headRow = body.slice(body.indexOf('pc-head-row'), body.indexOf('pc-head-insert'));
    expect(headRow).toContain('pc-head-headline pc-w-6 pc-head-custom');
    expect(headRow).toContain('pc-w-6');
    expect(headRow).toContain('data-pc-block="image"');
    expect(html).toContain('data-pc-add-header="image"');
    const built = renderPage(p, next);
    expect(built).not.toContain('data-pc-block');
    expect(built).toContain('pc-head-row');
  });

  it('moves fields within the header and blocks into and out of it', () => {
    const { page } = setup();
    const moved = moveHeaderItem(page, 'field:subtitle', 'field:headline', 'before').page;
    expect(headerItems(moved).map(headerItemKey)[0]).toBe('field:subtitle');
    const bodyText = pageBlocks(page).find((b) => b.kind === 'text')!;
    const into = moveBlockIntoHeader(page, bodyText, 'field:lede', 'after').page;
    expect(headerItems(into).some((i) => i.kind === 'text')).toBe(true);
    expect(pageBlocks(into).some((b) => b.kind === 'text' && b.sectionIndex === (bodyText as { sectionIndex: number }).sectionIndex)).toBe(false);
    const key = headerItems(into).find((i) => i.kind === 'text')!;
    const out = moveHeaderBlockOut(into, headerItemKey(key)).page;
    expect(headerItems(out).some((i) => i.kind === 'text')).toBe(false);
    expect(moveHeaderBlockOut(page, 'field:headline').error).toContain('stay in the header');
  });

  it('renders the header row in every design, headline still the h1', () => {
    const { p, home, page } = setup();
    const added = insertHeaderBlock(page, 'text', 'field:lede').page;
    home.content = added;
    for (const id of PRESET_IDS) {
      applyDesignChoice(p, { id });
      const html = renderPage(p, added, {}, { editable: true, inlineCss: true });
      expect(html, id).toContain('pc-head-row');
      expect(html, id).toMatch(/<h1[^>]*class="[^"]*pc-headline/);
      expect(html, id).toContain('data-pc-block="head" data-pc-head-field="headline"');
      expect(html, id).toContain('data-pc-add-header="video"');
    }
  });

  it('full inspector fiddles on a header field render and stash per design', () => {
    const { p, home, page } = setup();
    const id = `head:${home.id}:headline`;
    setElementOverride(p, id, {
      fontSize: 20, tracking: 0.02, leading: 1.2, align: 'center', color: '#7c2d12',
      spaceBefore: 24, spaceAfter: 12, background: '#fff7ed', paddingTop: 16,
      paddingBottom: 16, bleed: true, radius: 8,
    });
    const html = renderPage(p, page);
    expect(html).toContain('pc-ov-bleed');
    expect(html).toContain('background:#fff7ed');
    expect(html).toContain('margin-top:24px');
    expect(html).toContain('text-align:center');
    applyDesignChoice(p, { id: 'idesign' });
    expect(elementOverride(p, id)).toEqual({});
    expect(renderPage(p, page)).not.toContain('background:#fff7ed');
    applyDesignChoice(p, { id: 'classic' });
    expect(elementOverride(p, id).background).toBe('#fff7ed');
  });

  it('AI revise keeps the header layout and added blocks; hand edits stay protected', () => {
    const { page } = setup();
    const added = insertHeaderBlock(page, 'image', 'field:headline').page;
    const current = setHeaderFieldWidth(added, 'headline', 6).page;
    const incoming = structuredClone(page);
    incoming.title = 'AI new headline';
    const merged = mergeRevision(current, incoming, ['title']);
    expect(merged.page.title).toBe(current.title);
    expect(merged.page.header?.widths?.headline).toBe(6);
    expect(headerItems(merged.page).some((i) => i.kind === 'image')).toBe(true);
    expect(merged.page.images.some((im) => im.handAdded)).toBe(true);
  });

  it('migration sanitizes a stored layout and drops a designed-order one', () => {
    const { p, home, page } = setup();
    page.header = {
      items: [
        { kind: 'field', field: 'headline' },
        { kind: 'image', id: 'no-such-image' },
        { kind: 'field', field: 'headline' },
      ],
      widths: { headline: 99 as never, subtitle: 6 },
    };
    const migrated = migrateProject(p);
    const mp = migrated.pages.find((d) => d.id === home.id)!.content!;
    expect(headerItems(mp).map(headerItemKey)).toEqual(['field:headline', 'field:subtitle', 'field:lede']);
    expect(mp.header?.widths).toEqual({ subtitle: 6 });
    mp.header = { items: headerItems(mp) };
    const again = migrateProject(migrated);
    expect(again.pages.find((d) => d.id === home.id)!.content!.header).toBeUndefined();
  });

  it('export/import round-trips the header layout', () => {
    const { p, home, page } = setup();
    const added = insertHeaderBlock(page, 'file', 'field:lede').page;
    home.content = setHeaderFieldWidth(added, 'subtitle', 8).page;
    const parsed = parseProjectFile(makeProjectFile(p, {}, { owner: 'jane', repo: 'jane.github.io', branch: 'main', enablePages: true }));
    const rp = parsed.project.pages.find((d) => d.id === home.id)!.content!;
    expect(rp.header?.widths?.subtitle).toBe(8);
    expect(headerItems(rp).some((i) => i.kind === 'file')).toBe(true);
  });
});

describe('headline measure is the block width', () => {
  it('no design caps header or body text inside its block', () => {
    const { p } = setup();
    for (const id of PRESET_IDS) {
      applyDesignChoice(p, { id });
      const css = siteCss(resolvedDesign(p).style, id);
      expect(css, id).not.toMatch(/\.pc-(headline|subtitle|lede|body|text)\{[^}]*max-width/);
      expect(css, id).not.toMatch(/\.pc-hero h1\{[^}]*max-width/);
    }
  });

  it('default headline spans match the old capped measure per design', () => {
    const { p, page } = setup();
    const cols = () => renderPage(p, page, {}, { editable: true })
      .match(/data-pc-head-field="headline" data-pc-cols="(\d+)"/)?.[1];
    const expected = { classic: '6', editorial: '8', gallery: '8', index: '6', idesign: '8', darkroom: '8' } as const;
    for (const id of PRESET_IDS) {
      applyDesignChoice(p, { id });
      expect(cols(), id).toBe(expected[id]);
    }
  });

  it('a full-width body text block starts at the design measure span', () => {
    const { p, page } = setup();
    applyDesignChoice(p, { id: 'editorial' });
    const html = renderPage(p, page, {}, { editable: true });
    expect(html).toContain('pc-col pc-w-8 pc-block');
  });
});
