import { describe, expect, it } from 'vitest';
import { buildSite, renderPage } from '../src/core/render.ts';
import { SITE_CSS } from '../src/core/site-css.ts';
import { STYLE_PRESETS, contrastRatio, siteCss } from '../src/core/style.ts';
import { filledExample } from './helpers.ts';
import type { OutFile, SiteStyle } from '../src/core/types.ts';

const text = (files: OutFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f) throw new Error(`missing ${path}`);
  return f.content as string;
};

/** Value of a custom property set in the generated stylesheet (last one wins). */
function cssVar(css: string, name: string): string {
  const all = [...css.matchAll(new RegExp(`${name}:(#[0-9a-fA-F]{3,6})`, 'g'))];
  if (!all.length) throw new Error(`no ${name}`);
  return all[all.length - 1][1];
}

/** The .btn-primary rule in the site stylesheet. */
function primaryButtonRule(css: string): string {
  const rules = [...css.matchAll(/(?:^|[}\n])\.btn-primary\{([^}]*)\}/g)].map((m) => m[1]);
  expect(rules.length).toBe(1);
  return rules[0];
}

function resolve(value: string, css: string): string {
  const v = /^var\((--[\w-]+)\)$/.exec(value.trim());
  return v ? cssVar(css, v[1]) : value.trim();
}

const STYLES: { name: string; style?: Partial<SiteStyle> }[] = [
  ...STYLE_PRESETS.map((p) => ({ name: `${p.label} (${p.style.accent})`, style: p.id === 'classic' ? undefined : p.style })),
  { name: 'custom accent #6f42c1', style: { accent: '#6f42c1' } },
];

describe('contact email button', () => {
  it('the link-colour rule skips buttons', () => {
    expect(SITE_CSS).toContain('.pc-body a:not(.btn),.pc-content a:not(.btn){color:var(--pc-accent)}');
    expect(SITE_CSS).not.toMatch(/\.pc-(body|content) a\{/);
  });

  for (const { name, style } of STYLES) {
    it(`${name}: button text is readable on the accent, also on hover and active`, () => {
      const css = siteCss(style);
      const rule = primaryButtonRule(css);
      const decl = (prop: string) => {
        const m = new RegExp(`(?:^|;)${prop}:([^;]+)`).exec(rule);
        if (!m) throw new Error(`no ${prop} in ${rule}`);
        return resolve(m[1], css);
      };
      const accent = cssVar(css, '--pc-accent');
      for (const state of ['', '-hover', '-active']) {
        const fg = decl(`--bs-btn${state}-color`);
        const bg = decl(`--bs-btn${state}-bg`);
        expect(bg).toBe(accent);
        expect(fg).not.toBe(bg);
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('default orange uses near-black letters; yellow Bold uses near-black; teal and warm use white', () => {
    const ink = (style?: Partial<SiteStyle>) => cssVar(siteCss(style), '--pc-on-accent');
    expect(ink()).toBe('#16181b');
    expect(ink(STYLE_PRESETS.find((p) => p.id === 'bold')!.style)).toBe('#16181b');
    expect(ink(STYLE_PRESETS.find((p) => p.id === 'light')!.style)).toBe('#ffffff');
    expect(ink(STYLE_PRESETS.find((p) => p.id === 'warm')!.style)).toBe('#ffffff');
  });

  it('built site and in-app preview share the button rules', () => {
    const project = filledExample();
    const contact = project.pages.find((p) => p.pageType === 'contact')!.content!;
    const built = buildSite(project);
    expect(text(built.files, 'contact/index.html')).toContain('class="btn btn-primary btn-lg"');
    expect(text(built.files, 'assets/site.css')).toBe(siteCss());
    const preview = renderPage(project, contact, {}, { inlineCss: true, editable: true });
    expect(preview).toContain('class="btn btn-primary btn-lg"');
    expect(preview).toContain(SITE_CSS);
  });
});
