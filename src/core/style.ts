// Site style: one object, one stylesheet. Preview, zip, and GitHub publish all call siteCss().
// The primary color is set from one hex. There is no separate accent:
// the primary drives links, buttons, focus rings, and the preview chrome.
import { EDITORIAL_CSS, GALLERY_CSS, IDESIGN_CSS, INDEX_CSS, MEDIA_CSS, SITE_CSS } from './site-css.ts';
import type { PresetId } from './types.ts';
import { CORNER_RADII, FONT_IDS, type CornerRadius, type CustomFont, type FontId, type FontRef, type SiteStyle } from './types.ts';

const AA_RATIO = 4.5;
const INK_LIGHT = '#ffffff';
const INK_DARK = '#16181b';
const SYSTEM_STACK = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

export type FontRole = 'heading' | 'body';

export interface FontChoice {
  id: FontRef;
  label: string;
  /** CSS font-family value. */
  stack: string;
  /** Google Fonts css2 family query. Absent for fonts that ship with the device. */
  google?: string;
  /** Display serifs are heading only; everything else can do either job. */
  roles: FontRole | 'both';
}

export const FONT_OPTIONS: readonly FontChoice[] = [
  { id: 'system', label: 'System sans', stack: SYSTEM_STACK, roles: 'both' },
  { id: 'georgia', label: 'Georgia', stack: 'Georgia,"Times New Roman",serif', roles: 'both' },
  { id: 'inter', label: 'Inter', stack: '"Inter",system-ui,sans-serif', google: 'Inter:wght@400;600;700', roles: 'both' },
  { id: 'source-sans', label: 'Source Sans', stack: '"Source Sans 3",system-ui,sans-serif', google: 'Source+Sans+3:wght@400;600;700', roles: 'both' },
  { id: 'dm-sans', label: 'DM Sans', stack: '"DM Sans",system-ui,sans-serif', google: 'DM+Sans:wght@400;500;700', roles: 'both' },
  { id: 'manrope', label: 'Manrope', stack: '"Manrope",system-ui,sans-serif', google: 'Manrope:wght@400;600;700', roles: 'both' },
  { id: 'work-sans', label: 'Work Sans', stack: '"Work Sans",system-ui,sans-serif', google: 'Work+Sans:wght@400;600;700', roles: 'both' },
  { id: 'open-sans', label: 'Open Sans', stack: '"Open Sans",system-ui,sans-serif', google: 'Open+Sans:wght@400;600;700', roles: 'both' },
  { id: 'space-grotesk', label: 'Space Grotesk', stack: '"Space Grotesk",system-ui,sans-serif', google: 'Space+Grotesk:wght@400;600;700', roles: 'both' },
  { id: 'source-serif', label: 'Source Serif', stack: '"Source Serif 4",Georgia,serif', google: 'Source+Serif+4:wght@400;600;700', roles: 'both' },
  { id: 'lora', label: 'Lora', stack: '"Lora",Georgia,serif', google: 'Lora:wght@400;600;700', roles: 'both' },
  { id: 'fraunces', label: 'Fraunces', stack: '"Fraunces",Georgia,serif', google: 'Fraunces:wght@400;600;700', roles: 'heading' },
  { id: 'playfair-display', label: 'Playfair Display', stack: '"Playfair Display",Georgia,serif', google: 'Playfair+Display:wght@400;600;700', roles: 'heading' },
];

/**
 * A family name a person typed, cleaned up, or null when it cannot be one.
 * Letters, numbers, spaces, and hyphens only, so the name is safe to put in
 * a css2 query and a quoted font-family without further escaping.
 */
export function sanitizeCustomFontName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 60) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(name)) return null;
  return name.replace(/-+$/, '').trim() || null;
}

export function customFontId(name: string): FontRef {
  return `custom:${name}`;
}

/** css2 family query for an added font, at the weights it actually has. */
export function customFontQuery(font: CustomFont): string {
  const family = font.name.replace(/ /g, '+');
  return font.bold ? `${family}:wght@400;700` : `${family}:wght@400`;
}

/** The css2 stylesheet URL used to check that an added family exists. */
export function customFontCssUrl(name: string, bold: boolean): string {
  return `https://fonts.googleapis.com/css2?family=${customFontQuery({ name, bold })}&display=swap`;
}

