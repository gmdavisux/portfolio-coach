// Images that sat on a removed text block stay on the page (rendered as
// figures), even when the block's images move to the block before it.
// Covers the preview count the smoke asserts after removing a text block.
import { describe, expect, it } from 'vitest';
import { renderPage } from '../src/core/render.ts';
import { removeImage, removeSection } from '../src/core/remove.ts';
import { filledExample } from './helpers.ts';
import type { ImageFile } from '../src/core/types.ts';

const png: ImageFile = { ext: 'png', data: new Uint8Array([137, 80, 78, 71]) };
const figures = (html: string) => (html.match(/data-pc-figure="/g) ?? []).length;

describe('removing a text block keeps its images as figures', () => {
  it('keeps at least 3 figures after removing image 1 and section 2', () => {
    const p = filledExample();
    const d = p.pages.find((x) => x.pageType === 'caseStudy')!;
    const c = d.content!;
    // The smoke's edits + revise merge, as the content stands before line 606.
    c.sections[1].heading = 'Why it mattered';
    c.sections[2].body = 'AI revised the approach.';
    c.sections[4].width = 4;
    c.sections[5].body = 'Edited in the **Edit** tab.\n\n**Shipped** in 2024.';
    c.title = 'Pocket Loop: revised by AI';
    c.metaDescription = 'A search line I wrote myself.';
    c.images[1].outline = false;
    c.images[1].caption = 'A van, packed';
    c.images[1].alt = 'Van shelves, edited in Preview';
    // Files: hero and van-research have one; cad-render's was removed at gap 6.
    const store: Record<string, ImageFile> = {
      'pocket-loop/hero': png,
      'pocket-loop/van-research': png,
    };
    const render = (content: typeof c) =>
      renderPage(p, content, store, { inlineCss: true, editable: true });
    const before = figures(render(c));
    const afterImage = removeImage(c, 1);
    expect(afterImage.error).toBeUndefined();
    delete store['pocket-loop/van-research'];
    const n1 = figures(render(afterImage.page));
    const afterSection = removeSection(afterImage.page, 2);
    expect(afterSection.error).toBeUndefined();
    const n2 = figures(render(afterSection.page));
    expect(before).toBe(4);
    expect(n1).toBe(before - 1);
    expect(n2).toBeGreaterThanOrEqual(3);
  });
});
