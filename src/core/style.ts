// Site style: one object, one stylesheet. Preview, zip, and GitHub publish all call siteCss().
// The default object reproduces site-css.ts exactly, so an untouched project does not change.
import { SITE_CSS } from './site-css.ts';
import { CORNER_RADII, FONT_IDS, type CornerRadius, type FontId, type SiteStyle } from './types.ts';

const AA_RATIO = 4.5;
const INK_LIGHT = '#ffffff';
const INK_DARK = '#16181b';
const SYSTEM_STACK = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

export interface FontChoice {
  id: FontId;
  label: string;
  /** CSS font-family value. */
  stack: string;
  /** Google Fonts css2 family query. Absent for fonts that ship with the device. */
  google?: string;
}

export const FONT_OPTIONS: readonly FontChoice[] = [
  { id: 'system', label: 'System sans', stack: SYSTEM_STACK },
  { id: 'georgia', label: 'Georgia', stack: 'Georgia,"Times New Roman",serif' },
  { id: 'source-sans', label: 'Source Sans', stack: '"Source Sans 3",system-ui,sans-serif', google: 'Source+Sans+3:wght@400;600;700' },
  { id: 'source-serif', label: 'Source Serif', stack: '"Source Serif 4",Georgia,serif', google: 'Source+Serif+4:wght@400;600;700' },
  { id: 'dm-sans', label: 'DM Sans', stack: '"DM Sans",system-ui,sans-serif', google: 'DM+Sans:wght@400;500;700' },
];

/** Today's look: dark header band, orange accent, system font, soft corners. */
export const DEFAULT_SITE_STYLE: SiteStyle = {
  accent: '#e8590c',
  background: '#ffffff',
  text: '#222222',
  header: '#16181b',
  headingFont: 'system',
  bodyFont: 'system',
  radius: 'soft',
};

export interface StylePreset {
  id: 'classic' | 'light' | 'warm' | 'bold';
  label: string;
  style: SiteStyle;
}

export const STYLE_PRESETS: readonly StylePreset[] = [
  { id: 'classic', label: 'Classic dark band', style: { ...DEFAULT_SITE_STYLE } },
  {
    id: 'light',
    label: 'Light',
    style: {
      accent: '#0b7285',
      background: '#ffffff',
      text: '#1a1d20',
      header: '#e7ebee',
      headingFont: 'source-sans',
      bodyFont: 'source-sans',
      radius: 'soft',
    },
  },
  {
    id: 'warm',
    label: 'Warm',
    style: {
      accent: '#b45309',
      background: '#fbf6ef',
      text: '#3f2e22',
      header: '#f0e2d0',
      headingFont: 'source-serif',
      bodyFont: 'source-serif',
      radius: 'soft',
    },
  },
  {
    id: 'bold',
    label: 'Bold',
    style: {
      accent: '#ffd43b',
      background: '#121212',
      text: '#f8f9fa',
      header: '#121212',
      headingFont: 'source-serif',
      bodyFont: 'dm-sans',
      radius: 'round',
    },
  },
];

export function isFontId(v: unknown): v is FontId {
  return typeof v === 'string' && (FONT_IDS as readonly string[]).includes(v);
}

export function isRadius(v: unknown): v is CornerRadius {
  return typeof v === 'string' && (CORNER_RADII as readonly string[]).includes(v);
}

/** #rgb or #rrggbb, returned as lowercase #rrggbb. Anything else is rejected. */
export function canonicalHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(input.trim());
  if (!m) return null;
  const h = m[1].toLowerCase();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return `#${full}`;
}

export function sameHex(a: string, b: string): boolean {
  const ha = canonicalHex(a);
  const hb = canonicalHex(b);
  return !!ha && ha === hb;
}

function hexOr(v: unknown, fallback: string): string {
  return (typeof v === 'string' ? canonicalHex(v) : null) ?? fallback;
}

