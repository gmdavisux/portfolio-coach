// Site style: one object, one stylesheet. Preview, zip, and GitHub publish all call siteCss().
// The primary color is set from one hex. There is no separate accent:
// the primary drives links, buttons, focus rings, and the preview chrome.
import { DARKROOM_CSS, EDITORIAL_CSS, GALLERY_CSS, IDESIGN_CSS, INDEX_CSS, MEDIA_CSS, SITE_CSS } from './site-css.ts';
import type { ColorMode, PresetId } from './types.ts';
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
 * without using it does not count as a look change.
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
 * Letters actually painted on the brand field (Classic band, iDesign nav): the chosen text color when it already
 * meets AA, otherwise white or near-black, whichever is clearer.
 */
export function headerInk(header: string, text: string): string {
  if (meetsAa(text, header)) return canonicalHex(text) ?? INK_DARK;
  return contrastRatio(INK_LIGHT, header) >= contrastRatio(INK_DARK, header) ? INK_LIGHT : INK_DARK;
}

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0)
    : max === g ? (b - r) / d + 2
    : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0]
    : h < 120 ? [x, c, 0]
    : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c]
    : h < 300 ? [x, 0, c]
    : [c, 0, x];
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255)))
    .toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

/**
 * The nearest color to `color` that meets `floor` against `background`,
 * same hue and saturation, lightness moved as little as possible. This
 * only ever proposes: the drawer offers it as a clickable chip and the
 * person decides. A color that already passes comes back unchanged.
 */
export function nearestAaColor(color: string, background: string, floor = AA_RATIO): string {
  const hex = canonicalHex(color);
  const bg = canonicalHex(background);
  if (!hex || !bg || contrastRatio(hex, bg) >= floor) return hex ?? color;
  const [h, s, l] = hexToHsl(hex);
  let best: string | null = null;
  let bestDelta = Infinity;
  // Walk lightness in fine steps both ways; the first passing hex in
  // each direction is that direction's nearest, rounding included,
  // because every candidate is checked as the hex it would paint.
  for (const dir of [-1, 1] as const) {
    for (let step = 1; step <= 1000; step++) {
      const next = l + dir * step * 0.001;
      if (next < 0 || next > 1) break;
      const candidate = hslToHex(h, s, next);
      if (contrastRatio(candidate, bg) >= floor) {
        if (step * 0.001 < bestDelta) { best = candidate; bestDelta = step * 0.001; }
        break;
      }
    }
  }
  // Black or white always clears 4.5:1, so a suggestion exists; the
  // fallback only guards a floor above what any color can reach.
  return best ?? (contrastRatio(INK_DARK, bg) >= contrastRatio(INK_LIGHT, bg) ? INK_DARK : INK_LIGHT);
}

export type StyleColorField = 'primary' | 'background' | 'text' | 'header';

export interface StyleContrastWarning {
  field: StyleColorField;
  ratio: number;
  /** Short fact, e.g. "Primary contrast is too low against colors in light mode." */
  message: string;
  /** Surface the color was checked against; the chip's hex text paints in it. */
  background: string;
  /** Nearest AA-passing version of the chosen color, offered as a clickable chip. */
  suggestion: string;
}

/**
 * Plain per-field warnings for the pairs a person sets. Chosen colors
 * render exactly as chosen; when a pair falls below WCAG AA the drawer
 * says so beside that field, names the mode it was checked in, and
 * offers the nearest passing color as a chip the person may click.
 * Brand color as a field (Classic band and footer, iDesign nav) never
 * warns: letters on it adapt. Brand color as ink (Editorial, Gallery,
 * Index wordmark and rules, Darkroom headline) warns and recommends
 * like the other fields.
 */
export function styleFieldContrastWarnings(
  input?: unknown, presetId: PresetId = 'classic', mode: ColorMode = 'light',
): StyleContrastWarning[] {
  const s = resolveStyle(input);
  const warnings: StyleContrastWarning[] = [];
  const add = (field: 'primary' | 'text' | 'header', color: string, label: string) => {
    const ratio = contrastRatio(color, s.background);
    if (ratio < AA_RATIO) {
      warnings.push({
        field, ratio,
        message: `${label} contrast is too low against colors in ${mode} mode.`,
        background: canonicalHex(s.background) ?? s.background,
        suggestion: nearestAaColor(color, s.background),
      });
    }
  };
  add('primary', s.primary, 'Primary');
  add('text', s.text, 'Text');
  if (presetId !== 'classic' && presetId !== 'idesign') {
    add('header', s.header, 'Brand');
  }
  return warnings;
}

