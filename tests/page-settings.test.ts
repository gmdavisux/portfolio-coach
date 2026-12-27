// Page settings holds everything the old Edit tab could do that the Preview cannot reach.
// One test per gap, read from the HTML the drawer shows.
import { describe, expect, it } from 'vitest';
import { filledExample } from './helpers.ts';
import { pageSettingsHtml, SETTINGS_SECTIONS, type SettingsContext } from '../src/app/page-settings.ts';
import { cardImageIndex } from '../src/core/render.ts';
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
  it('gap 1: an optional image with no file shows a placeholder and can get one', () => {
    const h = html(filledExample(), 'caseStudy');
    const s = slot(h, 'cad-render');
    expect(s).not.toContain('hidden in Preview');
    expect(s).toContain('data-testid="img-cad-render"');
    expect(s).toContain('type="file"');
    expect(h).toContain('>Images<');
  });

  it('gap 2: search text is editable on Home and About, but a case study has no Search section (its card text on the home page is the editor)', () => {
    const p = filledExample();
    const about = html(p, 'about');
    expect(about).toContain('data-testid="edit-page-metaDescription"');
    expect(about).toContain('data-testid="settings-search"');
    expect(html(p, 'home')).toContain('data-testid="edit-page-metaDescription"');
    const cs = html(p, 'caseStudy');
    expect(cs).not.toContain('data-testid="edit-page-metaDescription"');
    expect(cs).not.toContain('data-testid="settings-search"');
    expect(cs).not.toContain('Search and home-card text');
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

  it('gap 5: there is no Cards section any more; the Home preview shows the cards', () => {
    const p = filledExample();
    expect(SETTINGS_SECTIONS).not.toContain('cards');
    expect(html(p, 'home')).not.toContain('data-testid="settings-cards"');
    expect(html(p, 'home')).not.toContain('card-pocket-loop');
    expect(html(p, 'caseStudy')).not.toContain('data-testid="settings-cards"');
  });

  it('gap 6: Replace, Remove, Delete in Page settings; Remove disabled until an image is stored', () => {
    const p = filledExample();
    const empty = slot(html(p, 'caseStudy'), 'hero');
    expect(empty).toContain('>Add</span>');
    expect(empty).toMatch(/data-testid="rmimg-hero" title="Remove the image, keep the frame" disabled>Remove</);
    expect(empty).toContain('data-testid="delimg-hero"');
    const h = html(p, 'caseStudy', ['example-caseStudy/hero']);
    expect(slot(h, 'hero')).toContain('>Replace</span>');
    expect(slot(h, 'hero')).toMatch(/data-testid="rmimg-hero" title="Remove the image, keep the frame">Remove</);
    expect(slot(h, 'hero')).toContain('>Delete</button>');
  });

  it('gap 7: the suggested shot is editable for each image', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const h = html(p, 'caseStudy');
    cs.images.forEach((_, i) => expect(h).toContain(`data-testid="edit-image-${i}-suggestedShot"`));
  });

  it('gap 8: only a block without a heading gets a field (the intro is left out, and headed blocks edit on the page)', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    cs.sections[2].heading = null;
    const h = html(p, 'caseStudy');
    expect(h).toContain('data-testid="edit-section-2-heading"');
    expect(h).toContain('no heading yet');
    expect(h).not.toContain('data-testid="edit-section-1-heading"');
    expect(h).not.toContain('data-testid="edit-section-0-heading"');
    expect(h).toContain('data-testid="settings-headings"');
  });

  it('gap 8b: when every block has a heading, the Headings section is omitted rather than empty', () => {
    const p = filledExample();
    const h = html(p, 'caseStudy');
    expect(h).not.toContain('data-testid="settings-headings"');
    expect(h).not.toContain('edit-section-1-heading');
  });

  it('images: Page settings keeps only the suggested shot and add/replace/remove; the rest is in the image panel', () => {
    const p = filledExample();
    // The hero has a file, so the preview shows it: no caption, alt, notes or outline here.
    const withHero = html(p, 'caseStudy', ['example-caseStudy/hero']);
    const hero = slot(withHero, 'hero');
    expect(hero).toContain('data-testid="edit-image-0-suggestedShot"');
    expect(hero).toContain('data-testid="rmimg-hero"');
    expect(hero).not.toContain('data-testid="edit-image-0-caption"');
    expect(hero).not.toContain('data-testid="edit-image-0-alt"');
    expect(hero).not.toContain('data-testid="edit-image-0-description"');
    expect(hero).not.toContain('data-testid="outline-hero"');
    expect(hero).toContain('in the image panel');
    // The optional cad-render has no file; its placeholder shows in the
    // preview, so it is edited in the image panel like the rest.
    const hidden = slot(withHero, 'cad-render');
    expect(hidden).not.toContain('data-testid="edit-image-3-caption"');
    expect(hidden).toContain('data-testid="edit-image-3-suggestedShot"');
    expect(hidden).toContain('in the image panel');
  });

  it('does not tag fields you edited by hand', () => {
    const p = filledExample();
    const d = p.pages.find((x) => x.pageType === 'caseStudy')!;
    d.editedFields = ['navLabel'];
    const h = html(p, 'caseStudy');
    expect(h).toContain('Menu label');
    expect(h).not.toContain('edited-tag');
    expect(h).not.toContain('Edited by you');
  });

  it('an old save (same stored format) shows the same settings after loading', () => {
    const p = filledExample();
    const loaded = migrateProject(JSON.parse(JSON.stringify(p)) as SiteProject);
    expect(html(loaded, 'caseStudy')).toBe(html(p, 'caseStudy'));
    expect(html(loaded, 'home')).toBe(html(p, 'home'));
  });
});

describe('cardImageIndex', () => {
  it('uses the first image, else none', () => {
    const img = (purpose: string) => ({ purpose }) as never;
    expect(cardImageIndex({ images: [img('gallery'), img('inline')] })).toBe(0);
    expect(cardImageIndex({ images: [img('inline'), img('gallery')] })).toBe(0);
    expect(cardImageIndex({ images: [] })).toBe(-1);
  });
});