/** Fill gaps and drop anything that is not a real color, font, or radius. */
export function resolveStyle(input?: unknown): SiteStyle {
  const d = DEFAULT_SITE_STYLE;
  const src = input && typeof input === 'object' ? input as Partial<SiteStyle> : undefined;
  return {
    accent: hexOr(src?.accent, d.accent),
    background: hexOr(src?.background, d.background),
    text: hexOr(src?.text, d.text),
    header: hexOr(src?.header, d.header),
    headingFont: isFontId(src?.headingFont) ? src.headingFont : d.headingFont,
    bodyFont: isFontId(src?.bodyFont) ? src.bodyFont : d.bodyFont,
    radius: isRadius(src?.radius) ? src.radius : d.radius,
  };
}

export function sameStyle(a: SiteStyle, b: SiteStyle): boolean {
  return sameHex(a.accent, b.accent)
    && sameHex(a.background, b.background)
    && sameHex(a.text, b.text)
    && sameHex(a.header, b.header)
    && a.headingFont === b.headingFont
    && a.bodyFont === b.bodyFont
    && a.radius === b.radius;
}

export function isDefaultStyle(input?: unknown): boolean {
  return sameStyle(resolveStyle(input), DEFAULT_SITE_STYLE);
}

export function activePresetId(input?: unknown): StylePreset['id'] | null {
  const s = resolveStyle(input);
  return STYLE_PRESETS.find((p) => sameStyle(p.style, s))?.id ?? null;
}

export function fontStack(id: FontId): string {
  return FONT_OPTIONS.find((f) => f.id === id)?.stack ?? SYSTEM_STACK;
}

