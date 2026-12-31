// Per-element inspector overrides: absolute style fiddles that belong to
// one design's stash, keyed by stable block id. Switching designs resets
// them, switching back restores them. AI revise never touches them (they
// live outside page content), and deleting a block purges its overrides
// from every design. Undo Edits does not reset them; the inspector's own
// reset does. Values are sanitized here, once, so the renderer can emit
// them as inline styles without trusting stored data.
import { canonicalHex, contrastRatio, nearestAaColor } from './style.ts';
import { ensureDesignState, resolvedDesign } from './design.ts';
import type { ElementOverride, ElementOverrideKey, ImageTreatment, SiteProject } from './types.ts';

/** Sane ranges. Tracking keeps the Impeccable floor of -0.04em. */
export const OVERRIDE_RANGES: Partial<Record<ElementOverrideKey, [number, number]>> = {
  fontSize: [10, 96],
  tracking: [-0.04, 0.3],
  leading: [0.9, 2.4],
  spaceBefore: [0, 240],
  spaceAfter: [0, 240],
  paddingTop: [0, 240],
  paddingBottom: [0, 240],
  radius: [0, 64],
  borderWidth: [0, 12],
  captionSize: [10, 32],
};

const NUMERIC = Object.keys(OVERRIDE_RANGES) as ElementOverrideKey[];
const COLORS: ElementOverrideKey[] = ['color', 'background', 'borderColor'];
const ALIGNS = ['left', 'center', 'right'] as const;
const TREATMENTS = ['plain', 'framed', 'field'] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const clamp = (n: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Clean one stored override. Unknown keys and invalid values drop out;
 *  numbers clamp to their sane range. Empty result means no override. */
export function sanitizeOverride(input: unknown, defaultTreatment: ImageTreatment = 'plain'): ElementOverride {
  if (!isRecord(input)) return {};
  const out: ElementOverride = {};
  for (const key of NUMERIC) {
    const v = input[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      (out as Record<string, unknown>)[key] = round2(clamp(v, OVERRIDE_RANGES[key]!));
    }
  }
  for (const key of COLORS) {
    const hex = canonicalHex(input[key]);
    if (hex) (out as Record<string, unknown>)[key] = hex;
  }
  if ((ALIGNS as readonly unknown[]).includes(input.align)) out.align = input.align as ElementOverride['align'];
  if ((ALIGNS as readonly unknown[]).includes(input.captionAlign)) out.captionAlign = input.captionAlign as ElementOverride['captionAlign'];
  if ((TREATMENTS as readonly unknown[]).includes(input.treatment)) out.treatment = input.treatment as ElementOverride['treatment'];
  if (input.bleed === true) out.bleed = true;
  if (typeof input.captionItalic === 'boolean') out.captionItalic = input.captionItalic;
  // A treatment equal to the design's default is not a fiddle. In Gallery
  // (field-backed by default) an explicit plain is a real override and stays.
  if (out.treatment === defaultTreatment) delete out.treatment;
  return out;
}

export const sanitizeElements = (
  input: unknown, defaultTreatment: ImageTreatment = 'plain',
): Record<string, ElementOverride> => {
  if (!isRecord(input)) return {};
  const out: Record<string, ElementOverride> = {};
  for (const [id, v] of Object.entries(input)) {
    const clean = sanitizeOverride(v, defaultTreatment);
    if (Object.keys(clean).length) out[id] = clean;
  }
  return out;
};

/** The active (or previewed) design's override for one element. */
export function elementOverride(project: SiteProject, id: string): ElementOverride {
  return resolvedDesign(project).stash.elements[id] ?? {};
}

/** Set or clear properties on the active design's override for an element.
 *  A property set to undefined resets it to the design's value. Edits
 *  persist immediately, like hand edits; reset is the undo. */
export function setElementOverride(
  project: SiteProject, id: string, patch: Partial<Record<ElementOverrideKey, unknown>>,
): ElementOverride {
  ensureDesignState(project);
  const stash = project.designs![project.activeDesignId!]!;
  const next: Record<string, unknown> = { ...stash.elements[id] };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null || value === '') delete next[key];
    else next[key] = value;
  }
  const clean = sanitizeOverride(next, resolvedDesign(project).preset.imageTreatment);
  if (Object.keys(clean).length) stash.elements[id] = clean;
  else delete stash.elements[id];
  return clean;
}

export const resetElementProperty = (project: SiteProject, id: string, key: ElementOverrideKey): ElementOverride =>
  setElementOverride(project, id, { [key]: undefined });

export function resetElement(project: SiteProject, id: string): void {
  ensureDesignState(project);
  delete project.designs![project.activeDesignId!]!.elements[id];
}

/** Deleting a block deletes its overrides in every design stash. */
export function purgeElementOverrides(project: SiteProject, ids: Iterable<string>): void {
  ensureDesignState(project);
  for (const stash of Object.values(project.designs ?? {})) {
    if (!stash) continue;
    for (const id of ids) delete stash.elements[id];
  }
}

