// Design data: presets shipped as data, and a stash per design (fonts,
// colors, and fiddles that belong to that design and restore on switching
// back). Switching shows a design as it was designed, plus its own stash;
// brand fonts and colors are changed afterward, inside that design.
// Content and structure live on the pages and travel everywhere; nothing
// here touches them.
import { DEFAULT_SITE_STYLE, contrastRatio, resolveStyle } from './style.ts';
import { sanitizeElements } from './inspector.ts';
import {
  COLOR_MODES, PRESET_IDS, type ColorMode, type ColorPalette, type DesignStash, type DesignTokens,
  type ImageTreatment, type PresetId, type SiteProject, type SiteStyle, type SlotChoices,
} from './types.ts';

export interface Preset {
  id: PresetId;
  label: string;
  /** One or two plain lines on the gallery card: what it features
   *  and what it is for (Gary, Dec 31). */
  description: string;
  version: number;
  /** The preset's own fonts and light colors, before its stash tokens. */
  style: SiteStyle;
  /** Light and dark colors. Switching mode changes these four and
   *  nothing else: fonts, corners, and slots are the design's own.
   *  Body text meets WCAG AAA in both; every other rendered pair
   *  meets AA (asserted in tests/light-dark.test.ts). */
  palettes: Record<ColorMode, ColorPalette>;
  slots: SlotChoices;
  /** Image treatment the design applies when an element has no override. */
  imageTreatment: ImageTreatment;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'classic',
    label: 'Classic',
    description: 'Color band and card grid in a familiar structure. A safe fit for most portfolios.',
    version: 1,
    style: { ...DEFAULT_SITE_STYLE },
    palettes: {
      light: { primary: '#0a58ca', background: '#ffffff', text: '#222222', header: '#001e57' },
      dark: { primary: '#6ea8fe', background: '#10151d', text: '#f2f5f9', header: '#13233f' },
    },
    slots: { nav: 'top-bar', intro: 'band', listing: 'cards', caseStudy: 'reading-column' },
    imageTreatment: 'plain',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description: 'Serif type on warm paper, ruled lists instead of cards. For writing-led work and long case studies.',
    version: 1,
    // Magazine: warm paper, serif display and body (Georgia ships with the
    // device, so the published site stays self-contained), hairlines instead
    // of cards, square corners, one rust accent used sparingly.
    style: {
      primary: '#9a3412',
      background: '#faf6ef',
      text: '#292524',
      header: '#7c2d12',
      headingFont: 'georgia',
      bodyFont: 'georgia',
      radius: 'square',
    },
    palettes: {
      light: { primary: '#9a3412', background: '#faf6ef', text: '#292524', header: '#7c2d12' },
      dark: { primary: '#f0a35e', background: '#1d1712', text: '#f3e9dc', header: '#e8a06a' },
    },
    slots: { nav: 'quiet-ruled', intro: 'statement', listing: 'index', caseStudy: 'reading-column' },
    imageTreatment: 'plain',
  },
  {
    id: 'gallery',
    label: 'Gallery',
    description: 'Large type and offset exhibits on a plain field. For visual work that needs room.',
    version: 1,
    // Exhibition: warm-white field, near-black ink, one burnt-orange signal
    // used sparingly, square corners. System sans for display and body: the
    // grotesque voice comes from size, weight, uppercase, and tight
    // tracking, and the published site stays self-contained with no CDN.
    // Images sit field-backed by default, so gray enterprise screenshots
    // read as exhibits on a mat instead of raw UI at large sizes.
    style: {
      primary: '#ad3e1c',
      background: '#f7f6f2',
      text: '#161513',
      header: '#a63a18',
      headingFont: 'system',
      bodyFont: 'system',
      radius: 'square',
    },
    palettes: {
      light: { primary: '#ad3e1c', background: '#f7f6f2', text: '#161513', header: '#a63a18' },
      dark: { primary: '#ff8a5c', background: '#141210', text: '#f5f1ea', header: '#ff8a5c' },
    },
    slots: { nav: 'minimal-corner', intro: 'exhibition', listing: 'offset', caseStudy: 'bleed-breaks' },
    imageTreatment: 'field',
  },
  {
    id: 'index',
    label: 'Index',
    description: 'Dense tables, hard borders, mono labels. For technical work with lots of detail.',
    version: 1,
    // Catalog/workbench: near-white field, near-black ink, one cobalt
    // signal, square corners, hard borders. System sans for headlines and
    // body; monospace is scoped in CSS to labels and table data only, the
    // earned break the catalog premise pays for. System stacks keep the
    // published site self-contained with no CDN.
    style: {
      primary: '#1d4ed8',
      background: '#f5f5f3',
      text: '#191919',
      header: '#1d4ed8',
      headingFont: 'system',
      bodyFont: 'system',
      radius: 'square',
    },
    palettes: {
      light: { primary: '#1d4ed8', background: '#f5f5f3', text: '#191919', header: '#1d4ed8' },
      dark: { primary: '#7aa2ff', background: '#101114', text: '#f2f2f0', header: '#7aa2ff' },
    },
    slots: { nav: 'table-row', intro: 'spec-sheet', listing: 'table', caseStudy: 'spec-rail' },
    imageTreatment: 'plain',
  },
  {
    id: 'idesign',
    label: 'iDesign',
    description: 'Centered statements and flat tiles, product-page style. For polished, minimal portfolios.',
    version: 1,
    // Product-page grammar: slim frosted nav, centered statement, work as
    // large flat tiles alternating white, light gray, and black fields,
    // pill actions, quiet gray footer. Ink #1d1d1f on white, accent
    // #0066cc, dark enough that links in the exact primary hold AA on
    // the gray field too; secondary text derives to about #6e6e73.
    // System sans throughout,
    // so the published site stays self-contained with no CDN. The header
    // token is the frosted nav field, near-black in both modes, so the
    // Site Style header field names the bar the user actually sees.
    style: {
      primary: '#0066cc',
      background: '#ffffff',
      text: '#1d1d1f',
      header: '#161617',
      headingFont: 'system',
      bodyFont: 'system',
      radius: 'round',
    },
    palettes: {
      light: { primary: '#0066cc', background: '#ffffff', text: '#1d1d1f', header: '#161617' },
      dark: { primary: '#2997ff', background: '#000000', text: '#f5f5f7', header: '#161617' },
    },
    slots: { nav: 'frosted-slim', intro: 'centered-statement', listing: 'tiles', caseStudy: 'centered-column' },
    imageTreatment: 'plain',
  },
  {
    id: 'darkroom',
    label: 'Darkroom',
    description: 'Full-bleed image grid, text revealed on hover. For photography and image-led work.',
    version: 1,
    // Photography first, usable for anything: quiet intro with the
    // headline in the brand color, then the work as a full-bleed image
    // grid with 2px seams and no card chrome. Hover or keyboard focus
    // darkens a tile with a brand-tinted overlay and reveals the white
    // title and card text; the overlay is derived dark enough that the
    // white text holds AA even over a worst-case bright image. Deep
    // photographic red brand, square corners, system sans throughout.
    style: {
      primary: '#9b2226',
      background: '#fbfaf8',
      text: '#171717',
      header: '#8f1d22',
      headingFont: 'system',
      bodyFont: 'system',
      radius: 'square',
    },
    palettes: {
      light: { primary: '#9b2226', background: '#fbfaf8', text: '#171717', header: '#8f1d22' },
      dark: { primary: '#ff8a7a', background: '#101010', text: '#f4f1ec', header: '#ff9d8a' },
    },
    slots: { nav: 'quiet', intro: 'photo-statement', listing: 'photo-grid', caseStudy: 'photo-bleed' },
    imageTreatment: 'plain',
  },
];