function linear(channel: number): number {
  const s = channel / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = linear((n >> 16) & 255);
  const g = linear((n >> 8) & 255);
  const b = linear(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio. Unreadable colors return 1 so they fail the check. */
export function contrastRatio(a: string, b: string): number {
  const ha = canonicalHex(a);
  const hb = canonicalHex(b);
  if (!ha || !hb) return 1;
  const lighter = Math.max(luminance(ha), luminance(hb));
  const darker = Math.min(luminance(ha), luminance(hb));
  return (lighter + 0.05) / (darker + 0.05);
}

/** True when the pair meets WCAG AA for normal text (4.5:1). */
export function meetsAa(foreground: string, background: string): boolean {
  return contrastRatio(foreground, background) >= AA_RATIO;
}

/**
 * Color actually painted on the header band: the chosen text color when it already
 * meets AA, otherwise white or near-black, whichever is clearer.
 */
export function headerInk(header: string, text: string): string {
  if (meetsAa(text, header)) return canonicalHex(text) ?? INK_DARK;
  return contrastRatio(INK_LIGHT, header) >= contrastRatio(INK_DARK, header) ? INK_LIGHT : INK_DARK;
}

/** Letters on a primary button filled with the accent: white or near-black, whichever is clearer. */
export function accentInk(accent: string): string {
  return contrastRatio(INK_LIGHT, accent) >= contrastRatio(INK_DARK, accent) ? INK_LIGHT : INK_DARK;
}

function inkIsDark(ink: string): boolean {
  return contrastRatio(ink, '#ffffff') >= contrastRatio(ink, '#000000');
}

function formatRatio(ratio: number): string {
  return (Math.round(ratio * 10) / 10).toFixed(1);
}

/**
 * Plain warnings for the two pairs a person sets: text on the page background, and
 * text on the header band. The untouched default band uses light letters on a dark
 * ground, so that built-in pair is not flagged.
 */
export function styleContrastWarnings(input?: unknown): string[] {
  const s = resolveStyle(input);
  const warnings: string[] = [];
  const onPage = contrastRatio(s.text, s.background);
  if (onPage < AA_RATIO) {
    warnings.push(`Text is hard to read on the page background (${formatRatio(onPage)}:1). It needs at least 4.5:1.`);
  }
  const headerIsDefault = sameHex(s.text, DEFAULT_SITE_STYLE.text) && sameHex(s.header, DEFAULT_SITE_STYLE.header);
  const onBand = contrastRatio(s.text, s.header);
  if (!headerIsDefault && onBand < AA_RATIO) {
    warnings.push(`Text is hard to read on the header band (${formatRatio(onBand)}:1). It needs at least 4.5:1.`);
  }
  return warnings;
}

function googleFontsImport(s: SiteStyle): string {
  const specs = [s.headingFont, s.bodyFont]
    .map((id) => FONT_OPTIONS.find((f) => f.id === id)?.google)
    .filter((g): g is string => !!g);
  const unique = [...new Set(specs)].sort();
  if (!unique.length) return '';
  return `@import url("https://fonts.googleapis.com/css2?${unique.map((g) => `family=${g}`).join('&')}&display=swap");`;
}

function generateSiteCss(s: SiteStyle): string {
  let css = SITE_CSS;
  css = css.replace('--pc-accent:#e8590c', `--pc-accent:${s.accent}`);
  css = css.replace('--pc-on-accent:#16181b', `--pc-on-accent:${accentInk(s.accent)}`);
  css = css.replace('--pc-dark:#16181b', `--pc-dark:${s.header}`);
  const text = sameHex(s.text, '#222222') ? '#222' : s.text;
  css = css.replace('color:#222', `color:${text}`);
  if (fontStack(s.bodyFont) !== SYSTEM_STACK) {
    css = css.replace(`font-family:${SYSTEM_STACK}`, `font-family:${fontStack(s.bodyFont)}`);
  }
  if (!sameHex(s.background, '#ffffff')) {
    css = css.replace('body{padding-top:56px;', `body{background:${s.background};padding-top:56px;`);
  }
  const extra: string[] = [];
  const headerIsDefault = sameHex(s.header, DEFAULT_SITE_STYLE.header);
  const textIsDefault = sameHex(s.text, '#222222');
  if (!headerIsDefault || !textIsDefault) {
    const ink = headerInk(s.header, s.text);
    extra.push(`:root{--pc-on-header:${ink}}`);
    extra.push('.pc-hero,.pc-hero h1,.pc-hero .pc-headline,.pc-hero .pc-subtitle,.pc-hero .pc-lede,.pc-hero .pc-facts dt,.pc-hero .pc-facts dd,.pc-hero .text-white,.pc-hero .text-white-50{color:var(--pc-on-header)!important}');
    extra.push('.navbar-dark .navbar-brand,.navbar-dark .navbar-nav .nav-link{color:var(--pc-on-header)!important}');
    extra.push('.site-footer{color:var(--pc-on-header)}');
    if (inkIsDark(ink)) {
      extra.push('.navbar-dark .navbar-toggler{border-color:var(--pc-on-header)}');
      extra.push('.navbar-dark .navbar-toggler-icon{filter:invert(1)}');
    }
  }
  if (s.headingFont !== 'system' || s.headingFont !== s.bodyFont) {
    extra.push(`h1,h2,h3,.navbar-brand,.pc-headline{font-family:${fontStack(s.headingFont)}}`);
  }
  if (s.radius !== 'soft') {
    const r = s.radius === 'square' ? '0' : '1rem';
    extra.push(`:root{--bs-border-radius:${r};--bs-border-radius-sm:${r};--bs-border-radius-lg:${r};--bs-border-radius-xl:${r};--bs-border-radius-xxl:${r}}`);
    extra.push(`.pc-placeholder{border-radius:${r}}`);
  }
  if (!meetsAa(s.text, '#ffffff')) extra.push('.pc-card{color:#222;background:#fff}');
  const imp = googleFontsImport(s);
  return `${imp ? `${imp}\n` : ''}${css}${extra.join('')}`;
}

/** Stylesheet layered over Bootstrap. Defaults are byte-for-byte today's CSS. */
export function siteCss(style?: unknown): string {
  const s = resolveStyle(style);
  if (isDefaultStyle(s)) return SITE_CSS;
  return generateSiteCss(s);
}