function customFontChoice(font: CustomFont): FontChoice {
  return {
    id: customFontId(font.name),
    label: font.name,
    // The generic fallback is a guess: the app does not know whether an added
    // family is a serif or a sans, so it falls back to the system sans.
    stack: `"${font.name}",system-ui,sans-serif`,
    google: customFontQuery(font),
    roles: 'both',
  };
}

/** Clean a stored custom-font library: real names only, no duplicates. */
export function resolveCustomFonts(input: unknown): CustomFont[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: CustomFont[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue;
    const name = sanitizeCustomFontName((entry as CustomFont).name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, bold: (entry as CustomFont).bold === true });
    if (out.length >= 24) break;
  }
  return out;
}

/** The choice a slot value refers to, curated or added, if it exists. */
export function fontChoice(ref: unknown, customFonts: readonly CustomFont[] = []): FontChoice | undefined {
  return FONT_OPTIONS.find((f) => f.id === ref)
    ?? customFonts.map(customFontChoice).find((f) => f.id === ref);
}

/** Choices for one slot: curated fonts allowed in that role, then added fonts. */
export function fontOptionsFor(role: FontRole, customFonts: readonly CustomFont[] = []): FontChoice[] {
  return [
    ...FONT_OPTIONS.filter((f) => f.roles === 'both' || f.roles === role),
    ...customFonts.map(customFontChoice),
  ];
}

export function isFontChoiceForRole(
  ref: unknown, role: FontRole, customFonts: readonly CustomFont[] = [],
): ref is FontRef {
  return fontOptionsFor(role, customFonts).some((f) => f.id === ref);
}

/** True when either slot loads from Google Fonts, added fonts included. */
export function styleUsesGoogleFont(input?: unknown): boolean {
  const s = resolveStyle(input);
  return [s.headingFont, s.bodyFont].some((ref) => fontChoice(ref, s.customFonts)?.google);
}

/**
 * One css2 request with every curated family (plus added ones), so the style
 * drawer's dropdown can preview each name in its own font. The builder loads
 * this; a published site still loads only its two chosen fonts.
 */
export function builderGoogleFontsUrl(customFonts: readonly CustomFont[] = []): string {
  const specs = [
    ...FONT_OPTIONS.map((f) => f.google).filter((g): g is string => !!g),
    ...customFonts.map(customFontQuery),
  ];
  const unique = [...new Set(specs)].sort();
  return `https://fonts.googleapis.com/css2?${unique.map((g) => `family=${g}`).join('&')}&display=swap`;
}

/** Today's look: navy header band, blue primary (blue-600, a step darker
 *  than the old framework primary blue), system font, soft corners. */
export const DEFAULT_SITE_STYLE: SiteStyle = {
  primary: '#0a58ca',
  background: '#ffffff',
  text: '#222222',
  header: '#001e57',
  headingFont: 'system',
  bodyFont: 'system',
  radius: 'soft',
};

/** The default look before the blue primary. A saved project with no style
 *  meant this look, so migration pins it rather than recoloring the site. */
export const LEGACY_DEFAULT_SITE_STYLE: SiteStyle = { ...DEFAULT_SITE_STYLE, primary: '#e8590c', header: '#16181b' };

export interface StylePreset {
  id: 'classic' | 'light' | 'warm' | 'bold';
  label: string;
  style: SiteStyle;
}