export const presetOf = (id: PresetId): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
export const isPresetId = (v: unknown): v is PresetId =>
  typeof v === 'string' && (PRESET_IDS as readonly string[]).includes(v);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const TOKEN_KEYS = ['primary', 'background', 'text', 'header', 'headingFont', 'bodyFont', 'radius'] as const;

export const isColorMode = (v: unknown): v is ColorMode =>
  typeof v === 'string' && (COLOR_MODES as readonly string[]).includes(v);

/** Which mode a saved look belongs to, when the stash does not say:
 *  a dark page background is dark mode. Colors themselves are kept
 *  either way, so an older save renders exactly as it did. */
function inferMode(background: string): ColorMode {
  return contrastRatio(background, '#000000') < contrastRatio(background, '#ffffff') ? 'dark' : 'light';
}

/** Token values that differ from the preset in this mode, so a stash
 *  stays a record of fiddles, not a copy of the preset. */
function tokensDiffering(id: PresetId, style: SiteStyle, mode: ColorMode = 'light'): DesignTokens {
  const preset = presetOf(id);
  const base = { ...preset.style, ...preset.palettes[mode] };
  const s = resolveStyle(style);
  const kept: DesignTokens = {};
  for (const key of TOKEN_KEYS) {
    if (s[key] !== base[key]) (kept as Record<string, unknown>)[key] = s[key];
  }
  if (s.customFonts) kept.customFonts = s.customFonts;
  return kept;
}

