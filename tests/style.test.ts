import { describe, expect, it, vi } from 'vitest';
import { buildSite, renderPage, MANIFEST_PATH } from '../src/core/render.ts';
import { SITE_CSS } from '../src/core/site-css.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { loadProject, saveProject } from '../src/app/store.ts';
import {
  DEFAULT_SITE_STYLE, LEGACY_DEFAULT_SITE_STYLE, STYLE_PRESETS, canonicalHex, contrastRatio, meetsAa, siteCss, styleContrastWarnings,
} from '../src/core/style.ts';
import type { OutFile, SiteStyle } from '../src/core/types.ts';
import { filledExample } from './helpers.ts';

const text = (files: OutFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f || typeof f.content !== 'string') throw new Error(`missing ${path}`);
  return f.content;
};

describe('site style', () => {
  const project = filledExample();
  const home = project.pages.find((p) => p.pageType === 'home')!.content!;

  it('defaults use the blue primary everywhere', () => {
    const css = siteCss();
    expect(css).toContain('--bs-primary:#0a58ca');
    expect(css).toContain('--bs-primary-rgb:10, 88, 202');
    expect(css).toContain('--bs-link-color:#0a58ca');
    expect(css).toContain('--bs-link-hover-color:#0846a2');
    // Link color must not override button text: the Contact Email button is an
    // <a class="btn btn-primary"> inside .pc-content, and .pc-content a beat .btn.
    // Hero images keep their proportions; card images are cropped square.
    expect(css).toContain('.pc-hero-figure img{width:100%;height:auto;display:block}');
    expect(css).toContain('.pc-card img{aspect-ratio:1/1;object-fit:cover}');
    expect(css).toContain('.pc-card-ph{aspect-ratio:1/1;');
    expect(css).toContain('.pc-body a:not(.btn),.pc-content a:not(.btn){color:var(--bs-link-color)}');
    expect(css).toContain('.pc-body a:not(.btn):hover,.pc-content a:not(.btn):hover{color:var(--bs-link-hover-color)}');
    expect(css).toContain('--bs-btn-bg:var(--bs-primary)');
    expect(css).toContain('--bs-btn-hover-bg:#094bac');
    expect(css).toContain('--bs-btn-active-bg:#0846a2');
    expect(css).toContain('--bs-focus-ring-color:rgba(10, 88, 202,.25)');
    expect(css).toContain('--bs-primary-text-emphasis:#042351');
    expect(css).toContain('--bs-primary-bg-subtle:#cedef4');
    expect(css).toContain('--bs-primary-border-subtle:#9dbcea');
    expect(css).toContain('--bs-dark:#16181b');
    expect(css).not.toContain('--pc-accent');
    expect(css).not.toContain('--pc-dark');
    expect(css).not.toContain('#0d6efd'); // blue-600, not Bootstrap's primary blue
    expect(css).not.toContain('#e8590c');
    expect(siteCss(null)).toBe(css);
    expect(siteCss(DEFAULT_SITE_STYLE)).toBe(css);
    expect(siteCss(STYLE_PRESETS.find((p) => p.id === 'classic')!.style)).toBe(css);

    const built = buildSite(project);
    expect(text(built.files, 'assets/site.css')).toBe(css);
    expect(JSON.parse(text(built.files, MANIFEST_PATH)).project.style).toEqual(DEFAULT_SITE_STYLE);

    const withDefault = buildSite({ ...project, style: { ...DEFAULT_SITE_STYLE } });
    for (const f of built.files) {
      if (f.path === MANIFEST_PATH) continue;
      expect(withDefault.files.find((x) => x.path === f.path)?.content).toEqual(f.content);
    }
    expect(renderPage(project, home)).toBe(renderPage({ ...project, style: { ...DEFAULT_SITE_STYLE } }, home));
    expect(renderPage(project, home, {}, { inlineCss: true })).toBe(
      renderPage({ ...project, style: { ...DEFAULT_SITE_STYLE } }, home, {}, { inlineCss: true }),
    );
    expect(renderPage(project, home, {}, { inlineCss: true })).not.toContain('fonts.googleapis.com');
  });

  it('layout uses two deliberate measures: wide 1140, text 960', () => {
    const css = siteCss();
    // Wide measure: header, hero, work, and footer containers stop at 1140px
    // instead of growing wider at 1400px and up. Content and pager containers
    // are excluded so their text measure is not overridden.
    expect(css).toContain('@media (min-width:1400px){.container:not(.pc-content):not(.pc-pager){max-width:1140px}}');
    // Text measure: content and pager share 960px so their edges align.
    expect(css).toContain('.pc-content{max-width:960px;margin:0 auto}');
    expect(css).toContain('.pc-pager{max-width:960px;margin:3rem auto}');
    expect(css).not.toContain('860px');
    expect(css).not.toContain('1320px');
  });

  it('canonicalHex accepts typed hex with or without the leading #', () => {
    expect(canonicalHex('#e8590c')).toBe('#e8590c');
    expect(canonicalHex('e8590c')).toBe('#e8590c');
    expect(canonicalHex('#E8590C')).toBe('#e8590c');
    expect(canonicalHex('  #0B6E4F  ')).toBe('#0b6e4f');
    expect(canonicalHex('#abc')).toBe('#aabbcc');
    expect(canonicalHex('ABC')).toBe('#aabbcc');
    expect(canonicalHex(' abc ')).toBe('#aabbcc');
    expect(canonicalHex('not-a-color')).toBeNull();
    expect(canonicalHex('#12345')).toBeNull();
    expect(canonicalHex('#1234567')).toBeNull();
    expect(canonicalHex('')).toBeNull();
    expect(canonicalHex('#')).toBeNull();
    expect(canonicalHex(null)).toBeNull();
    expect(canonicalHex(0xe8590c)).toBeNull();
  });

  it('changing each field changes the generated CSS', () => {
    const css = (patch: Partial<SiteStyle>) => siteCss({ ...DEFAULT_SITE_STYLE, ...patch });
    const primary = css({ primary: '#123456' });
    const background = css({ background: '#f4f1ea' });
    const textColor = css({ text: '#102030' });
    const header = css({ header: '#203040' });
    const heading = css({ headingFont: 'georgia' });
    const body = css({ bodyFont: 'georgia' });
    const google = css({ bodyFont: 'source-sans' });
    const square = css({ radius: 'square' });
    const round = css({ radius: 'round' });

    for (const out of [primary, background, textColor, header, heading, body, google, square, round]) {
      expect(out).not.toBe(SITE_CSS);
    }
    expect(primary).toContain('--bs-primary:#123456');
    expect(primary).toContain('--bs-primary-rgb:18, 52, 86');
    expect(primary).toContain('--bs-link-color:#123456');
    expect(primary).toContain('--bs-btn-bg:var(--bs-primary)');
    expect(primary).not.toContain('#0d6efd');
    expect(background).toContain('background:#f4f1ea');
    expect(textColor).toContain('color:#102030');
    expect(header).toContain('--bs-dark:#203040');
    expect(heading).toContain('Georgia,"Times New Roman",serif');
    expect(body).toContain('font-family:Georgia,"Times New Roman",serif');
    expect(body).not.toContain('fonts.googleapis.com');
    expect(google).toContain('fonts.googleapis.com');
    expect(google).toContain('Source+Sans+3');
    expect(google).toContain('"Source Sans 3"');
    expect(square).toContain('--bs-border-radius:0');
    expect(round).toContain('--bs-border-radius:1rem');
    expect(square).toContain('--pc-image-outline:#8a8a8a');
    expect(square).toContain('.pc-img-outline{border:1px solid var(--pc-image-outline)}');
    expect(round).toContain('.pc-img-outline{border:1px solid var(--pc-image-outline)}');

    const both = css({ headingFont: 'source-serif', bodyFont: 'dm-sans' });
    expect(both.split('@import').length - 1).toBe(1);
    expect(both).toContain('family=DM+Sans');
    expect(both).toContain('family=Source+Serif+4');
    expect(siteCss({ headingFont: 'system', bodyFont: 'system' })).not.toContain('fonts.googleapis.com');
  });

  it('uses one stylesheet for the preview and the built site', () => {
    const styled: typeof project = { ...project, style: { ...DEFAULT_SITE_STYLE, primary: '#123456' } };
    const css = siteCss(styled.style);
    expect(text(buildSite(styled).files, 'assets/site.css')).toBe(css);
    expect(renderPage(styled, home, {}, { inlineCss: true, editable: true })).toContain(`<style>${css}`);
    const manifest = JSON.parse(text(buildSite(styled).files, MANIFEST_PATH));
    expect(manifest.project.style.primary).toBe('#123456');
  });

  it('flags a low-contrast pair and passes a good one', () => {
    expect(meetsAa('#112233', '#ffffff')).toBe(true);
    expect(meetsAa('#888888', '#999999')).toBe(false);
    expect(contrastRatio('#888888', '#999999')).toBeLessThan(4.5);

    const low = styleContrastWarnings({ ...DEFAULT_SITE_STYLE, text: '#888888', background: '#999999' });
    expect(low.some((w) => /page background/.test(w) && w.includes('4.5'))).toBe(true);

    const lowBand = styleContrastWarnings({ ...DEFAULT_SITE_STYLE, header: '#2a2a2a' });
    expect(lowBand.some((w) => /header band/.test(w) && w.includes('4.5'))).toBe(true);

    expect(styleContrastWarnings(DEFAULT_SITE_STYLE)).toEqual([]);
    expect(styleContrastWarnings({
      ...DEFAULT_SITE_STYLE, text: '#112233', background: '#ffffff', header: '#ffffff',
    })).toEqual([]);
    for (const preset of STYLE_PRESETS) expect(styleContrastWarnings(preset.style), preset.id).toEqual([]);
  });

  it('persists style and reloads it', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
      clear: () => mem.clear(),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() { return mem.size; },
    });
    try {
      const saved = filledExample();
      saved.style = { ...DEFAULT_SITE_STYLE, primary: '#0b6e4f', radius: 'round' };
      saveProject(saved);
      const loaded = migrateProject(loadProject()!);
      expect(loaded.style?.primary).toBe('#0b6e4f');
      expect(loaded.style?.radius).toBe('round');
      expect(siteCss(loaded.style)).toContain('#0b6e4f');
      expect(siteCss(loaded.style)).toContain('--bs-border-radius:1rem');

      const partial = filledExample();
      partial.style = { primary: '#abcdef' } as SiteStyle;
      const migrated = migrateProject(partial);
      expect(migrated.style?.primary).toBe('#abcdef');
      expect(migrated.style?.header).toBe(DEFAULT_SITE_STYLE.header);
      expect(migrated.style?.bodyFont).toBe('system');

      partial.style = { ...DEFAULT_SITE_STYLE };
      expect(migrateProject(partial).style).toEqual(DEFAULT_SITE_STYLE);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads an older save that stored the color as accent', () => {
    const old = filledExample();
    old.style = { accent: '#0b6e4f' } as unknown as SiteStyle;
    const migrated = migrateProject(old);
    expect(migrated.style?.primary).toBe('#0b6e4f');
    expect(migrated.style).not.toHaveProperty('accent');
    expect(siteCss(migrated.style)).toContain('--bs-primary:#0b6e4f');
    expect(siteCss(migrated.style)).not.toContain('--pc-accent');
  });
});

describe('the blue default reaches new projects only', () => {
  it('pins the old orange look on a saved project with no stored style', () => {
    const old = filledExample();
    delete old.style;
    const migrated = migrateProject(old);
    expect(migrated.style).toEqual(LEGACY_DEFAULT_SITE_STYLE);
    expect(siteCss(migrated.style)).toContain('--bs-primary:#e8590c');
    // Safe to run again: the pinned look stays.
    expect(migrateProject(migrated).style).toEqual(LEGACY_DEFAULT_SITE_STYLE);
  });

  it('keeps a stored style exactly, default included', () => {
    const stored = filledExample();
    stored.style = { ...DEFAULT_SITE_STYLE };
    expect(migrateProject(stored).style).toEqual(DEFAULT_SITE_STYLE);
    stored.style = { ...LEGACY_DEFAULT_SITE_STYLE };
    expect(migrateProject(stored).style).toEqual(LEGACY_DEFAULT_SITE_STYLE);
  });
});
