// Page settings holds everything the old Edit tab could do that the Preview cannot reach.
// One test per gap, read from the HTML the drawer shows.
import { describe, expect, it } from 'vitest';
import { filledExample } from './helpers.ts';
import { pageSettingsHtml, SETTINGS_SECTIONS, type SettingsContext } from '../src/app/page-settings.ts';
import { cardImageIndex } from '../src/core/render.ts';
import { escapeHtml } from '../src/core/markdown.ts';
import { migrateProject } from '../src/core/migrate.ts';
import type { PageType, SiteProject } from '../src/core/types.ts';

function html(project: SiteProject, type: PageType, files: string[] = []): string {
  const draft = project.pages.find((p) => p.pageType === type)!;
  const ctx: SettingsContext = {
    draft, page: draft.content!, drafts: project.pages,
    hasFile: (k) => files.includes(k), fileUrl: (k) => `blob:${k}`,
    open: new Set(SETTINGS_SECTIONS),
  };
  return pageSettingsHtml(ctx);
}
const slot = (h: string, id: string) => {
  const start = h.indexOf(`data-testid="slot-${id}"`);
  expect(start, `slot-${id}`).toBeGreaterThan(-1);
  const next = h.indexOf('data-slot-card=', start + 20);
  return h.slice(start, next === -1 ? undefined : next);
};

describe('Page settings', () => {
  it('gap 1: an optional image with no photo (hidden in Preview) can get one', () => {
    const h = html(filledExample(), 'caseStudy');
    const s = slot(h, 'cad-render');
    expect(s).toContain('hidden in Preview until it has a photo');
    expect(s).toContain('data-testid="img-cad-render"');
    expect(s).toContain('type="file"');
    expect(h).toContain('1 hidden in Preview');
    expect(slot(html(filledExample(), 'caseStudy', ['example-caseStudy/cad-render']), 'cad-render')).not.toContain('hidden in Preview until');
  });

  it('gap 2: search text is editable, and on a case study it says it is also the home card text', () => {
    const p = filledExample();
    const cs = html(p, 'caseStudy');
    expect(cs).toContain('data-testid="edit-page-metaDescription"');
    expect(cs).toContain('Search and home-card text');
    const about = html(p, 'about');
    expect(about).toContain('data-testid="edit-page-metaDescription"');
    expect(about).not.toContain('home-card');
    expect(cs).toContain(escapeHtml(p.pages.find((d) => d.pageType === 'caseStudy')!.content!.metaDescription));
  });

  it('gap 3: the menu label and "show in the site menu" are editable', () => {
    const h = html(filledExample(), 'caseStudy');
    expect(h).toContain('data-testid="edit-page-navLabel"');
    expect(h).toMatch(/type="checkbox"[^>]*data-edit="page:includeInNav"[^>]*checked|checked[^>]*data-edit="page:includeInNav"/);
  });

  it('gap 4: the web address is editable on every page but Home', () => {
    const p = filledExample();
    const cs = html(p, 'caseStudy');
    expect(cs).toContain('data-testid="edit-page-slug"');
    expect(cs).toContain('/work/');
    expect(html(p, 'home')).not.toContain('data-testid="edit-page-slug"');
  });

  it('gap 5: Home lists each case study card, and says to click it in the preview', () => {
    const p = filledExample();
    const h = html(p, 'home');
    const slug = p.pages.find((d) => d.pageType === 'caseStudy')!.content!.slug;
    expect(h).toContain('data-testid="settings-cards"');
    expect(h).toContain(`data-testid="card-${slug}"`);
    expect(h).toContain('Click the card in the preview to change its photo and crop.');
    expect(html(p, 'caseStudy')).not.toContain('data-testid="settings-cards"');
  });

  it('gap 5b: the card photo and crop live in the preview panel, not in Page settings', () => {
    const p = filledExample();
    const h = html(p, 'home');
    const slug = p.pages.find((d) => d.pageType === 'caseStudy')!.content!.slug;
    expect(h).not.toContain(`data-testid="card-fit-${slug}"`);
    expect(h).not.toContain(`data-testid="card-img-${slug}"`);
    expect(h).toContain('card photo (its hero image)');
    // With a separate card photo stored, the card says so.
    const withCard = html(p, 'home', ['example-caseStudy/card']);
    expect(withCard).toContain('card photo (a separate photo for the card)');
  });

  it('gap 6: "Remove photo, keep the spot" shows only when a photo is stored', () => {
    const p = filledExample();
    expect(html(p, 'caseStudy')).not.toContain('data-testid="rmimg-hero"');
    const h = html(p, 'caseStudy', ['example-caseStudy/hero']);
    expect(slot(h, 'hero')).toContain('data-testid="rmimg-hero"');
    expect(slot(h, 'hero')).toContain('Remove photo, keep the spot');
  });

  it('gap 7: the suggested shot is editable for each image', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const h = html(p, 'caseStudy');
    cs.images.forEach((_, i) => expect(h).toContain(`data-testid="edit-image-${i}-suggestedShot"`));
  });

  it('gap 8: a block without a heading can be given one (the intro is left out)', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    cs.sections[2].heading = null;
    const h = html(p, 'caseStudy');
    expect(h).toContain('data-testid="edit-section-2-heading"');
    expect(h).toContain('no heading yet');
    expect(h).toContain('data-testid="edit-section-1-heading"');
    expect(h).not.toContain('data-testid="edit-section-0-heading"');
  });

  it('marks fields you edited by hand', () => {
    const p = filledExample();
    const d = p.pages.find((x) => x.pageType === 'caseStudy')!;
    d.editedFields = ['navLabel'];
    expect(html(p, 'caseStudy')).toMatch(/Menu label <span class="edited-tag"/);
  });

  it('an old save (same stored format) shows the same settings after loading', () => {
    const p = filledExample();
    const loaded = migrateProject(JSON.parse(JSON.stringify(p)) as SiteProject);
    expect(html(loaded, 'caseStudy')).toBe(html(p, 'caseStudy'));
    expect(html(loaded, 'home')).toBe(html(p, 'home'));
  });
});

describe('cardImageIndex', () => {
  it('uses the hero, else the first image, else none', () => {
    const img = (purpose: string) => ({ purpose }) as never;
    expect(cardImageIndex({ images: [img('inline'), img('hero')] })).toBe(1);
    expect(cardImageIndex({ images: [img('inline'), img('gallery')] })).toBe(0);
    expect(cardImageIndex({ images: [] })).toBe(-1);
  });
});
