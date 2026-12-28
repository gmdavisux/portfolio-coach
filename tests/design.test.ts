import { describe, expect, it } from 'vitest';
import { applyDesignChoice, recordStyleEdit, resolvedDesign } from '../src/core/design.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { buildSite, renderPage, MANIFEST_PATH } from '../src/core/render.ts';
import { DEFAULT_SITE_STYLE, siteCss } from '../src/core/style.ts';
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
    expect(ed).toContain('pc-index-num');
    expect(ed).toContain('>01</span>');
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

  it('content and hand edits are untouched by switching', () => {
    const p: SiteProject = migrateProject(filledExample());
    const pagesBefore = structuredClone(p.pages);
    applyDesignChoice(p, { id: 'editorial' });
    applyDesignChoice(p, { id: 'classic' });
    expect(p.pages).toEqual(pagesBefore);
  });
});