function freshStash(id: PresetId): DesignStash {
  const preset = presetOf(id);
  return {
    presetId: id,
    presetVersion: preset.version,
    mode: 'light',
    tokens: {},
    slots: { ...preset.slots },
    elements: {},
  };
}

/** Clean a stored stash, or null when it is not one this build knows. */
function resolveStash(id: PresetId, input: unknown): DesignStash | null {
  if (!isRecord(input) || input.presetId !== id) return null;
  const preset = presetOf(id);
  const rawTokens = isRecord(input.tokens) ? input.tokens : {};
  const mode = isColorMode(input.mode)
    ? input.mode
    : inferMode(resolveStyle({ ...preset.style, ...rawTokens } as SiteStyle).background);
  const tokens = tokensDiffering(
    id, resolveStyle({ ...preset.style, ...preset.palettes[mode], ...rawTokens } as SiteStyle), mode);
  return {
    presetId: id,
    mode,
    presetVersion: typeof input.presetVersion === 'number' && input.presetVersion >= 1
      ? Math.floor(input.presetVersion) : preset.version,
    tokens,
    slots: { ...preset.slots },
    elements: sanitizeElements(input.elements, preset.imageTreatment),
  };
}

/** The short-lived identity layer (an intermediate Slice 2 build), read only
 *  so projects saved by it fold into the design where it was applied. */
interface LegacyIdentity {
  style: SiteStyle;
}
function legacyIdentity(input: unknown, fallback: SiteStyle): LegacyIdentity | null {
  if (!isRecord(input) || !isRecord(input.colors)) return null;
  return {
    style: resolveStyle({
      primary: input.colors.primary,
      background: input.colors.background,
      text: input.colors.text,
      header: input.colors.header,
      headingFont: input.headingFont,
      bodyFont: input.bodyFont,
      customFonts: input.customFonts,
      radius: fallback.radius,
    } as SiteStyle),
  };
}

/**
 * Bring a project's design state up to date in place. A project with no
 * design state (every save before Slice 2) becomes Classic with its site
 * style folded into the Classic stash tokens, so nothing changes visually
 * on upgrade. A project from the intermediate identity build folds that
 * identity into each design where it was applied, then drops it.
 */
export function ensureDesignState(project: SiteProject): void {
  const raw = project as unknown as Record<string, unknown>;
  const legacy = resolveStyle(project.style);
  const identity = legacyIdentity(raw.identity, legacy);
  const rawDesigns = isRecord(raw.designs) ? raw.designs : {};
  const designs: Partial<Record<PresetId, DesignStash>> = {};
  for (const id of PRESET_IDS) {
    const stash = resolveStash(id, rawDesigns[id]);
    if (stash) designs[id] = stash;
  }
  if (!designs.classic && !isPresetId(project.activeDesignId)) {
    // Pre-Slice-2 save: the whole site style is Classic's look.
    designs.classic = freshStash('classic');
    designs.classic.mode = inferMode(legacy.background);
    designs.classic.tokens = tokensDiffering('classic', legacy, designs.classic.mode);
  }
  project.designs = designs;
  project.activeDesignId = isPresetId(project.activeDesignId) && designs[project.activeDesignId]
    ? project.activeDesignId
    : designs.classic ? 'classic' : (Object.keys(designs)[0] as PresetId);
  if (!designs[project.activeDesignId]) designs[project.activeDesignId] = freshStash(project.activeDesignId);
  if (identity) {
    let folded = false;
    for (const id of PRESET_IDS) {
      const rawStash = rawDesigns[id];
      if (designs[id] && isRecord(rawStash) && rawStash.identityApplied === true) {
        // Identity was applied over this design, so its fonts and colors
        // were the effective ones; they become this design's tokens.
        const effective = resolveStyle({ ...presetOf(id).style, ...designs[id]!.tokens, ...identity.style, radius: designs[id]!.tokens.radius ?? presetOf(id).style.radius });
        designs[id]!.tokens = tokensDiffering(id, effective, designs[id]!.mode ?? 'light');
        folded = true;
      }
    }
    if (!folded && identity.style.customFonts) {
      // Applied nowhere: keep the added-font library in the active design.
      const active = designs[project.activeDesignId]!;
      active.tokens = { ...active.tokens, customFonts: identity.style.customFonts };
    }
    delete raw.identity;
  }
  project.style = resolvedDesign(project).style;
}