export function styleContrastWarnings(
  input?: unknown, presetId: PresetId = 'classic', mode: ColorMode = 'light',
): string[] {
  return styleFieldContrastWarnings(input, presetId, mode)
    .map((w) => `${w.message} Consider ${w.suggestion}.`);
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
 * Colors derived from the four palette colors. The four chosen colors
 * themselves are never adjusted: primary links and brand ink paint the
 * exact hex the person picked, and the drawer warns when that pair is
 * below WCAG AA instead of darkening it behind their back. Only colors
 * nobody picked directly derive here: muted text, hover/active shades,
 * button and band letters, surfaces, and the Darkroom overlay, each
 * held to AA on the surface it sits on where derivation can do that.
 */
export interface DerivedColors {
  link: string;
  linkHover: string;
  btnInk: string;
  btnHover: string;
  btnActive: string;
  muted: string;
  surface: string;
  /** Brand color as ink on the page (Editorial/Gallery/Index/Darkroom
   *  wordmark, headline, and footer name): the chosen hex, exact.
   *  Classic and iDesign use it as a field instead; see onBand. */
  brand: string;
  onBand: string;
  onBandMuted: string;
  border: string;
  placeholderBg: string;
  placeholderStripe: string;
  tileDarkBg: string;
  tileDarkInk: string;
  tileDarkMuted: string;
  /** Darkroom tile overlay: the brand color mixed toward black until
   *  white text over it, composited at photoOverlayOpacity over a
   *  worst-case pure-white image, still meets AA. */
  photoOverlay: string;
  photoOverlayOpacity: number;
}

/** Blend fg toward bg as far as `weight`, but no farther than AA allows. */
function mutedToward(fg: string, bg: string, weight: number, alsoOn: string[] = []): string {
  const surfaces = [bg, ...alsoOn];
  let w = weight;
  while (w > 0 && surfaces.some((surface) => contrastRatio(mixHex(fg, bg, w), surface) < AA_RATIO)) w -= 0.04;
  return mixHex(fg, bg, Math.max(0, w));
}

export function derivedColors(input?: unknown): DerivedColors {
  const s = resolveStyle(input);
  const darkPage = luminance(s.background) <= 0.18;
  const surface = darkPage ? mixHex(s.background, '#ffffff', 0.07) : '#ffffff';
  const placeholderStripe = mixHex(s.background, s.text, 0.09);
  // Muted text also sits on the gray tile field, card surface,
  // placeholder stripes, Gallery's field mat, and file-card tints, so
  // it is held to AA on the worst of those, not just the page. Links
  // paint the chosen primary exactly; the drawer warns below AA.
  const tinted = [
    surface,
    mixHex(s.text, s.background, 0.955),
    placeholderStripe,
    mixHex(s.primary, s.background, 0.88),
    mixHex(s.primary, s.background, 0.86),
  ];
  const link = s.primary;
  // Hover moves away from the background, so it can only gain contrast.
  const linkHover = mixHex(link, darkPage ? '#ffffff' : '#000000', 0.18);
  const btnInk = contrastRatio(INK_LIGHT, s.primary) >= contrastRatio(INK_DARK, s.primary)
    ? INK_LIGHT : INK_DARK;
  // Button hover/active move away from the button letters' opposite, so
  // the letters keep or gain contrast in both modes.
  const btnShift = btnInk === INK_LIGHT ? '#000000' : '#ffffff';
  const onBand = headerInk(s.header, s.text);
  // Darkroom overlay: brand tint, darkened until white title/card text
  // holds AA over the overlay composited on a pure-white image, the
  // worst case a photograph can present. The scrim on touch devices
  // uses a higher opacity at the text, so it inherits the guarantee.
  const photoOverlayOpacity = 0.82;
  let photoOverlay = mixHex(s.header, '#000000', 0.45);
  while (!meetsAa('#ffffff', mixHex(photoOverlay, '#ffffff', 1 - photoOverlayOpacity))) {
    photoOverlay = mixHex(photoOverlay, '#000000', 0.12);
  }
  return {
    link,
    linkHover,
    btnInk,
    btnHover: mixHex(s.primary, btnShift, 0.12),
    btnActive: mixHex(s.primary, btnShift, 0.2),
    muted: mutedToward(s.text, s.background, 0.34, tinted),
    surface,
    brand: s.header,
    onBand,
    onBandMuted: mutedToward(onBand, s.header, 0.34),
    border: mixHex(s.text, s.background, 0.82),
    placeholderBg: mixHex(s.background, s.text, 0.04),
    placeholderStripe,
    // iDesign's third tile is the opposite field: black on a light page,
    // light on a dark page, with its own ink and secondary.
    tileDarkBg: darkPage ? '#f5f5f7' : '#000000',
    tileDarkInk: darkPage ? '#1d1d1f' : '#f5f5f7',
    tileDarkMuted: darkPage ? '#55565a' : '#a1a1a6',
    photoOverlay,
    photoOverlayOpacity,
  };
}

function primaryCss(s: SiteStyle): string {
  const p = s.primary;
  const rgb = rgbChannels(p);
  const d = derivedColors(s);
  return `:root{--pc-primary:${p};--pc-primary-rgb:${rgb};`
    + `--pc-link:${d.link};--pc-link-hover:${d.linkHover};`
    + `--pc-band:${s.header};--pc-brand:${d.brand};--pc-on-band:${d.onBand};--pc-on-band-muted:${d.onBandMuted};`
    + `--pc-muted:${d.muted};--pc-surface:${d.surface};--pc-border:${d.border};`
    + `--pc-placeholder-bg:${d.placeholderBg};--pc-placeholder-stripe:${d.placeholderStripe};`
    + `--pc-tile-dark-bg:${d.tileDarkBg};--pc-tile-dark-ink:${d.tileDarkInk};--pc-tile-dark-muted:${d.tileDarkMuted};`
    + `--pc-focus-ring:rgba(${rgb},.25);`
    + `--pc-primary-emphasis:${shadeHex(p, 0.6)};`
    + `--pc-primary-subtle:${tintHex(p, 0.8)};`
    + `--pc-primary-border-subtle:${tintHex(p, 0.6)};`
    + `--pc-on-primary:${d.btnInk};--pc-paper:${s.background};--pc-ink:${s.text};`
    + `--pc-btn-color:${d.btnInk};--pc-btn-bg:${p};--pc-btn-border:${p};`
    + `--pc-btn-hover-bg:${d.btnHover};--pc-btn-hover-border:${d.btnHover};`
    + `--pc-btn-active-bg:${d.btnActive};--pc-btn-active-border:${d.btnActive}}`;
}

function generateSiteCss(s: SiteStyle, presetId: PresetId = 'classic'): string {
  let css = presetId === 'editorial' ? SITE_CSS + EDITORIAL_CSS
    : presetId === 'gallery' ? SITE_CSS + GALLERY_CSS
    : presetId === 'index' ? SITE_CSS + INDEX_CSS
    : presetId === 'idesign' ? SITE_CSS + IDESIGN_CSS
    : presetId === 'darkroom' ? SITE_CSS + DARKROOM_CSS : SITE_CSS;
  if (fontStack(s.bodyFont, s.customFonts) !== SYSTEM_STACK) {
    css = css.replace(`font-family:${SYSTEM_STACK}`, `font-family:${fontStack(s.bodyFont, s.customFonts)}`);
  }
  const extra: string[] = [];
  if (presetId === 'darkroom') {
    const d = derivedColors(s);
    extra.push(`:root{--pc-photo-overlay:${d.photoOverlay};--pc-photo-overlay-opacity:${d.photoOverlayOpacity}}`);
  }
  // The nav toggler glyph ships white; on a light bar (Classic's band, or
  // the other designs' paper) it inverts to dark. iDesign's bar is dark
  // in both modes, so it never inverts.
  const bar = presetId === 'classic' ? s.header : s.background;
  if (presetId !== 'idesign' && luminance(bar) > 0.18) {
    extra.push('.pc-nav-toggler-icon{filter:invert(1)}');
  }
  if (s.headingFont !== 'system' || s.headingFont !== s.bodyFont) {
    extra.push(`h1,h2,h3,.pc-brand,.pc-headline{font-family:${fontStack(s.headingFont, s.customFonts)}}`);
  }
  if (s.radius !== 'soft') {
    const r = s.radius === 'square' ? '0' : '1rem';
    extra.push(`:root{--pc-radius:${r}}`);
    extra.push(`.pc-placeholder{border-radius:${r}}`);
  }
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