export const STYLE_PRESETS: readonly StylePreset[] = [
  { id: 'classic', label: 'Classic', style: { ...DEFAULT_SITE_STYLE } },
  {
    id: 'light',
    label: 'Light',
    style: {
      primary: '#0b7285',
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
      primary: '#b45309',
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
      primary: '#ffd43b',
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

/** rgb or rrggbb, with or without a leading #, returned as lowercase #rrggbb.
 *  Surrounding whitespace is ignored. Anything else is rejected. */
export function canonicalHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(input.trim());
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
  const src = input && typeof input === 'object' ? input as Partial<SiteStyle> & { accent?: unknown } : undefined;
  const customFonts = resolveCustomFonts(src?.customFonts);
  const fontFor = (role: FontRole, value: unknown, fallback: FontRef): FontRef =>
    isFontChoiceForRole(value, role, customFonts) ? value : fallback;
  return {
    // Older saves stored the brand color as `accent`; it means the same thing.
    primary: hexOr(src?.primary ?? src?.accent, d.primary),
    background: hexOr(src?.background, d.background),
    text: hexOr(src?.text, d.text),
    header: hexOr(src?.header, d.header),
    // A heading-only display serif in the body slot falls back to the default.
    headingFont: fontFor('heading', src?.headingFont, d.headingFont),
    bodyFont: fontFor('body', src?.bodyFont, d.bodyFont),
    // Absent when empty, so older saves and the default look stay identical.
    ...(customFonts.length ? { customFonts } : {}),
    radius: isRadius(src?.radius) ? src.radius : d.radius,
  };
}

/**
 * Same look. The added-font library is not part of the look, so adding a font
 * without using it does not unlight the active preset.
 */
export function sameStyle(a: SiteStyle, b: SiteStyle): boolean {
  return sameHex(a.primary, b.primary)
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

export function fontStack(ref: FontRef, customFonts: readonly CustomFont[] = []): string {
  return fontChoice(ref, customFonts)?.stack ?? SYSTEM_STACK;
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

function inkIsDark(ink: string): boolean {
  return contrastRatio(ink, '#ffffff') >= contrastRatio(ink, '#000000');
}

function formatRatio(ratio: number): string {
  return (Math.round(ratio * 10) / 10).toFixed(1);
}

/**
 * Plain warnings for the two pairs a person sets: text on the page background, and
 * the letters actually painted on the header band. A dark band gets light letters
 * automatically, so it is not flagged for the dark text color it never shows.
 */
export function styleContrastWarnings(input?: unknown): string[] {
  const s = resolveStyle(input);
  const warnings: string[] = [];
  const onPage = contrastRatio(s.text, s.background);
  if (onPage < AA_RATIO) {
    warnings.push(`Text is hard to read on the page background (${formatRatio(onPage)}:1). It needs at least 4.5:1.`);
  }
  const onBand = contrastRatio(headerInk(s.header, s.text), s.header);
  if (onBand < AA_RATIO) {
    warnings.push(`Text is hard to read on the header band (${formatRatio(onBand)}:1). It needs at least 4.5:1.`);
  }
  return warnings;
}

function googleFontsImport(s: SiteStyle): string {
  const specs = [s.headingFont, s.bodyFont]
    .map((ref) => fontChoice(ref, s.customFonts)?.google)
    .filter((g): g is string => !!g);
  const unique = [...new Set(specs)].sort();
  if (!unique.length) return '';
  return `@import url("https://fonts.googleapis.com/css2?${unique.map((g) => `family=${g}`).join('&')}&display=swap");`;
}

function hexChannels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channelsHex(r: number, g: number, b: number): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

/** Mix two colors: weight is the share of `other` (0 keeps hex, 1 is all other). */
function mixHex(hex: string, other: string, weight: number): string {
  const a = hexChannels(hex);
  const b = hexChannels(other);
  return channelsHex(
    a[0] + (b[0] - a[0]) * weight,
    a[1] + (b[1] - a[1]) * weight,
    a[2] + (b[2] - a[2]) * weight,
  );
}

/** Darken by mixing with black, lighten by mixing with white (shade / tint). */
function shadeHex(hex: string, weight: number): string {
  return mixHex(hex, '#000000', weight);
}
function tintHex(hex: string, weight: number): string {
  return mixHex(hex, '#ffffff', weight);
}

/** "232, 89, 12" for a #rrggbb hex, for rgba() variables. */
function rgbChannels(hex: string): string {
  return hexChannels(hex).join(', ');
}

/**
 * The whole primary family, derived from the one primary hex, plus the
 * header color as --pc-band. Benchdog's own CSS reads these: --pc-primary,
 * --pc-link for links, the --pc-btn-* variables for buttons, --pc-focus-ring
 * for focus rings, and the emphasis/subtle tints. Shade and tint weights
 * match the previous framework values (link hover 20%, button hover 15%,
 * button active 20%, emphasis 60% shade, subtle tints 80% and 60%), so
 * colors are unchanged. --pc-on-primary is the readable text color on a
 * primary background, for the preview chrome. Button text stays white
 * unless white is unreadable on a very light primary.
 */
function primaryCss(s: SiteStyle): string {
  const p = s.primary;
  const rgb = rgbChannels(p);
  const linkHover = shadeHex(p, 0.2);
  const btnHover = shadeHex(p, 0.15);
  const btnHoverBorder = shadeHex(p, 0.2);
  const btnActive = shadeHex(p, 0.2);
  const btnActiveBorder = shadeHex(p, 0.25);
  const ink = contrastRatio(INK_LIGHT, p) >= 2.5 ? INK_LIGHT : INK_DARK;
  return `:root{--pc-primary:${p};--pc-primary-rgb:${rgb};`
    + `--pc-link:${p};--pc-link-hover:${linkHover};`
    + `--pc-band:${s.header};`
    + `--pc-focus-ring:rgba(${rgb},.25);`
    + `--pc-primary-emphasis:${shadeHex(p, 0.6)};`
    + `--pc-primary-subtle:${tintHex(p, 0.8)};`
    + `--pc-primary-border-subtle:${tintHex(p, 0.6)};`
    + `--pc-on-primary:${ink};--pc-paper:${s.background};--pc-ink:${s.text};`
    + `--pc-btn-color:${ink};--pc-btn-bg:${p};--pc-btn-border:${p};`
    + `--pc-btn-hover-bg:${btnHover};--pc-btn-hover-border:${btnHoverBorder};`
    + `--pc-btn-active-bg:${btnActive};--pc-btn-active-border:${btnActiveBorder}}`;
}

function generateSiteCss(s: SiteStyle, presetId: PresetId = 'classic'): string {
  let css = presetId === 'editorial' ? SITE_CSS + EDITORIAL_CSS
    : presetId === 'gallery' ? SITE_CSS + GALLERY_CSS
    : presetId === 'index' ? SITE_CSS + INDEX_CSS
    : presetId === 'idesign' ? SITE_CSS + IDESIGN_CSS : SITE_CSS;
  if (fontStack(s.bodyFont, s.customFonts) !== SYSTEM_STACK) {
    css = css.replace(`font-family:${SYSTEM_STACK}`, `font-family:${fontStack(s.bodyFont, s.customFonts)}`);
  }
  const extra: string[] = [];
  // Muted text (subtitle, intro, small labels) is the text color blended
  // toward the background, so it stays readable on dark styles too.
  extra.push(`.pc-muted{color:${mixHex(s.text, s.background, 0.35)}}`);
  const headerIsDefault = sameHex(s.header, DEFAULT_SITE_STYLE.header);
  const textIsDefault = sameHex(s.text, '#222222');
  if (presetId === 'classic' && (!headerIsDefault || !textIsDefault)) {
    const ink = headerInk(s.header, s.text);
    extra.push(`:root{--pc-on-header:${ink}}`);
    extra.push('.pc-hero,.pc-hero h1,.pc-hero .pc-headline{color:var(--pc-on-header)!important}');
    extra.push(`.pc-hero .pc-subtitle,.pc-hero .pc-lede{color:${mixHex(ink, s.header, 0.3)}!important}`);
    extra.push('.pc-brand,.pc-nav-list .pc-nav-link{color:var(--pc-on-header)!important}');
    extra.push('.site-footer{color:var(--pc-on-header)}');
    if (inkIsDark(ink)) {
      extra.push('.pc-nav-toggler{border-color:var(--pc-on-header)}');
      extra.push('.pc-nav-toggler-icon{filter:invert(1)}');
    }
  }
  if (s.headingFont !== 'system' || s.headingFont !== s.bodyFont) {
    extra.push(`h1,h2,h3,.pc-brand,.pc-headline{font-family:${fontStack(s.headingFont, s.customFonts)}}`);
  }
  if (s.radius !== 'soft') {
    const r = s.radius === 'square' ? '0' : '1rem';
    extra.push(`:root{--pc-radius:${r}}`);
    extra.push(`.pc-placeholder{border-radius:${r}}`);
  }
  if (!meetsAa(s.text, '#ffffff')) extra.push('.pc-card{color:#222;background:#fff}');
  const imp = googleFontsImport(s);
  return `${imp ? `${imp}\n` : ''}${primaryCss(s)}${css}${extra.join('')}`;
}

/**
 * The generated site's whole stylesheet. The primary family is always
 * emitted, even for the default look, so buttons, links, and focus rings
 * always match the primary.
 */
export function siteCss(style?: unknown, presetId: PresetId = 'classic', opts: { media?: boolean } = {}): string {
  const css = generateSiteCss(resolveStyle(style), presetId);
  // Download/video styles ride only when the project has such a block,
  // so every other project's stylesheet is byte-identical.
  return opts.media ? css + MEDIA_CSS : css;
}