export interface DesignChoice {
  id: PresetId;
}

export interface ResolvedDesign {
  preset: Preset;
  stash: DesignStash;
  mode: ColorMode;
  slots: SlotChoices;
  /** Effective style: preset, then that design's stash tokens. */
  style: SiteStyle;
}

/** Resolve a design for rendering without mutating the project. A choice
 *  previews that design before it is committed. */
export function resolvedDesign(project: SiteProject, choice?: DesignChoice): ResolvedDesign {
  const id = choice?.id ?? (isPresetId(project.activeDesignId) ? project.activeDesignId : 'classic');
  const preset = presetOf(id);
  let stash = resolveStash(id, project.designs?.[id]);
  if (!stash) {
    stash = freshStash(id);
    if (id === 'classic' && !project.designs) {
      // Pre-Slice-2 project rendered without migration: its site style is
      // Classic's look, exactly as ensureDesignState would fold it.
      stash.mode = inferMode(resolveStyle(project.style).background);
      stash.tokens = tokensDiffering('classic', resolveStyle(project.style), stash.mode);
    }
  }
  const mode = stash.mode ?? 'light';
  const style = resolveStyle({ ...preset.style, ...preset.palettes[mode], ...stash.tokens });
  return { preset, stash, mode, slots: stash.slots, style };
}

/** Commit a design choice: the old design's stash stays as it was, the new
 *  design shows its preset plus its own stash. Content is untouched. */
export function applyDesignChoice(project: SiteProject, choice: DesignChoice): void {
  ensureDesignState(project);
  if (!project.designs![choice.id]) project.designs![choice.id] = freshStash(choice.id);
  project.activeDesignId = choice.id;
  project.style = resolvedDesign(project).style;
}

/**
 * Record a site-style edit made in the drawer. Fonts, colors, and corners
 * are all tokens of the design on screen, which may be a preview not yet
 * committed; they land in that design's stash either way, and Done or
 * Cancel decides whether the session's edits stand.
 */
export function recordStyleEdit(project: SiteProject, next: SiteStyle, choice?: DesignChoice): void {
  ensureDesignState(project);
  const id = choice?.id ?? (isPresetId(project.activeDesignId) ? project.activeDesignId : 'classic');
  const stash = project.designs![id] ?? freshStash(id);
  stash.tokens = tokensDiffering(id, next, stash.mode ?? 'light');
  project.designs![id] = stash;
  project.style = resolvedDesign(project).style;
}

/** The active design's color mode. */
export function colorModeOf(project: SiteProject): ColorMode {
  return resolvedDesign(project).mode;
}

const COLOR_KEYS = ['primary', 'background', 'text', 'header'] as const;

/**
 * Switch the active design between its Light and Dark palettes. Only
 * colors change: fonts, corners, custom fonts, slots, and element
 * fiddles are untouched. Color fiddles made in the old mode are set
 * aside with it, so the new palette starts exactly as designed (and
 * at its designed contrast); fiddling colors afterward works as
 * before, with warnings that never block.
 */
export function applyColorMode(project: SiteProject, mode: ColorMode): void {
  ensureDesignState(project);
  const id = isPresetId(project.activeDesignId) ? project.activeDesignId : 'classic';
  const stash = project.designs![id] ?? freshStash(id);
  stash.mode = mode;
  for (const key of COLOR_KEYS) delete stash.tokens[key];
  project.designs![id] = stash;
  project.style = resolvedDesign(project).style;
}