export interface OverrideContrastWarning {
  message: string;
  /** Surface the color was checked against; the chip's hex text paints in it. */
  background: string;
  /** Nearest passing version of the chosen color, offered as a chip. */
  suggestion: string;
  ratio: number;
  floor: number;
}

/** Inline contrast check for a chosen text color. Warns, never blocks:
 *  body text wants 4.5:1, large text 3:1. The suggestion is the nearest
 *  passing color, same hue; clicking its chip is the person's choice. */
export function overrideContrastWarningInfo(
  color: string | undefined, background: string, fontSize?: number,
  mode: 'light' | 'dark' = 'light',
): OverrideContrastWarning | null {
  if (!color) return null;
  const ratio = contrastRatio(color, background);
  const floor = (fontSize ?? 16) >= 24 ? 3 : 4.5;
  if (ratio >= floor) return null;
  return {
    message: `Text contrast is too low against colors in ${mode} mode.`,
    background: canonicalHex(background) ?? background,
    suggestion: nearestAaColor(color, background, floor),
    ratio, floor,
  };
}

export function overrideContrastWarning(
  color: string | undefined, background: string, fontSize?: number,
  mode: 'light' | 'dark' = 'light',
): string | null {
  const warning = overrideContrastWarningInfo(color, background, fontSize, mode);
  return warning ? `${warning.message} Consider ${warning.suggestion}.` : null;
}

// ---------- inline styles for the renderer ----------
// The same strings go to preview and published site. No editing markup.

const px = (n: number) => `${round2(n)}px`;

/** Type fiddles for a text element. `scale` grows the base size for
 *  headings, so one size fiddle keeps the heading/body relationship. */
export function textOverrideStyle(o: ElementOverride, scale = 1): string {
  const parts: string[] = [];
  if (o.fontSize !== undefined) parts.push(`font-size:${px(o.fontSize * scale)}`);
  if (o.tracking !== undefined) parts.push(`letter-spacing:${round2(o.tracking)}em`);
  if (o.leading !== undefined) parts.push(`line-height:${round2(o.leading)}`);
  if (o.align) parts.push(`text-align:${o.align}`);
  if (o.color) parts.push(`color:${o.color}`);
  return parts.join(';');
}

/** Section fiddles for a block wrapper: space, background, padding. */
export function sectionOverrideStyle(o: ElementOverride): string {
  const parts: string[] = [];
  if (o.spaceBefore !== undefined) parts.push(`margin-top:${px(o.spaceBefore)}`);
  if (o.spaceAfter !== undefined) parts.push(`margin-bottom:${px(o.spaceAfter)}`);
  if (o.background) parts.push(`background:${o.background}`);
  if (o.paddingTop !== undefined) parts.push(`padding-top:${px(o.paddingTop)}`);
  if (o.paddingBottom !== undefined) parts.push(`padding-bottom:${px(o.paddingBottom)}`);
  if (o.background || o.bleed) parts.push('padding-left:1.5rem', 'padding-right:1.5rem');
  if (o.radius !== undefined && o.background) parts.push(`border-radius:${px(o.radius)}`);
  return parts.join(';');
}

/** Image fiddles for the img (or placeholder/crop frame) itself. */
export function imageOverrideStyle(o: ElementOverride): string {
  const parts: string[] = [];
  if (o.radius !== undefined) parts.push(`border-radius:${px(o.radius)}`);
  if (o.borderWidth !== undefined) {
    parts.push(o.borderWidth === 0
      ? 'border:none'
      : `border:${px(o.borderWidth)} solid ${o.borderColor ?? '#dee2e6'}`);
  } else if (o.borderColor) {
    parts.push(`border:1px solid ${o.borderColor}`);
  }
  return parts.join(';');
}

/** Treatment for the figure: framed and field-backed sit the image on a
 *  mat. The design names the default (Gallery: field-backed); an override
 *  that differs wins, including an explicit plain over a field default. */
export function figureOverrideStyle(o: ElementOverride, defaultTreatment: ImageTreatment = 'plain'): string {
  const treatment = o.treatment ?? defaultTreatment;
  if (treatment === 'framed') {
    return 'padding:.75rem;background:var(--pc-surface);border:1px solid var(--pc-border)';
  }
  if (treatment === 'field') {
    return 'padding:1.5rem;background:color-mix(in srgb,var(--pc-primary) 14%,var(--pc-paper))';
  }
  return defaultTreatment === 'plain' ? '' : 'padding:0;background:transparent;border:none';
}

export function captionOverrideStyle(o: ElementOverride): string {
  const parts: string[] = [];
  if (o.captionSize !== undefined) parts.push(`font-size:${px(o.captionSize)}`);
  if (o.captionItalic !== undefined) parts.push(`font-style:${o.captionItalic ? 'italic' : 'normal'}`);
  if (o.captionAlign) parts.push(`text-align:${o.captionAlign}`);
  return parts.join(';');
}

export const styleAttr = (style: string): string => (style ? ` style="${style}"` : '');
