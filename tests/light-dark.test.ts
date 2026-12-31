import { describe, expect, it } from 'vitest';
import {
  PRESETS, applyColorMode, applyDesignChoice, colorModeOf, recordStyleEdit, resolvedDesign,
} from '../src/core/design.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { contrastRatio, derivedColors, siteCss } from '../src/core/style.ts';
import { COLOR_MODES, type SiteStyle } from '../src/core/types.ts';
import { filledExample } from './helpers.ts';

const mix = (a: string, b: string, w: number): string => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * w)
    .toString(16).padStart(2, '0')).join('')}`;
};

describe('light/dark palettes', () => {
  it('every design in both modes meets AAA body and AA everywhere else', () => {
    for (const preset of PRESETS) {
      for (const mode of COLOR_MODES) {
        const style: SiteStyle = { ...preset.style, ...preset.palettes[mode] };
        const d = derivedColors(style);
        const { primary, background: bg, text, header } = style;
        const gray = mix(bg, text, 0.045);
        const mat = mix(bg, primary, 0.12);
        const fileTint = mix(bg, primary, 0.05);
        const iconTint = mix(bg, primary, 0.14);
        const rowHover = mix(bg, primary, 0.06);
        const dropdownHover = mix(d.surface, text, 0.07);
        const at = `${preset.id}/${mode}`;
        // Body text is AAA in every palette.
        expect(contrastRatio(text, bg), `${at} body`).toBeGreaterThanOrEqual(7);
        const pairs: [string, string, string][] = [
          ['card text', text, d.surface],
          ['muted on page', d.muted, bg],
          ['muted on card', d.muted, d.surface],
          ['muted on gray field', d.muted, gray],
          ['muted on placeholder stripe', d.muted, d.placeholderStripe],
          ['muted on placeholder', d.muted, d.placeholderBg],
          ['muted on field mat', d.muted, mat],
          ['muted on file card', d.muted, fileTint],
          ['muted on row hover', d.muted, rowHover],
          ['link on page', d.link, bg],
          ['link on gray field', d.link, gray],
          ['link on card', d.link, d.surface],
          ['link on field mat', d.link, mat],
          ['link on file card', d.link, fileTint],
          ['link on file icon', d.link, iconTint],
          ['link on row hover', d.link, rowHover],
          ['link hover', d.linkHover, bg],
          ['button letters', d.btnInk, primary],
          ['button hover letters', d.btnInk, d.btnHover],
          ['button active letters', d.btnInk, d.btnActive],
          ['band letters', d.onBand, header],
          ['band muted', d.onBandMuted, header],
          ['dropdown item', text, d.surface],
          ['dropdown hover', text, dropdownHover],
          ['outline button', d.muted, bg],
          ['outline hover letters', bg, d.muted],
          ['placeholder tag', d.link, d.placeholderStripe],
          ['opposite tile ink', d.tileDarkInk, d.tileDarkBg],
          ['opposite tile muted', d.tileDarkMuted, d.tileDarkBg],
        ];
        if (preset.id === 'editorial' || preset.id === 'gallery' || preset.id === 'index') {
          // Brand color is ink here: wordmark and footer name on paper.
          pairs.push(['brand wordmark', d.brand, bg], ['brand footer name', d.brand, bg]);
          expect(header, `${at} brand default is a color, not plain ink`).not.toBe(text);
          expect(d.brand, `${at} brand ink needs no adjustment`).toBe(header);
          // Rules are brand tinted toward the paper; they must stay
          // visible against it (decorative, so well under text AA).
          const rulePct = preset.id === 'editorial' ? 0.4 : preset.id === 'gallery' ? 0.35 : 0.55;
          expect(contrastRatio(mix(header, bg, 1 - rulePct), bg), `${at} brand rule visible`)
            .toBeGreaterThanOrEqual(1.5);
        }
        if (preset.id === 'darkroom') {
          // Brand color is ink: headline, wordmark, footer name.
          pairs.push(['brand headline', d.brand, bg], ['brand wordmark', d.brand, bg]);
          expect(header, `${at} brand default is a color, not plain ink`).not.toBe(text);
          expect(d.brand, `${at} brand ink needs no adjustment`).toBe(header);
          // White tile text over the brand overlay composited on a
          // worst-case pure-white image, at hover opacity and at the
          // touch scrim's 88% where the text sits.
          const hover = mix(d.photoOverlay, '#ffffff', 1 - d.photoOverlayOpacity);
          const scrim = mix(d.photoOverlay, '#ffffff', 0.12);
          pairs.push(['tile text on hover overlay', '#ffffff', hover]);
          pairs.push(['tile text on touch scrim', '#ffffff', scrim]);
          pairs.push(['tile text on empty field', '#ffffff', d.photoOverlay]);
        }
        if (preset.id === 'idesign') {
          // Frosted nav is the header token at 82%, compositing over
          // the page behind it; its letters are the band inks.
          const bar = mix(header, bg, 0.18);
          pairs.push(
            ['nav brand', d.onBand, bar],
            ['nav link', d.onBandMuted, bar],
            ['nav studio', d.onBandMuted, bar],
            ['footer on gray', d.muted, gray],
          );
        }
        // Video field: provider label at 85% white over the darkest and
        // lightest ends of its gradient.
        for (const end of ['#111111', mix('#111111', primary, 0.32)]) {
          pairs.push(['video provider', mix('#ffffff', end, 0.15), end]);
        }
        for (const [label, fg, surface] of pairs) {
          expect(contrastRatio(fg, surface), `${at} ${label} ${fg} on ${surface}`)
            .toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('toggling changes only colors, never fonts, corners, or element fiddles', () => {
    const p = migrateProject(filledExample());
    applyDesignChoice(p, { id: 'editorial' });
    recordStyleEdit(p, { ...resolvedDesign(p).style, headingFont: 'fraunces', radius: 'round' });
    const before = resolvedDesign(p).style;
    applyColorMode(p, 'dark');
    const dark = resolvedDesign(p).style;
    expect(colorModeOf(p)).toBe('dark');
    expect(dark.background).toBe('#1d1712');
    expect(dark.headingFont).toBe(before.headingFont);
    expect(dark.bodyFont).toBe(before.bodyFont);
    expect(dark.radius).toBe('round');
    applyColorMode(p, 'light');
    expect(resolvedDesign(p).style).toEqual(before);
  });

  it('each design remembers its own mode across switching', () => {
    const p = migrateProject(filledExample());
    applyColorMode(p, 'dark');
    applyDesignChoice(p, { id: 'gallery' });
    expect(colorModeOf(p)).toBe('light');
    applyDesignChoice(p, { id: 'classic' });
    expect(colorModeOf(p)).toBe('dark');
    expect(resolvedDesign(p).style.background).toBe('#10151d');
  });

  it('color fiddles after toggling work, and toggling resets to the palette', () => {
    const p = migrateProject(filledExample());
    applyColorMode(p, 'dark');
    recordStyleEdit(p, { ...resolvedDesign(p).style, primary: '#ff0000' });
    expect(resolvedDesign(p).style.primary).toBe('#ff0000');
    // Palette colors are not stored as fiddles; only the changed one is.
    expect(p.designs?.classic?.tokens).toEqual({ primary: '#ff0000' });
    applyColorMode(p, 'light');
    expect(resolvedDesign(p).style.primary).toBe('#0a58ca');
  });

  it('migration keeps current colors and infers the mode, no visual change', () => {
    const light = filledExample();
    delete light.activeDesignId;
    delete light.designs;
    const migratedLight = migrateProject(structuredClone(light));
    expect(colorModeOf(migratedLight)).toBe('light');
    expect(migratedLight.style).toEqual(light.style);

    const dark = filledExample();
    dark.style = { ...dark.style!, background: '#121212', text: '#f8f9fa', primary: '#ffd43b', header: '#121212' };
    delete dark.activeDesignId;
    delete dark.designs;
    const migratedDark = migrateProject(structuredClone(dark));
    expect(colorModeOf(migratedDark)).toBe('dark');
    expect(migratedDark.style).toEqual(dark.style);
    expect(migrateProject(migratedDark)).toEqual(migratedDark);
  });

  it('dark iDesign inverts its tile fields in the stylesheet', () => {
    const preset = PRESETS.find((x) => x.id === 'idesign')!;
    const css = siteCss({ ...preset.style, ...preset.palettes.dark }, 'idesign');
    expect(css).toContain('--pc-tile-dark-bg:#f5f5f7');
    expect(css).toContain('--pc-tile-dark-ink:#1d1d1f');
    expect(css).toContain('--pc-paper:#000000');
  });

  it('iDesign header field names the frosted nav bar, in both modes', () => {
    const p = migrateProject(filledExample());
    applyDesignChoice(p, { id: 'idesign' });
    // Regression: the token used to say #ffffff while the nav painted
    // hard-coded near-black, so Site Style lied until a mode toggle.
    expect(resolvedDesign(p).style.header).toBe('#161617');
    applyColorMode(p, 'dark');
    expect(resolvedDesign(p).style.header).toBe('#161617');
    applyColorMode(p, 'light');
    expect(resolvedDesign(p).style.header).toBe('#161617');
    const css = siteCss(resolvedDesign(p).style, 'idesign');
    expect(css).toContain('--pc-band:#161617');
    expect(css).toContain('.pc-design-idesign .header{background:color-mix(in srgb,var(--pc-band) 82%,transparent)');
    expect(css).not.toContain('rgba(22,22,23');
  });
});
