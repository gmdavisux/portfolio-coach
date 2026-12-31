import { describe, expect, it } from 'vitest';
import { applyDesignChoice, recordStyleEdit, resolvedDesign } from '../src/core/design.ts';
import { setElementOverride } from '../src/core/inspector.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { buildSite, renderPage, MANIFEST_PATH } from '../src/core/render.ts';
import { DEFAULT_SITE_STYLE, meetsAa, siteCss } from '../src/core/style.ts';
import type { OutFile, SiteProject } from '../src/core/types.ts';
import { filledExample } from './helpers.ts';

const text = (files: OutFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f || typeof f.content !== 'string') throw new Error(`missing ${path}`);
  return f.content;
};

describe('design data and switching', () => {
  it('migration folds an old project style into Classic tokens, no visual change', () => {
    const old = filledExample();
    old.style = { ...DEFAULT_SITE_STYLE, primary: '#0b6e4f', radius: 'round', headingFont: 'lora' };
    delete old.activeDesignId;
    delete old.designs;
    const migrated = migrateProject(old);
    // Same project with design state stripped renders identically: the
    // design layer adds no visual change to Classic.
    const stripped = structuredClone(migrated);
    delete stripped.activeDesignId;
    delete stripped.designs;
    const before = buildSite(stripped);
    expect(migrated.activeDesignId).toBe('classic');
    expect(migrated.designs?.classic?.presetVersion).toBe(1);
    expect(migrated.designs?.classic?.tokens.radius).toBe('round');
    expect(migrated.designs?.classic?.tokens.primary).toBe('#0b6e4f');
    expect(migrated.designs?.classic?.tokens.headingFont).toBe('lora');
    expect('identity' in migrated).toBe(false);
    expect(migrated.style).toEqual(old.style);
    const after = buildSite(migrated);
    for (const f of before.files) {
      if (f.path === MANIFEST_PATH) continue;
      expect(after.files.find((x) => x.path === f.path)?.content, f.path).toEqual(f.content);
    }
    // Idempotent.
    expect(migrateProject(migrated)).toEqual(migrated);
  });

  it('a project with no style at all still loads as Classic', () => {
    const old = filledExample();
    delete old.style;
    const migrated = migrateProject(old);
    expect(migrated.activeDesignId).toBe('classic');
    expect(resolvedDesign(migrated).style.primary).toBe('#e8590c');
  });

  it('switching stashes fiddles and switching back restores them', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, radius: 'round' });
    applyDesignChoice(p, { id: 'editorial' });
    expect(resolvedDesign(p).style.radius).toBe('square');
    recordStyleEdit(p, { ...resolvedDesign(p).style, radius: 'soft', primary: '#123456' });
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.radius).toBe('round');
    expect(resolvedDesign(p).style.primary).toBe(DEFAULT_SITE_STYLE.primary);
    applyDesignChoice(p, { id: 'editorial' });
    expect(resolvedDesign(p).style.radius).toBe('soft');
    expect(resolvedDesign(p).style.primary).toBe('#123456');
    expect(p.designs?.editorial?.elements).toEqual({});
  });

  it('Editorial preview shows its own fonts and colors, whatever Classic customized', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#7c2d12', headingFont: 'fraunces', background: '#fff7ed' });
    const ed = resolvedDesign(p, { id: 'editorial' });
    expect(ed.style.headingFont).toBe('georgia');
    expect(ed.style.bodyFont).toBe('georgia');
    expect(ed.style.primary).toBe('#9a3412');
    expect(ed.style.background).toBe('#faf6ef');
    // Editing in Editorial lands in Editorial's stash only.
    applyDesignChoice(p, { id: 'editorial' });
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#14532d' });
    expect(p.designs?.editorial?.tokens.primary).toBe('#14532d');
    expect(p.designs?.classic?.tokens.primary).toBe('#7c2d12');
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.primary).toBe('#7c2d12');
    expect(resolvedDesign(p).style.headingFont).toBe('fraunces');
  });

  it('a project from the intermediate identity build folds identity into its design', () => {
    const p = migrateProject(filledExample()) as unknown as Record<string, unknown>;
    p.identity = {
      headingFont: 'fraunces', bodyFont: 'dm-sans',
      colors: { primary: '#7c2d12', background: '#fff7ed', text: '#431407', header: '#431407' },
    };
    p.activeDesignId = 'editorial';
    p.designs = {
      classic: { presetId: 'classic', presetVersion: 1, identityApplied: false, tokens: { primary: '#0b6e4f' }, slots: {}, elements: {} },
      editorial: { presetId: 'editorial', presetVersion: 1, identityApplied: true, tokens: { radius: 'soft' }, slots: {}, elements: {} },
    };
    const migrated = migrateProject(p as never);
    expect('identity' in migrated).toBe(false);
    expect(migrated.activeDesignId).toBe('editorial');
    // Identity was applied over Editorial: its fonts/colors are now tokens,
    // Editorial's own radius tweak survives, Classic is untouched.
    expect(migrated.designs?.editorial?.tokens.primary).toBe('#7c2d12');
    expect(migrated.designs?.editorial?.tokens.headingFont).toBe('fraunces');
    expect(migrated.designs?.editorial?.tokens.radius).toBe('soft');
    expect(migrated.designs?.classic?.tokens.primary).toBe('#0b6e4f');
    expect(resolvedDesign(migrated).style.primary).toBe('#7c2d12');
    expect(migrateProject(migrated)).toEqual(migrated);
  });

  it('Editorial renders statement intro and numbered index, Classic unchanged', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    const classic = renderPage(p, home, {}, { inlineCss: true });
    expect(classic).toContain('pc-hero');
    expect(classic).toContain('pc-cards');
    expect(classic).not.toContain('pc-index-row');
    expect(classic).not.toContain('pc-design-editorial{');

    applyDesignChoice(p, { id: 'editorial' });
    const ed = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(ed).toContain('body class="pc-design-editorial"');
    expect(ed).toContain('pc-ed-head');
    expect(ed).not.toContain('pc-container-fluid pc-hero');
    expect(ed).toContain('pc-index-list');
    expect(ed).not.toContain('pc-index-num');
    expect(ed).not.toContain('>01</span>');
    expect(ed).not.toContain('<div class="pc-cards">');
    // Editing hooks survive: card fields, insert zones, block controls.
    expect(ed).toContain('data-pc-card=');
    expect(ed).toContain('data-pc-field="card-title"');
    expect(ed).toContain('data-pc-insert=');
    const css = siteCss(resolvedDesign(p).style, 'editorial');
    expect(css).toContain('.pc-design-editorial .pc-index-row');
    expect(css).toContain('--pc-paper:#faf6ef');
    expect(css).not.toContain('fonts.googleapis.com');
  });

  it('export manifest pins preset id and version', () => {
    const p = migrateProject(filledExample());
    applyDesignChoice(p, { id: 'editorial' });
    const manifest = JSON.parse(text(buildSite(p).files, MANIFEST_PATH));
    expect(manifest.design).toEqual({ presetId: 'editorial', presetVersion: 1 });
    expect(manifest.project.activeDesignId).toBe('editorial');
  });


  it('Gallery renders exhibition intro and offset listing, Classic and Editorial unchanged', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    const classicBefore = renderPage(p, home, {}, { inlineCss: true });
    applyDesignChoice(p, { id: 'editorial' });
    const editorialBefore = renderPage(p, home, {}, { inlineCss: true });
    applyDesignChoice(p, { id: 'gallery' });
    const gal = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(gal).toContain('body class="pc-design-gallery"');
    expect(gal).toContain('pc-gal-head');
    expect(gal).not.toContain('pc-container-fluid pc-hero');
    expect(gal).toContain('pc-gal-list');
    expect(gal).toContain('pc-gal-item');
    expect(gal).not.toContain('<div class="pc-cards">');
    expect(gal).not.toContain('pc-index-row');
    // Editing hooks survive: card fields, insert zones, block controls.
    expect(gal).toContain('data-pc-card=');
    expect(gal).toContain('data-pc-field="card-title"');
    expect(gal).toContain('data-pc-field="card-text"');
    expect(gal).toContain('data-pc-insert=');
    expect(gal).toContain('data-pc-open');
    const css = siteCss(resolvedDesign(p).style, 'gallery');
    expect(css).toContain('.pc-design-gallery .pc-gal-item:nth-child(3n+2)');
    expect(css).toContain('--pc-paper:#f7f6f2');
    expect(css).not.toContain('fonts.googleapis.com');
    // Switching away renders Classic and Editorial exactly as before Gallery existed in the stash.
    applyDesignChoice(p, { id: 'classic' });
    expect(renderPage(p, home, {}, { inlineCss: true })).toBe(classicBefore);
    applyDesignChoice(p, { id: 'editorial' });
    expect(renderPage(p, home, {}, { inlineCss: true })).toBe(editorialBefore);
  });

  it('Gallery images are field-backed by default; an explicit plain override wins', () => {
    const p = migrateProject(filledExample());
    const about = p.pages.find((d) => d.pageType === 'about')!.content!;
    applyDesignChoice(p, { id: 'gallery' });
    const field = renderPage(p, about, {}, { editable: true });
    expect(field).toContain('background:color-mix(in srgb,var(--pc-primary) 14%,var(--pc-paper))');
    // Choosing the design default again is not a fiddle.
    setElementOverride(p, 'image:headshot', { treatment: 'field' });
    expect(p.designs?.gallery?.elements['image:headshot']).toBeUndefined();
    setElementOverride(p, 'image:headshot', { treatment: 'plain' });
    expect(p.designs?.gallery?.elements['image:headshot']?.treatment).toBe('plain');
    const plain = renderPage(p, about, {}, { editable: true });
    expect(plain).toContain('padding:0;background:transparent;border:none');
    // The plain fiddle belongs to Gallery; Classic never sees it.
    applyDesignChoice(p, { id: 'classic' });
    expect(renderPage(p, about, {}, { editable: true })).not.toContain('padding:0;background:transparent');
    applyDesignChoice(p, { id: 'gallery' });
    expect(p.designs?.gallery?.elements['image:headshot']?.treatment).toBe('plain');
  });

  it('Gallery case studies break full-width images edge to edge', () => {
    const p = migrateProject(filledExample());
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    applyDesignChoice(p, { id: 'gallery' });
    const html = renderPage(p, cs, {}, { inlineCss: true, editable: true });
    expect(html).toContain('pc-gal-break');
    expect(html).toContain('.pc-design-gallery .pc-gal-break{width:100vw');
    // Editing hooks survive on the break block.
    expect(html).toContain('data-pc-block="image"');
    expect(html).toContain('data-pc-figure=');
  });

  it('Gallery stash round-trips and the manifest pins gallery v1', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#0b6e4f' });
    applyDesignChoice(p, { id: 'gallery' });
    expect(resolvedDesign(p).style.primary).toBe('#b3401e');
    expect(resolvedDesign(p).preset.imageTreatment).toBe('field');
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#123456', radius: 'round' });
    const manifest = JSON.parse(text(buildSite(p).files, MANIFEST_PATH));
    expect(manifest.design).toEqual({ presetId: 'gallery', presetVersion: 1 });
    expect(manifest.project.activeDesignId).toBe('gallery');
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.primary).toBe('#0b6e4f');
    applyDesignChoice(p, { id: 'gallery' });
    expect(resolvedDesign(p).style.primary).toBe('#123456');
    expect(resolvedDesign(p).style.radius).toBe('round');
  });

  it('Index renders spec-sheet intro and catalog table, other presets unchanged', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    const before: Record<string, string> = {};
    for (const id of ['classic', 'editorial', 'gallery'] as const) {
      applyDesignChoice(p, { id });
      before[id] = renderPage(p, home, {}, { inlineCss: true });
    }
    applyDesignChoice(p, { id: 'index' });
    const cat = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(cat).toContain('body class="pc-design-index"');
    expect(cat).toContain('pc-cat-head');
    expect(cat).toContain('pc-cat-spec');
    expect(cat).toContain('Rochester, New York');
    expect(cat).not.toContain('pc-container-fluid pc-hero');
    expect(cat).toContain('pc-cat-table');
    expect(cat).toContain('pc-cat-row');
    expect(cat).not.toContain('pc-cat-num');
    expect(cat).not.toContain('>01</span>');
    expect(cat).not.toContain('<span>No.</span>');
    expect(cat).toContain('pc-cat-footer-name');
    expect(cat).not.toContain('<div class="pc-cards">');
    expect(cat).not.toContain('pc-gal-item');
    // Editing hooks survive: card fields, insert zones, block controls.
    expect(cat).toContain('data-pc-card=');
    expect(cat).toContain('data-pc-field="card-title"');
    expect(cat).toContain('data-pc-field="card-text"');
    expect(cat).toContain('data-pc-insert=');
    expect(cat).toContain('data-pc-open');
    const css = siteCss(resolvedDesign(p).style, 'index');
    expect(css).toContain('.pc-design-index .pc-cat-row');
    expect(css).toContain('ui-monospace');
    expect(css).toContain('--pc-paper:#f5f5f3');
    expect(css).not.toContain('fonts.googleapis.com');
    for (const id of ['classic', 'editorial', 'gallery'] as const) {
      applyDesignChoice(p, { id });
      expect(renderPage(p, home, {}, { inlineCss: true }), id).toBe(before[id]);
    }
  });

  it('Index year is derived or blank, and the column drops when all blank', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    applyDesignChoice(p, { id: 'index' });
    // Example states 2024 in its Year and duration answer and subtitle.
    const withYear = renderPage(p, home, {}, {});
    expect(withYear).toContain('<span class="pc-cat-year">2024</span>');
    expect(withYear).not.toContain('pc-cat-no-year');
    // Subtitle alone still derives honestly.
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    cs.answers.yearDuration = 'about 14 weeks';
    expect(renderPage(p, home, {}, {})).toContain('<span class="pc-cat-year">2024</span>');
    // Nothing stated anywhere: no year cell, no empty column.
    cs.content!.subtitle = 'Helion Tools · Product design';
    const blank = renderPage(p, home, {}, {});
    expect(blank).toContain('pc-cat-no-year');
    expect(blank).not.toContain('pc-cat-year');
    expect(blank).not.toContain('>Year</span>');
  });

  it('Index case studies get a sticky spec rail from their own answers', () => {
    const p = migrateProject(filledExample());
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    applyDesignChoice(p, { id: 'index' });
    const html = renderPage(p, cs, {}, { inlineCss: true, editable: true });
    expect(html).toContain('pc-cat-rail');
    expect(html).toContain('Helion Tools, a maker of hand tools');
    expect(html).toContain('2024, about 14 weeks');
    expect(html).toContain('data-pc-block=');
    expect(html).toContain('data-pc-insert=');
    // No answers, no rail: nothing invented to fill it.
    const draft = p.pages.find((d) => d.pageType === 'caseStudy')!;
    draft.answers = {};
    cs.subtitle = 'Helion Tools · Product design';
    expect(renderPage(p, cs, {}, {})).not.toContain('pc-cat-rail');
  });

  it('Index stash round-trips and the manifest pins index v1', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#0b6e4f' });
    applyDesignChoice(p, { id: 'index' });
    expect(resolvedDesign(p).style.primary).toBe('#1d4ed8');
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#123456', radius: 'round' });
    setElementOverride(p, 'card:pocket-loop', { fontSize: 20 });
    const manifest = JSON.parse(text(buildSite(p).files, MANIFEST_PATH));
    expect(manifest.design).toEqual({ presetId: 'index', presetVersion: 1 });
    expect(manifest.project.activeDesignId).toBe('index');
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.primary).toBe('#0b6e4f');
    expect(p.designs?.classic?.elements['card:pocket-loop']).toBeUndefined();
    applyDesignChoice(p, { id: 'index' });
    expect(resolvedDesign(p).style.primary).toBe('#123456');
    expect(resolvedDesign(p).style.radius).toBe('round');
    expect(p.designs?.index?.elements['card:pocket-loop']?.fontSize).toBe(20);
  });

  it('iDesign renders centered statement and alternating tiles, other presets unchanged', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    const before: Record<string, string> = {};
    for (const id of ['classic', 'editorial', 'gallery', 'index'] as const) {
      applyDesignChoice(p, { id });
      before[id] = renderPage(p, home, {}, { inlineCss: true });
    }
    applyDesignChoice(p, { id: 'idesign' });
    const id = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(id).toContain('body class="pc-design-idesign"');
    expect(id).toContain('pc-id-head');
    expect(id).not.toContain('pc-container-fluid pc-hero');
    expect(id).toContain('pc-id-tiles');
    expect(id).toContain('pc-id-tile');
    expect(id).toContain('pc-id-pill">Learn more</span>');
    expect(id).not.toContain('pc-id-pill">View');
    expect(id).not.toContain('<div class="pc-cards">');
    expect(id).not.toContain('pc-gal-item');
    expect(id).not.toContain('pc-cat-row');
    expect(id).not.toContain('pc-index-row');
    // No listing numbers, in markup or in a number element.
    expect(id).not.toContain('pc-id-num');
    expect(id).not.toContain('>01</span>');
    // Editing hooks survive: card fields, insert zones, block controls.
    expect(id).toContain('data-pc-card=');
    expect(id).toContain('data-pc-field="card-title"');
    expect(id).toContain('data-pc-field="card-text"');
    // No "Work" heading above the tiles; the nav still carries it.
    expect(id).not.toContain('data-pc-field="work-heading"');
    expect(id).not.toContain('<h2>Work</h2>');
    expect(id).toContain('data-pc-insert=');
    expect(id).toContain('data-pc-open');
    const css = siteCss(resolvedDesign(p).style, 'idesign');
    expect(css).toContain('.pc-design-idesign .pc-id-tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px}');
    expect(css).toContain('.pc-design-idesign .pc-id-tile:nth-child(3n+2)');
    expect(css).toContain('.pc-design-idesign .pc-id-tile:nth-child(3n){background:var(--pc-tile-dark-bg)');
    // Home-page text centers (the tile listing marks the home page);
    // other pages have no tile listing, so their body stays left-aligned.
    expect(css).toContain('.pc-design-idesign main:has(>.pc-id-work) .pc-content{text-align:center}');
    expect(css).not.toContain('.pc-design-idesign main:has(>.pc-id-work) .pc-text{max-width:42rem}');
    expect(css).toContain('backdrop-filter:saturate(180%) blur(20px)');
    expect(css).toContain('padding-top:44px');
    expect(css).toContain('border-radius:980px');
    expect(css).toContain('--pc-primary:#0071e3');
    expect(css).toContain('--pc-paper:#ffffff');
    expect(css).toContain('--pc-ink:#1d1d1f');
    expect(css).not.toContain('fonts.googleapis.com');
    // The built site carries no editing hooks.
    const built = renderPage(p, home, {}, {});
    expect(built).toContain('pc-id-tile');
    expect(built).not.toContain('data-pc-card');
    // An inspector alignment override is inline, so it wins over the
    // centered home default.
    const homeSection = home.sections.find((s, i) => i > 0 && s.id && s.body.trim());
    expect(homeSection?.id).toBeTruthy();
    setElementOverride(p, `text:${homeSection!.id}`, { align: 'left' });
    expect(renderPage(p, home, {}, {})).toContain('text-align:left');
    for (const other of ['classic', 'editorial', 'gallery', 'index'] as const) {
      applyDesignChoice(p, { id: other });
      expect(renderPage(p, home, {}, { inlineCss: true }), other).toBe(before[other]);
    }
  });

  it('iDesign case study and contact keep centered head and pill actions', () => {
    const p = migrateProject(filledExample());
    applyDesignChoice(p, { id: 'idesign' });
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const html = renderPage(p, cs, {}, { inlineCss: true, editable: true });
    expect(html).toContain('pc-id-head');
    // No tile listing off the home page, so the centered-home rule
    // cannot reach case-study body text; it stays left-aligned.
    expect(html).not.toContain('class="pc-id-work"');
    expect(html).toContain('data-pc-block=');
    expect(html).toContain('data-pc-insert=');
    expect(html).toContain('data-pc-figure=');
    const contact = p.pages.find((d) => d.pageType === 'contact')!.content!;
    const contactHtml = renderPage(p, contact, {}, {});
    expect(contactHtml).toContain('pc-btn pc-btn-primary pc-btn-lg');
    expect(contactHtml).toContain('mailto:hello@example.com');
  });

  it('iDesign palette holds AA on every field it paints text on', () => {
    // Ink and secondary on white and the light-gray field.
    expect(meetsAa('#1d1d1f', '#ffffff')).toBe(true);
    expect(meetsAa('#1d1d1f', '#f5f5f7')).toBe(true);
    expect(meetsAa('#6e6e73', '#ffffff')).toBe(true);
    expect(meetsAa('#6e6e73', '#f5f5f7')).toBe(true);
    // Text links use the shaded accent; the accent itself carries white pill text.
    expect(meetsAa('#0066cc', '#ffffff')).toBe(true);
    expect(meetsAa('#0066cc', '#f5f5f7')).toBe(true);
    expect(meetsAa('#ffffff', '#0071e3')).toBe(true);
    // Black tile: title, secondary, and the light link blue.
    expect(meetsAa('#f5f5f7', '#000000')).toBe(true);
    expect(meetsAa('#a1a1a6', '#000000')).toBe(true);
    expect(meetsAa('#2997ff', '#000000')).toBe(true);
    // Frosted nav text on its near-black field.
    expect(meetsAa('#f5f5f7', '#161617')).toBe(true);
  });

  it('iDesign stash round-trips and the manifest pins idesign v1', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#0b6e4f' });
    applyDesignChoice(p, { id: 'idesign' });
    expect(resolvedDesign(p).style.primary).toBe('#0071e3');
    expect(resolvedDesign(p).style.text).toBe('#1d1d1f');
    expect(resolvedDesign(p).style.radius).toBe('round');
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#123456', radius: 'square' });
    setElementOverride(p, 'card:pocket-loop', { fontSize: 20 });
    const manifest = JSON.parse(text(buildSite(p).files, MANIFEST_PATH));
    expect(manifest.design).toEqual({ presetId: 'idesign', presetVersion: 1 });
    expect(manifest.project.activeDesignId).toBe('idesign');
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.primary).toBe('#0b6e4f');
    expect(p.designs?.classic?.elements['card:pocket-loop']).toBeUndefined();
    applyDesignChoice(p, { id: 'idesign' });
    expect(resolvedDesign(p).style.primary).toBe('#123456');
    expect(resolvedDesign(p).style.radius).toBe('square');
    expect(p.designs?.idesign?.elements['card:pocket-loop']?.fontSize).toBe(20);
    // The card fiddle renders on the tile title at tile scale.
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    expect(renderPage(p, home, {}, {})).toContain('pc-id-title" style="font-size:50px"');
  });

  it('Darkroom renders quiet intro and full-bleed photo grid, other presets unchanged', () => {
    const p = migrateProject(filledExample());
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    applyDesignChoice(p, { id: 'darkroom' });
    const html = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(html).toContain('body class="pc-design-darkroom"');
    expect(html).toContain('pc-dr-head');
    expect(html).not.toContain('pc-container-fluid pc-hero');
    expect(html).toContain('pc-dr-grid');
    expect(html).toContain('pc-dr-tile');
    expect(html).toContain('pc-card-title pc-dr-title');
    expect(html).toContain('pc-card-text');
    expect(html).not.toContain('<div class="pc-cards">');
    expect(html).not.toContain('pc-id-tile');
    // Editing hooks survive: card fields, insert zones, block controls.
    expect(html).toContain('data-pc-card=');
    expect(html).toContain('data-pc-field="card-title"');
    expect(html).toContain('data-pc-field="card-text"');
    expect(html).toContain('data-pc-insert=');
    const css = siteCss(resolvedDesign(p).style, 'darkroom');
    expect(css).toContain('.pc-design-darkroom .pc-dr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px');
    expect(css).toContain('.pc-design-darkroom .pc-headline{color:var(--pc-brand)');
    expect(css).toContain('--pc-photo-overlay:');
    expect(css).toContain('.pc-dr-tile:hover .pc-dr-main');
    expect(css).toContain('.pc-dr-tile:focus-visible .pc-dr-main');
    expect(css).toContain('@media (hover:none)');
    expect(css).toContain('@media (prefers-reduced-motion:reduce)');
    expect(css).not.toContain('fonts.googleapis.com');
    // Image tiles sit on the page background, never the brand color, so
    // a transparent image reads as page; the brand tint is hover-only.
    expect(css).toContain('.pc-design-darkroom .pc-dr-tile{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;color:#fff;text-decoration:none;background:var(--pc-paper)}');
    expect(css).not.toContain('.pc-dr-tile{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;color:#fff;text-decoration:none;background:var(--pc-photo-overlay)}');
    // No image in the store: solid brand field tile, white text showing
    // at rest, no overlay shade needed over it.
    expect(html).toContain('pc-dr-empty');
    expect(css).toContain('.pc-design-darkroom .pc-dr-tile.pc-dr-empty{background:var(--pc-photo-overlay)}');
    expect(css).toContain('.pc-design-darkroom .pc-dr-empty .pc-dr-main{opacity:1;transform:none}');
    expect(css).toContain('.pc-design-darkroom .pc-dr-empty .pc-dr-shade{opacity:0;background:transparent}');
    // Built site carries no editing hooks.
    const built = renderPage(p, home, {}, {});
    expect(built).toContain('pc-dr-tile');
    expect(built).not.toContain('data-pc-card');
    // Other presets carry none of the Darkroom CSS.
    for (const id of ['classic', 'editorial', 'gallery', 'index', 'idesign'] as const) {
      applyDesignChoice(p, { id });
      expect(siteCss(resolvedDesign(p).style, id), id).not.toContain('pc-design-darkroom');
      expect(siteCss(resolvedDesign(p).style, id), id).not.toContain('--pc-photo-overlay');
    }
  });

  it('Darkroom stash round-trips and the manifest pins darkroom v1', () => {
    const p = migrateProject(filledExample());
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#0b6e4f' });
    applyDesignChoice(p, { id: 'darkroom' });
    expect(resolvedDesign(p).style.primary).toBe('#9b2226');
    expect(resolvedDesign(p).style.header).toBe('#8f1d22');
    expect(resolvedDesign(p).style.radius).toBe('square');
    recordStyleEdit(p, { ...resolvedDesign(p).style, header: '#123456' });
    setElementOverride(p, 'card:pocket-loop', { fontSize: 20 });
    const manifest = JSON.parse(text(buildSite(p).files, MANIFEST_PATH));
    expect(manifest.design).toEqual({ presetId: 'darkroom', presetVersion: 1 });
    applyDesignChoice(p, { id: 'classic' });
    expect(resolvedDesign(p).style.primary).toBe('#0b6e4f');
    expect(p.designs?.classic?.elements['card:pocket-loop']).toBeUndefined();
    applyDesignChoice(p, { id: 'darkroom' });
    expect(resolvedDesign(p).style.header).toBe('#123456');
    expect(p.designs?.darkroom?.elements['card:pocket-loop']?.fontSize).toBe(20);
  });

  it('content and hand edits are untouched by switching', () => {
    const p: SiteProject = migrateProject(filledExample());
    const pagesBefore = structuredClone(p.pages);
    applyDesignChoice(p, { id: 'editorial' });
    applyDesignChoice(p, { id: 'classic' });
    expect(p.pages).toEqual(pagesBefore);
  });
});
