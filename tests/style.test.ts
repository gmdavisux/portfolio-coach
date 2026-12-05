import { describe, expect, it, vi } from 'vitest';
import { buildSite, renderPage, MANIFEST_PATH } from '../src/core/render.ts';
import { SITE_CSS } from '../src/core/site-css.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { loadProject, saveProject } from '../src/app/store.ts';
import {
  DEFAULT_SITE_STYLE, STYLE_PRESETS, contrastRatio, meetsAa, siteCss, styleContrastWarnings,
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

  it('defaults produce today’s CSS and HTML', () => {
    expect(siteCss()).toBe(SITE_CSS);
    expect(siteCss(null)).toBe(SITE_CSS);
    expect(siteCss(DEFAULT_SITE_STYLE)).toBe(SITE_CSS);
    expect(siteCss(STYLE_PRESETS.find((p) => p.id === 'classic')!.style)).toBe(SITE_CSS);

    const built = buildSite(project);
    expect(text(built.files, 'assets/site.css')).toBe(SITE_CSS);
    expect(JSON.parse(text(built.files, MANIFEST_PATH)).project.style).toBeUndefined();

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

  it('changing each field changes the generated CSS', () => {
    const css = (patch: Partial<SiteStyle>) => siteCss({ ...DEFAULT_SITE_STYLE, ...patch });
    const accent = css({ accent: '#123456' });
    const background = css({ background: '#f4f1ea' });
    const textColor = css({ text: '#102030' });
    const header = css({ header: '#203040' });
    const heading = css({ headingFont: 'georgia' });
    const body = css({ bodyFont: 'georgia' });
    const google = css({ bodyFont: 'source-sans' });
    const square = css({ radius: 'square' });
    const round = css({ radius: 'round' });

    for (const out of [accent, background, textColor, header, heading, body, google, square, round]) {
      expect(out).not.toBe(SITE_CSS);
    }
    expect(accent).toContain('--pc-accent:#123456');
    expect(background).toContain('background:#f4f1ea');
    expect(textColor).toContain('color:#102030');
    expect(header).toContain('--pc-dark:#203040');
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
    const styled: typeof project = { ...project, style: { ...DEFAULT_SITE_STYLE, accent: '#123456' } };
    const css = siteCss(styled.style);
    expect(text(buildSite(styled).files, 'assets/site.css')).toBe(css);
    expect(renderPage(styled, home, {}, { inlineCss: true, editable: true })).toContain(`<style>${css}`);
    const manifest = JSON.parse(text(buildSite(styled).files, MANIFEST_PATH));
    expect(manifest.project.style.accent).toBe('#123456');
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
      saved.style = { ...DEFAULT_SITE_STYLE, accent: '#0b6e4f', radius: 'round' };
      saveProject(saved);
      const loaded = migrateProject(loadProject()!);
      expect(loaded.style?.accent).toBe('#0b6e4f');
      expect(loaded.style?.radius).toBe('round');
      expect(siteCss(loaded.style)).toContain('#0b6e4f');
      expect(siteCss(loaded.style)).toContain('--bs-border-radius:1rem');

      const partial = filledExample();
      partial.style = { accent: '#abcdef' } as SiteStyle;
      const migrated = migrateProject(partial);
      expect(migrated.style?.accent).toBe('#abcdef');
      expect(migrated.style?.header).toBe(DEFAULT_SITE_STYLE.header);
      expect(migrated.style?.bodyFont).toBe('system');

      partial.style = { ...DEFAULT_SITE_STYLE };
      expect(migrateProject(partial).style).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
