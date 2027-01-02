// The small control panel that opens when an image or text block is clicked in Preview, and the
// "Remove this?" confirmation. They live outside the preview iframe (so the style drawer and the
// preview's scaling never hide them) and call back into main.ts to change the page.
import { escapeHtml as esc } from '../core/markdown.ts';
import { vimeoVanityUrl } from '../core/file-video.ts';
import { icon } from '../core/icons.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type CardImageFit, type ElementOverride, type ElementOverrideKey, type HeadingLevel, type ImageTreatment } from '../core/types.ts';
import type { OverrideContrastWarning } from '../core/inspector.ts';

/** A card target names its case study by slug; image and text targets use the block index. */
export type Target = { kind: 'image' | 'text' | 'file' | 'video'; index: number } | { kind: 'card'; slug: string } | { kind: 'head'; field: 'headline' | 'subtitle' | 'lede' };

/** Crop positions for a card image: CSS object-position value, then its plain label. */
export const CARD_POSITIONS: [string, string][] = [
  ['center', 'Center'],
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['left top', 'Top left'],
  ['right top', 'Top right'],
  ['left bottom', 'Bottom left'],
  ['right bottom', 'Bottom right'],
];

export interface PanelModel {
  /** Image id, the text block's heading, or the case study's menu label, for the panel title. */
  name: string;
  text?: { isLede: boolean; headingLevel: HeadingLevel; maxHeadingLevel: 2 | 3 | 4 | 5; bodyStyle: BodyStyle; canMoveUp: boolean; canMoveDown: boolean };
  image?: { caption: string; alt: string; outline: boolean; description: string; hasFile: boolean; isCardImage: boolean; canCardImage: boolean; canMoveUp: boolean; canMoveDown: boolean };
  card?: { fit: CardImageFit; position: string; alt: string; hasFile: boolean; heroId: string };
  file?: { caption: string; hasFile: boolean; fileName: string; meta: string; canMoveUp: boolean; canMoveDown: boolean };
  video?: { caption: string; url: string; hasCover: boolean; coverNote?: string; canMoveUp: boolean; canMoveDown: boolean };
  /** Header field: move within the header row. */
  head?: { canMoveUp: boolean; canMoveDown: boolean };
  /** Hand-edited fields on this block that can be un-edited here. */
  releases?: { path: string; label: string; restorable?: boolean }[];
  /** Per-element style fiddles for the active design (Slice 3 inspector). */
  inspector?: {
    kind: 'text' | 'image' | 'card' | 'head' | 'file' | 'video';
    override: ElementOverride;
    /** Design values shown as placeholders / starting points. */
    defaults: { fontSize: number; color: string; background: string; radius: number; captionSize: number; captionItalic: boolean; treatment: ImageTreatment };
    contrastWarning: OverrideContrastWarning | null;
    designLabel: string;
  };
}

export interface PanelActions {
  model(t: Target): PanelModel | null;
  /** Returns an error message when the value is not allowed (the panel shows it). */
  setField(index: number, field: 'caption' | 'alt' | 'description', value: string): string | undefined;
  /** The panel opened on a target, or closed (null). */
  onOpen(t: Target | null): void;
  setOutline(index: number, on: boolean): void;
  makeCardImage(index: number): void;
  /** Returns an error message when the value is not allowed (the panel shows it). */
  setStyle(index: number, field: 'headingLevel' | 'bodyStyle', value: HeadingLevel | BodyStyle): string | undefined;
  replaceFile(index: number, file: File): Promise<void>;
  removeFile(index: number): void;
  /** Pick/replace a download's file. Returns a plain refusal (too big, could not store) or undefined. */
  replaceDownload(index: number, file: File): Promise<string | undefined>;
  /** Remove the download's file, keep the card frame and caption. */
  removeDownload(index: number): void;
  /** Caption under a file card or video. */
  setMediaCaption(kind: 'file' | 'video', index: number, value: string): void;
  /** Paste a YouTube/Vimeo address. A Vimeo vanity address is looked up
   *  and stored in canonical numeric form, returned as url. The
   *  provider's cover is fetched once and stored locally unless a custom
   *  cover exists; note says plainly when that fetch failed. */
  setVideoUrl(index: number, url: string): Promise<{ error?: string; url?: string; note?: string; hasCover?: boolean }>;
  replaceCover(index: number, file: File): Promise<void>;
  removeCover(index: number): void;
  /** Returns an error message when the block cannot be removed. */
  remove(t: Target): string | undefined;
  /**
   * Move a text block one step up or down. Returns the new block index on
   * success (the panel reopens on the moved block), or an error message.
   */
  move(t: Target, direction: 'up' | 'down'): number | string;
  /** A case study card's crop setting: fit, position, or alt text. */
  setCardField(slug: string, field: 'fit' | 'position' | 'alt', value: string): void;
  /** Un-edit one hand-edited field: release it to the next AI revise. */
  release(t: Target, path: string): void;
  /** Store an image made for the card (the case study page keeps its own image). */
  replaceCardFile(slug: string, file: File): Promise<void>;
  /** Drop the card's own image; the card goes back to using the hero image. */
  removeCardFile(slug: string): void;
  /** Put keyboard focus back on the block that was open. */
  restoreFocus(t: Target): void;
  /** Where the inspector lives: the left panel, replacing its controls.
   *  Returning null falls back to a floating panel. */
  mount(): HTMLElement | null;
  /** Set one inspector property (undefined resets it). Live + persisted. */
  setOverride(t: Target, key: ElementOverrideKey, value: unknown): string | undefined;
  /** Reset one property, or every fiddle on the element when key is omitted. */
  resetOverride(t: Target, key?: ElementOverrideKey): void;
}

const FOCUSABLE = 'button, input, textarea, select, [href]';

/** Short warning plus a clickable highlight chip: the nearest passing
 *  color as the background, its hex in the surface color it was
 *  checked against. */
function contrastWarningHtml(warning: OverrideContrastWarning | null | undefined): string {
  if (!warning) return '';
  return `${icon('triangleAlert')}<span>${esc(warning.message)} Consider <span class="contrast-try"><button type="button" class="contrast-chip" style="background:${warning.suggestion};color:${warning.background}" data-insp-suggestion="${warning.suggestion}" data-testid="insp-suggestion" aria-label="Use ${warning.suggestion} instead">${warning.suggestion}</button>.</span></span>`;
}

export function createPanel(actions: PanelActions) {
  const layer = document.createElement('div');
  layer.id = 'pc-layer';
  let open: Target | null = null;
  let confirming: Target | null = null;

  const panelEl = () => layer.querySelector<HTMLElement>('[data-testid=image-panel]');
  const modalEl = () => layer.querySelector<HTMLElement>('[data-testid=confirm-remove]');

  function imageSource(m: NonNullable<PanelModel['image']>): string {
    return `
      <div class="pcp-field" data-testid="panel-source"><span class="pcp-label">Image file</span>
        <div class="pcp-choices pcp-actions">
          <label class="file-btn" title="${m.hasFile ? 'Replace the image file, keep the frame, caption and alt text' : 'Choose an image file for this frame'}"><input type="file" accept="image/*" data-testid="panel-file" aria-label="${m.hasFile ? 'Replace' : 'Add'}"><span aria-hidden="true">${m.hasFile ? 'Replace' : 'Add'}</span></label>
          <button type="button" class="ghost small" data-pcp-remove-file data-testid="panel-remove-file" title="Remove the image, keep the frame"${m.hasFile ? '' : ' disabled'}>Remove</button>
          <button type="button" class="danger small" data-pcp-remove data-testid="panel-remove" title="Delete the frame and the image">Delete</button>
        </div>
      </div>`;
  }

  function imageBody(m: NonNullable<PanelModel['image']>): string {
    return `
      <label class="pcp-field"><span class="pcp-label">Caption <small>(optional)</small></span>
        <input data-pcp-field="caption" data-testid="panel-caption" value="${esc(m.caption)}" placeholder="A short line under the image">
        <small class="pcp-err" data-err-for="caption" role="alert"></small></label>
      <label class="pcp-field"><span class="pcp-label">Alt text</span>
        <input data-pcp-field="alt" data-testid="panel-alt" value="${esc(m.alt)}">
        <small class="pcp-hint">Say what is in the picture in one short sentence. People using screen readers hear it, and search engines read it.</small>
        <small class="pcp-err" data-err-for="alt" role="alert"></small></label>
      <label class="check"><input type="checkbox" data-pcp-outline data-testid="panel-outline"${m.outline ? ' checked' : ''}> Thin gray outline</label>
      <div class="pcp-choices">
        ${m.canCardImage ? `<button type="button" class="ghost small" data-pcp-card-image data-testid="panel-make-card-image"${m.isCardImage ? ' disabled aria-pressed="true"' : ''}>${m.isCardImage ? 'On home card' : 'Use on home card'}</button>` : ''}
      </div>
      <section aria-label="Move">
        <h3 class="pcp-sub">Move</h3>
        <div class="pcp-choices">
          <button type="button" class="ghost small" data-pcp-move="up" data-testid="panel-move-up" aria-label="Move this image up"${m.canMoveUp ? '' : ' disabled'}>Move up</button>
          <button type="button" class="ghost small" data-pcp-move="down" data-testid="panel-move-down" aria-label="Move this image down"${m.canMoveDown ? '' : ' disabled'}>Move down</button>
        </div>
      </section>
      <label class="pcp-field"><span class="pcp-label">Notes <small>(not shown on the page)</small></span>
        <textarea rows="2" data-pcp-field="description" data-testid="panel-description">${esc(m.description)}</textarea></label>
      `;
  }

  function cardSource(m: NonNullable<PanelModel['card']>): string {
    return `
      <div class="pcp-field" data-testid="panel-source"><span class="pcp-label">${m.hasFile ? 'Card image' : 'Add a card image'}</span>
        <label class="file-btn" title="Replace the card image file"><input type="file" accept="image/*" data-testid="panel-card-file" aria-label="${m.hasFile ? 'Replace' : 'Add'}"><span aria-hidden="true">${m.hasFile ? 'Replace' : 'Add'}</span></label>
        <small class="pcp-hint">An image made for the card, cropped square. The case study page keeps its own image.</small></div>`;
  }

  function cardBody(m: NonNullable<PanelModel['card']>): string {
    const fitOpt = (v: string, label: string) => `<option value="${v}"${m.fit === v ? ' selected' : ''}>${label}</option>`;
    const posOpt = ([v, label]: [string, string]) => `<option value="${v}"${m.position === v ? ' selected' : ''}>${label}</option>`;
    return `
      <label class="pcp-field"><span class="pcp-label">Crop</span>
        <select data-pcp-card="fit" data-testid="panel-card-fit" aria-label="How the card image is cropped">${fitOpt('cover', 'Crop to fill the square')}${fitOpt('contain', 'Show the whole image')}</select></label>
      <label class="pcp-field"><span class="pcp-label">Crop position</span>
        <select data-pcp-card="position" data-testid="panel-card-position" aria-label="Which part of the card image stays in the square">${CARD_POSITIONS.map(posOpt).join('')}</select>
        <small class="pcp-hint">Where the square crops from. Top keeps heads in a tall image; Center is the safe default.</small></label>
      <label class="pcp-field"><span class="pcp-label">Alt text for the card image</span>
        <input data-pcp-card="alt" data-testid="panel-card-alt" value="${esc(m.alt)}" aria-label="Alt text for the card image">
        <small class="pcp-hint">Only used when the card has its own image; otherwise the ${esc(m.heroId)} image's alt text is used.</small></label>
      ${m.hasFile ? `
      <button type="button" class="ghost small" data-pcp-remove-card data-testid="panel-card-remove" title="Remove the card image; the card goes back to the page image">Remove</button>
      <small class="pcp-hint">The card goes back to using the ${esc(m.heroId)} image.</small>` : ''}`;
  }

  const moveSection = (what: string, canUp: boolean, canDown: boolean) => `
      <section aria-label="Move">
        <h3 class="pcp-sub">Move</h3>
        <div class="pcp-choices">
          <button type="button" class="ghost small" data-pcp-move="up" data-testid="panel-move-up" aria-label="Move this ${what} up"${canUp ? '' : ' disabled'}>Move up</button>
          <button type="button" class="ghost small" data-pcp-move="down" data-testid="panel-move-down" aria-label="Move this ${what} down"${canDown ? '' : ' disabled'}>Move down</button>
        </div>
      </section>`;

  function fileSource(m: NonNullable<PanelModel['file']>): string {
    return `
      <div class="pcp-field" data-testid="panel-source"><span class="pcp-label">Download file</span>
        <div class="pcp-choices pcp-actions">
          <label class="file-btn" title="${m.hasFile ? 'Replace the file, keep the card and caption' : 'Choose the file visitors will download'}"><input type="file" data-testid="panel-download-file" aria-label="${m.hasFile ? 'Replace' : 'Add'}"><span aria-hidden="true">${m.hasFile ? 'Replace' : 'Add'}</span></label>
          <button type="button" class="ghost small" data-pcp-remove-download data-testid="panel-remove-download" title="Remove the file, keep the card"${m.hasFile ? '' : ' disabled'}>Remove</button>
          <button type="button" class="danger small" data-pcp-remove data-testid="panel-remove" title="Delete the card and the file">Delete</button>
        </div>
        <small class="pcp-hint">${m.hasFile ? `${esc(m.fileName)} · ${esc(m.meta)}. ` : ''}Up to 10 MB. The file is stored in this browser and copied into the published site.</small>
        <small class="pcp-err" data-err-for="download" role="alert"></small>
      </div>`;
  }

  function fileBody(m: NonNullable<PanelModel['file']>): string {
    return `
      <label class="pcp-field"><span class="pcp-label">Caption <small>(optional)</small></span>
        <input data-pcp-media-caption="file" data-testid="panel-file-caption" value="${esc(m.caption)}" placeholder="A short line under the card"></label>
      ${moveSection('file download', m.canMoveUp, m.canMoveDown)}`;
  }

  function videoSource(m: NonNullable<PanelModel['video']>): string {
    return `
      <div data-testid="panel-source">
      <label class="pcp-field"><span class="pcp-label">YouTube or Vimeo address</span>
        <input data-pcp-video-url data-testid="panel-video-url" value="${esc(m.url)}" placeholder="https://www.youtube.com/watch?v=…" inputmode="url">
        <small class="pcp-hint">Visitors see the cover and a play button. Nothing loads from YouTube or Vimeo until they press play.</small>
        <small class="pcp-hint" data-video-url-status role="status"></small>
        <small class="pcp-err" data-err-for="video-url" role="alert"></small></label>
      <div class="pcp-field"><span class="pcp-label">Cover image <small>(optional)</small></span>
        <div class="pcp-choices pcp-actions">
          <label class="file-btn" title="${m.hasCover ? 'Replace the cover image' : 'Choose a cover image'}"><input type="file" accept="image/*" data-testid="panel-video-cover" aria-label="${m.hasCover ? 'Replace cover' : 'Add cover'}"><span aria-hidden="true">${m.hasCover ? 'Replace' : 'Add'}</span></label>
          <button type="button" class="ghost small" data-pcp-remove-cover data-testid="panel-remove-cover" title="Remove the cover; a plain field shows instead"${m.hasCover ? '' : ' disabled'}>Remove</button>
          <button type="button" class="danger small" data-pcp-remove data-testid="panel-remove" title="Delete this video block">Delete</button>
        </div>
        ${m.coverNote ? `<small class="pcp-hint" data-testid="panel-video-cover-note" role="status">${esc(m.coverNote)}</small>` : ''}
        <small class="pcp-hint">Adding an address fetches the provider's cover once and stores it here, so visitors load nothing from YouTube or Vimeo until they press play. Replace it with your own, or remove it and a plain field shows instead.</small></div>
      </div>`;
  }

  function videoBody(m: NonNullable<PanelModel['video']>): string {
    return `
      <label class="pcp-field"><span class="pcp-label">Caption <small>(optional)</small></span>
        <input data-pcp-media-caption="video" data-testid="panel-video-caption" value="${esc(m.caption)}" placeholder="A short line under the video"></label>
      ${moveSection('video', m.canMoveUp, m.canMoveDown)}`;
  }

  const BODY_LABELS: Record<BodyStyle, string> = { none: 'Hide', normal: 'Normal', lead: 'Lead (larger)', small: 'Small' };

  function textBody(m: NonNullable<PanelModel['text']>): string {
    const radio = (field: string, value: string, label: string, checked: boolean, disabled = false) =>
      `<label class="check"><input type="radio" name="pcp-${field}" value="${value}" data-pcp-style="${field}" data-testid="panel-${field}-${value}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}> ${label}</label>`;
    const level = !m.isLede ? `
      <fieldset class="pcp-field"><legend class="pcp-label">Heading level</legend>
        <div class="pcp-choices">${radio('headingLevel', 'none', 'Hide', m.headingLevel === 'none')}${HEADING_LEVELS.map((l) => radio('headingLevel', String(l), `H${l}`, l === m.headingLevel, l !== 5 && l > m.maxHeadingLevel)).join('')}</div>
        </fieldset>` : '';
    return `
      <section aria-label="Style">
        <h3 class="pcp-sub">Style</h3>${level}
        <fieldset class="pcp-field"><legend class="pcp-label">Body text</legend>
          <div class="pcp-choices">${BODY_STYLES.map((s) => radio('bodyStyle', s, BODY_LABELS[s], s === m.bodyStyle)).join('')}</div>
          </fieldset>
        <small class="pcp-err" data-err-for="style" role="alert"></small>
      </section>
      <section aria-label="Move">
        <h3 class="pcp-sub">Move</h3>
        <div class="pcp-choices">
          <button type="button" class="ghost" data-pcp-move="up" data-testid="panel-move-up" aria-label="Move this block up"${m.canMoveUp ? '' : ' disabled'}>Move up</button>
          <button type="button" class="ghost" data-pcp-move="down" data-testid="panel-move-down" aria-label="Move this block down"${m.canMoveDown ? '' : ' disabled'}>Move down</button>
        </div>
        <small class="pcp-hint">Images placed under this heading move too.</small>
        <small class="pcp-err" data-err-for="move" role="alert"></small>
      </section>
      <button type="button" class="danger small" data-pcp-remove data-testid="panel-remove" title="Delete this text block">Delete</button>`;
  }


  // ---------- Slice 3 inspector: per-element fiddles, grouped ----------
  type NumSpec = { key: ElementOverrideKey; label: string; unit: string; step: number; def: number };
  function numRow(o: ElementOverride, spec: NumSpec): string {
    const v = o[spec.key] as number | undefined;
    const fiddled = v !== undefined;
    return `<div class="insp-row${fiddled ? ' insp-fiddled' : ''}" data-insp-row="${spec.key}">
      <label class="insp-label" for="insp-${spec.key}">${spec.label}<span class="insp-dot" title="Changed from the design" aria-label="changed"></span></label>
      <span class="insp-num">
        <button type="button" class="ghost small" data-insp-step="${spec.key}" data-delta="${-spec.step}" aria-label="Decrease ${spec.label}">−</button>
        <input id="insp-${spec.key}" type="number" inputmode="decimal" step="${spec.step}" data-insp-key="${spec.key}" data-testid="insp-${spec.key}" value="${fiddled ? v : ''}" placeholder="${spec.def}" aria-label="${spec.label} in ${spec.unit}">
        <span class="insp-unit">${spec.unit}</span>
        <button type="button" class="ghost small" data-insp-step="${spec.key}" data-delta="${spec.step}" aria-label="Increase ${spec.label}">+</button>
        <button type="button" class="ghost small insp-reset" data-insp-reset="${spec.key}" data-testid="insp-reset-${spec.key}" aria-label="Reset ${spec.label} to the design value" title="Reset to the design value"${fiddled ? '' : ' disabled'}>Reset</button>
      </span></div>`;
  }
  function colorRow(o: ElementOverride, key: ElementOverrideKey, label: string, def: string): string {
    const v = o[key] as string | undefined;
    const fiddled = v !== undefined;
    return `<div class="insp-row${fiddled ? ' insp-fiddled' : ''}" data-insp-row="${key}">
      <label class="insp-label" for="insp-${key}">${label}<span class="insp-dot" title="Changed from the design" aria-label="changed"></span></label>
      <span class="insp-num">
        <input id="insp-${key}" type="color" data-insp-key="${key}" data-testid="insp-${key}" value="${v ?? def}" aria-label="${label}">
        <span class="insp-hex">${v ?? `${def} (design)`}</span>
        <button type="button" class="ghost small insp-reset" data-insp-reset="${key}" data-testid="insp-reset-${key}" aria-label="Reset ${label} to the design value" title="Reset to the design value"${fiddled ? '' : ' disabled'}>Reset</button>
      </span></div>`;
  }
  function alignRow(o: ElementOverride, key: 'align' | 'captionAlign', label: string): string {
    const v = o[key];
    const btn = (val: string, text: string) =>
      `<button type="button" class="ghost small" data-insp-align="${key}" data-value="${val}" data-testid="insp-${key}-${val}" aria-pressed="${v === val}">${text}</button>`;
    return `<div class="insp-row${v ? ' insp-fiddled' : ''}" data-insp-row="${key}">
      <span class="insp-label">${label}<span class="insp-dot" title="Changed from the design" aria-label="changed"></span></span>
      <span class="insp-num insp-seg" role="group" aria-label="${label}">${btn('left', 'Left')}${btn('center', 'Center')}${btn('right', 'Right')}
        <button type="button" class="ghost small insp-reset" data-insp-reset="${key}" data-testid="insp-reset-${key}" aria-label="Reset ${label} to the design value" title="Reset to the design value"${v ? '' : ' disabled'}>Reset</button>
      </span></div>`;
  }
  function checkRow(o: ElementOverride, key: 'bleed' | 'captionItalic', label: string, def: boolean): string {
    const v = o[key];
    const fiddled = v !== undefined;
    return `<div class="insp-row${fiddled ? ' insp-fiddled' : ''}" data-insp-row="${key}">
      <label class="check insp-label"><input type="checkbox" data-insp-key="${key}" data-testid="insp-${key}"${(v ?? def) ? ' checked' : ''}> ${label}<span class="insp-dot" title="Changed from the design" aria-label="changed"></span></label>
      <span class="insp-num"><button type="button" class="ghost small insp-reset" data-insp-reset="${key}" data-testid="insp-reset-${key}" aria-label="Reset ${label} to the design value" title="Reset to the design value"${fiddled ? '' : ' disabled'}>Reset</button></span></div>`;
  }
  function inspectorBody(m: PanelModel): string {
    const ins = m.inspector;
    if (!ins) return '';
    const o = ins.override;
    const d = ins.defaults;
    const any = Object.keys(o).length > 0;
    const group = (title: string, rows: string) => rows ? `<section aria-label="${title}"><h3 class="pcp-sub">${title}</h3>${rows}</section>` : '';
    let type = '', space = '', color = '', shape = '';
    if (ins.kind === 'text' || ins.kind === 'head' || ins.kind === 'card') {
      type = numRow(o, { key: 'fontSize', label: 'Text size', unit: 'px', step: 1, def: d.fontSize })
        + numRow(o, { key: 'tracking', label: 'Tracking', unit: 'em', step: 0.01, def: 0 })
        + numRow(o, { key: 'leading', label: 'Leading', unit: '×', step: 0.05, def: 1.65 })
        + alignRow(o, 'align', 'Alignment');
      color = colorRow(o, 'color', 'Text color', d.color)
        + `<small class="insp-warn" data-insp-warn role="alert">${contrastWarningHtml(ins.contrastWarning)}</small>`;
    }
    if (ins.kind === 'text' || ins.kind === 'head' || ins.kind === 'image' || ins.kind === 'card' || ins.kind === 'file' || ins.kind === 'video') {
      space = numRow(o, { key: 'spaceBefore', label: 'Space before', unit: 'px', step: 4, def: 0 })
        + numRow(o, { key: 'spaceAfter', label: 'Space after', unit: 'px', step: 4, def: 0 });
    }
    if (ins.kind === 'text' || ins.kind === 'head' || ins.kind === 'card') {
      space += numRow(o, { key: 'paddingTop', label: 'Padding top', unit: 'px', step: 4, def: 0 })
        + numRow(o, { key: 'paddingBottom', label: 'Padding bottom', unit: 'px', step: 4, def: 0 })
        + checkRow(o, 'bleed', 'Bleed background full width', false);
      color += colorRow(o, 'background', 'Background', d.background);
      shape = numRow(o, { key: 'radius', label: 'Corner radius', unit: 'px', step: 2, def: d.radius });
    }
    if (ins.kind === 'image' || ins.kind === 'file' || ins.kind === 'video') {
      shape = numRow(o, { key: 'radius', label: 'Corner radius', unit: 'px', step: 2, def: d.radius })
        + numRow(o, { key: 'borderWidth', label: 'Border width', unit: 'px', step: 1, def: 0 })
        + colorRow(o, 'borderColor', 'Border color', '#dee2e6')
        + (ins.kind === 'image' ? `<fieldset class="pcp-field${o.treatment ? ' insp-fiddled' : ''}" data-insp-row="treatment"><legend class="pcp-label">Treatment<span class="insp-dot" title="Changed from the design" aria-label="changed"></span></legend>
            <div class="pcp-choices">${(['plain', 'framed', 'field'] as const).map((v) =>
              `<label class="check"><input type="radio" name="insp-treatment" value="${v}" data-insp-key="treatment" data-testid="insp-treatment-${v}"${(o.treatment ?? d.treatment) === v ? ' checked' : ''}> ${v === 'field' ? 'Field-backed' : v[0].toUpperCase() + v.slice(1)}</label>`).join('')}
            <button type="button" class="ghost small insp-reset" data-insp-reset="treatment" data-testid="insp-reset-treatment" aria-label="Reset treatment to the design value" title="Reset to the design value"${o.treatment ? '' : ' disabled'}>Reset</button></div></fieldset>` : '')
        + group('Caption', numRow(o, { key: 'captionSize', label: 'Caption size', unit: 'px', step: 1, def: d.captionSize })
          + checkRow(o, 'captionItalic', 'Caption italic', d.captionItalic)
          + alignRow(o, 'captionAlign', 'Caption alignment'));
    }
    return `<section aria-label="Style inspector" data-testid="inspector">
      <div class="insp-head"><h3 class="pcp-sub">Style</h3>
        <button type="button" class="ghost small" data-insp-reset-all data-testid="insp-reset-all"${any ? '' : ' disabled'}>Reset all</button></div>
      <small class="pcp-hint">Changes apply at once and belong to ${esc(ins.designLabel)}. Switching designs sets them aside; switching back brings them back.</small>
      ${group('Type', type)}${group('Space', space)}${group('Color', color)}${group('Shape', shape)}
      <small class="pcp-err" data-insp-err role="alert"></small>
    </section>`;
  }

  function releaseBody(m: PanelModel): string {
    if (!m.releases?.length) return '';
    return `
      <section aria-label="Undo edits">
        <div class="pcp-choices"><button type="button" class="ghost small" data-pcp-release="${esc(m.releases.map((r) => r.path).join(','))}" data-testid="panel-release">Undo Edits</button>
        <small class="pcp-hint">${m.releases.some((r) => r.restorable) ? 'Revert to AI text' : 'Let AI revise this again'}</small></div>
      </section>`;
  }

  function show(t: Target): void {
    const m = actions.model(t);
    if (!m) { close(false); return; }
    open = t;
    layer.querySelector('.pcp-wrap')?.remove();
    const title = t.kind === 'card' ? `Card: ${m.name}` : t.kind === 'image' ? `Image: ${m.name}`
      : t.kind === 'file' ? `File: ${m.name}` : t.kind === 'video' ? `Video: ${m.name}`
      : t.kind === 'head' ? m.name : `Text block: ${m.name}`;
    const options = t.kind === 'head' ? `<section aria-label="Options"><h3 class="pcp-sub">Options</h3>
      <section aria-label="Move"><h3 class="pcp-sub">Move</h3>
        <div class="pcp-choices">
          <button type="button" class="ghost" data-pcp-move="up" data-testid="panel-move-up" aria-label="Move this header text earlier"${m.head?.canMoveUp ? '' : ' disabled'}>Move up</button>
          <button type="button" class="ghost" data-pcp-move="down" data-testid="panel-move-down" aria-label="Move this header text later"${m.head?.canMoveDown ? '' : ' disabled'}>Move down</button>
        </div>
        <small class="pcp-hint">Moves within the header. Width is on the block in the preview.</small>
        <small class="pcp-err" data-err-for="move" role="alert"></small>
      </section></section>`
      : `<section aria-label="Options"><h3 class="pcp-sub">Options</h3>${t.kind === 'card' && m.card ? cardBody(m.card)
        : t.kind === 'image' && m.image ? imageBody(m.image)
        : t.kind === 'file' && m.file ? fileBody(m.file)
        : t.kind === 'video' && m.video ? videoBody(m.video) : textBody(m.text!)}</section>`;
    // Media source first: the file or address a new block needs sits at
    // the top of the sidebar, above the style inspector.
    const source = t.kind === 'card' && m.card ? cardSource(m.card)
      : t.kind === 'image' && m.image ? imageSource(m.image)
      : t.kind === 'file' && m.file ? fileSource(m.file)
      : t.kind === 'video' && m.video ? videoSource(m.video) : '';
    const body = source + inspectorBody(m) + options + releaseBody(m);
    const wrap = document.createElement('div');
    wrap.className = 'pcp-wrap';
    wrap.innerHTML = `
      <aside class="pcp" role="dialog" aria-labelledby="pcp-title" tabindex="-1" data-testid="image-panel">
        <div class="pcp-head dlg-head">
          <button type="button" class="ghost small" data-pcp-close data-testid="panel-back" aria-label="Back to page controls">← Back</button>
          <h2 id="pcp-title">${esc(title)}</h2>
          <button type="button" class="ghost small" data-pcp-close aria-label="Close" data-testid="panel-close">${icon('x')}</button></div>
        <div class="dlg-body">${body}</div>
      </aside>`;
    layer.prepend(wrap);
    const mount = actions.mount();
    (mount ?? document.body).appendChild(layer);
    actions.onOpen(t);
    // The media source (Add/Replace, download file, video address, card
    // image) is the first thing in the panel body for every media kind;
    // open at the top so it is the first thing seen, not wherever a
    // previous panel or a focus scroll left the body. Focus must not
    // scroll the body away from that top either (iPhone especially).
    const bodyEl = layer.querySelector<HTMLElement>('.dlg-body');
    if (bodyEl) bodyEl.scrollTop = 0;
    panelEl()!.focus({ preventScroll: true });
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function close(restore: boolean): void {
    const t = open;
    open = null;
    confirming = null;
    layer.replaceChildren();
    layer.remove();
    actions.onOpen(null);
    if (restore && t) actions.restoreFocus(t);
  }

  function askRemove(): void {
    if (!open) return;
    confirming = open;
    const m = actions.model(open);
    const what = open.kind === 'image' ? 'image' : open.kind === 'file' ? 'file download'
      : open.kind === 'video' ? 'video' : 'text block';
    const note = open.kind === 'image'
      ? 'It comes off the page, the downloaded site and Page settings.'
      : open.kind === 'file'
        ? 'The card and the file come off the page and the downloaded site.'
        : open.kind === 'video'
          ? 'The video and its cover come off the page and the downloaded site.'
          : 'The text comes off the page and the downloaded site. Images next to it stay.';
    const el = document.createElement('div');
    el.className = 'pcm-backdrop';
    el.innerHTML = `
      <div class="pcm" role="alertdialog" aria-modal="true" aria-labelledby="pcm-title" aria-describedby="pcm-text" data-testid="confirm-remove">
        <div class="dlg-head"><h2 id="pcm-title">Delete this ${what}?</h2></div>
        <div class="dlg-body"><p id="pcm-text">${m ? `<strong>${esc(m.name)}</strong><br>` : ''}${note} You can't undo this.</p></div>
        <div class="dlg-foot"><button type="button" class="ghost" data-pcm-cancel data-testid="confirm-cancel">Cancel</button>
          <button type="button" class="danger solid" data-pcm-ok data-testid="confirm-ok">Delete</button></div>
      </div>`;
    layer.appendChild(el);
    el.querySelector<HTMLElement>('[data-pcm-cancel]')!.focus();
  }

  function cancelRemove(): void {
    confirming = null;
    layer.querySelector('.pcm-backdrop')?.remove();
    layer.querySelector<HTMLElement>('[data-pcp-remove]')?.focus();
  }

  function confirmRemove(): void {
    const t = confirming;
    if (!t) return;
    const err = actions.remove(t);
    if (err) {
      cancelRemove();
      const out = layer.querySelector<HTMLElement>('.pcp-hint');
      if (out) out.textContent = err;
      return;
    }
    close(false);
  }

  /** Escape closes the confirmation first, then the panel. Returns true when it did something. */
  function onEscape(): boolean {
    if (confirming) { cancelRemove(); return true; }
    if (open) { close(true); return true; }
    return false;
  }

  document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); onEscape(); return; }
    if (e.key === 'Tab' && confirming) {
      const items = [...modalEl()!.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at === items.length - 1 ? 0 : at + 1);
      e.preventDefault();
      items[next].focus();
    }
  });

  // The inspector replaces the left panel, so it stays until Back, Escape,
  // another selection, or a click on empty preview space (handled there).

  const inspError = (msg: string) => {
    const out = layer.querySelector<HTMLElement>('[data-insp-err]');
    if (out) out.textContent = msg;
  };
  const refreshInspRow = (key: string) => {
    if (!open) return;
    const m = actions.model(open);
    const row = layer.querySelector<HTMLElement>(`[data-insp-row="${key}"]`);
    const fiddled = !!m?.inspector && (m.inspector.override as Record<string, unknown>)[key] !== undefined;
    row?.classList.toggle('insp-fiddled', fiddled);
    const reset = layer.querySelector<HTMLButtonElement>(`[data-insp-reset="${key}"]`);
    if (reset) reset.disabled = !fiddled;
    const all = layer.querySelector<HTMLButtonElement>('[data-insp-reset-all]');
    if (all) all.disabled = !m?.inspector || !Object.keys(m.inspector.override).length;
    const warn = layer.querySelector<HTMLElement>('[data-insp-warn]');
    if (warn) {
      // Same mid-click guard as the style drawer: do not replace an
      // unchanged suggestion chip while it is being clicked.
      const w = m?.inspector?.contrastWarning;
      const signature = w ? `${w.message}|${w.suggestion}` : '';
      if (warn.dataset.warningSignature !== signature) {
        warn.dataset.warningSignature = signature;
        warn.innerHTML = contrastWarningHtml(w);
      }
    }
    const hex = row?.querySelector<HTMLElement>('.insp-hex');
    if (hex && m?.inspector) {
      const v = (m.inspector.override as Record<string, unknown>)[key];
      hex.textContent = typeof v === 'string' ? v : 'design';
    }
  };
  layer.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (open && b.hasAttribute('data-insp-suggestion')) {
      const err = actions.setOverride(open, 'color', b.dataset.inspSuggestion);
      if (err) { inspError(err); return; }
      inspError('');
      const input = layer.querySelector<HTMLInputElement>('[data-insp-key="color"]');
      if (input && b.dataset.inspSuggestion) input.value = b.dataset.inspSuggestion;
      refreshInspRow('color');
      input?.focus();
      return;
    }
    if (open && b.hasAttribute('data-insp-step')) {
      const key = b.dataset.inspStep as ElementOverrideKey;
      const input = layer.querySelector<HTMLInputElement>(`[data-insp-key="${key}"]`);
      const base = input?.value ? Number(input.value) : Number(input?.placeholder || 0);
      const next = Math.round((base + Number(b.dataset.delta)) * 100) / 100;
      const err = actions.setOverride(open, key, next);
      if (err) { inspError(err); return; }
      inspError('');
      const m = actions.model(open);
      if (input && m?.inspector) input.value = String((m.inspector.override as Record<string, unknown>)[key] ?? '');
      refreshInspRow(key);
      input?.focus();
      return;
    }
    if (open && b.hasAttribute('data-insp-align')) {
      const key = b.dataset.inspAlign as ElementOverrideKey;
      const err = actions.setOverride(open, key, b.dataset.value);
      if (err) { inspError(err); return; }
      inspError('');
      layer.querySelectorAll(`[data-insp-align="${key}"]`).forEach((x) =>
        x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.value === b.dataset.value)));
      refreshInspRow(key);
      return;
    }
    if (open && b.hasAttribute('data-insp-reset')) {
      const key = b.dataset.inspReset as ElementOverrideKey;
      actions.resetOverride(open, key);
      show(open);
      layer.querySelector<HTMLElement>(`[data-insp-key="${key}"], [data-insp-align="${key}"]`)?.focus();
      return;
    }
    if (open && b.hasAttribute('data-insp-reset-all')) {
      actions.resetOverride(open);
      show(open);
      layer.querySelector<HTMLElement>('[data-testid=panel-back]')?.focus();
      return;
    }
    if (b.hasAttribute('data-pcp-close')) close(true);
    else if (b.hasAttribute('data-pcp-remove-file')) {
      if (open?.kind === 'image') { actions.removeFile(open.index); show(open); }
    }
    else if (b.hasAttribute('data-pcp-remove-download')) {
      if (open?.kind === 'file') { actions.removeDownload(open.index); show(open); }
    }
    else if (b.hasAttribute('data-pcp-remove-cover')) {
      if (open?.kind === 'video') { actions.removeCover(open.index); show(open); }
    }
    else if (b.hasAttribute('data-pcp-remove')) askRemove();
    else if (b.hasAttribute('data-pcp-move')) {
      if (!open || open.kind === 'card') return;
      const direction = b.dataset.pcpMove === 'up' ? 'up' : 'down';
      const res = actions.move(open, direction);
      if (typeof res === 'string') {
        const out = layer.querySelector<HTMLElement>('[data-err-for="move"]');
        if (out) out.textContent = res;
        return;
      }
      show(open.kind === 'head' ? open : { kind: open.kind, index: res } as Target);
    }
    else if (b.hasAttribute('data-pcp-card-image')) {
      if (open?.kind === 'image') { actions.makeCardImage(open.index); show(open); }
    }
    else if (b.hasAttribute('data-pcp-release')) {
      if (open) { for (const path of b.dataset.pcpRelease!.split(',')) actions.release(open, path); show(open); }
    }
    else if (b.hasAttribute('data-pcp-remove-card')) {
      // Dropping the card's own image is not destructive: the card falls back to the hero image.
      if (open?.kind === 'card') { actions.removeCardFile(open.slug); show(open); }
    }
    else if (b.hasAttribute('data-pcm-cancel')) cancelRemove();
    else if (b.hasAttribute('data-pcm-ok')) confirmRemove();
  });
  layer.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).classList.contains('pcm-backdrop')) { e.preventDefault(); cancelRemove(); }
  });
  // Clicking outside the inspector (stage, top bar) closes it, like
  // empty preview space. The drawer toggle is excluded: hiding the
  // drawer hides the inspector with it, selection intact.
  document.addEventListener('pointerdown', (e) => {
    if (!open) return;
    const t = e.target as Element;
    if (layer.contains(t) || t.closest('[data-testid=drawer-toggle]')) return;
    close(true);
  });
  layer.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!open) return;
    if ((el as HTMLInputElement).dataset?.inspKey) {
      const input = el as HTMLInputElement;
      const key = input.dataset.inspKey as ElementOverrideKey;
      if (input.type === 'checkbox' || input.type === 'radio') return; // change handles these
      const value = input.type === 'color' ? input.value
        : input.value.trim() === '' ? undefined : Number(input.value);
      if (typeof value === 'number' && !Number.isFinite(value)) {
        inspError('That is not a number. The design value still applies.');
        return;
      }
      const err = actions.setOverride(open, key, value);
      inspError(err ?? '');
      if (!err) refreshInspRow(key);
      return;
    }
    if (el.dataset.pcpCard === 'alt' && open.kind === 'card') {
      actions.setCardField(open.slug, 'alt', el.value);
      return;
    }
    if (el.dataset.pcpMediaCaption && (open.kind === 'file' || open.kind === 'video')) {
      actions.setMediaCaption(open.kind, open.index, el.value);
      return;
    }
    if (!el.dataset.pcpField || open.kind !== 'image') return;
    const err = actions.setField(open.index, el.dataset.pcpField as 'alt', el.value);
    const out = layer.querySelector<HTMLElement>(`[data-err-for="${el.dataset.pcpField}"]`);
    if (out) out.textContent = err ?? '';
    el.toggleAttribute('aria-invalid', !!err);
  });
  layer.addEventListener('change', async (e) => {
    const el = e.target as HTMLInputElement;
    if (!open) return;
    if (el.dataset.inspKey && (el.type === 'checkbox' || el.type === 'radio')) {
      const key = el.dataset.inspKey as ElementOverrideKey;
      const err = actions.setOverride(open, key, el.type === 'checkbox' ? el.checked : el.value);
      inspError(err ?? '');
      if (!err) refreshInspRow(key);
      return;
    }
    if (el.dataset.inspKey && el.type === 'number') {
      // Leaving the field: show the clamped value that was stored.
      const key = el.dataset.inspKey as ElementOverrideKey;
      const m = actions.model(open);
      const v = m?.inspector ? (m.inspector.override as Record<string, unknown>)[key] : undefined;
      el.value = v === undefined ? '' : String(v);
      return;
    }
    if (el.dataset.pcpCard && open.kind === 'card') {
      actions.setCardField(open.slug, el.dataset.pcpCard as 'fit' | 'position', el.value);
      return;
    }
    if (el.hasAttribute('data-pcp-video-url') && open.kind === 'video') {
      const out = layer.querySelector<HTMLElement>('[data-err-for="video-url"]');
      const status = layer.querySelector<HTMLElement>('[data-video-url-status]');
      // A Vimeo vanity address needs a lookup, and the cover is fetched
      // once; the field waits for both.
      el.disabled = true;
      if (status) status.textContent = vimeoVanityUrl(el.value) ? 'Checking Vimeo…' : el.value.trim() ? 'Adding video…' : '';
      if (out) out.textContent = '';
      const res = await actions.setVideoUrl(open.index, el.value);
      if (!el.isConnected) return;
      el.disabled = false;
      if (status) status.textContent = res.note ?? '';
      if (out) out.textContent = res.error ?? '';
      el.toggleAttribute('aria-invalid', !!res.error);
      if (!res.error && res.url !== undefined) el.value = res.url;
      if (!res.error && res.hasCover !== undefined) {
        // The fetched cover landed (or not): keep the cover controls honest.
        const remove = layer.querySelector<HTMLButtonElement>('[data-testid="panel-remove-cover"]');
        if (remove) remove.disabled = !res.hasCover;
        const coverInput = layer.querySelector<HTMLInputElement>('[data-testid="panel-video-cover"]');
        const coverLabel = coverInput?.closest('label');
        if (coverInput && coverLabel) {
          coverInput.setAttribute('aria-label', res.hasCover ? 'Replace cover' : 'Add cover');
          coverLabel.title = res.hasCover ? 'Replace the cover image' : 'Choose a cover image';
          const word = coverLabel.querySelector('span');
          if (word) word.textContent = res.hasCover ? 'Replace' : 'Add';
        }
      }
      return;
    }
    if (open.kind === 'text' && el.dataset.pcpStyle) {
      const field = el.dataset.pcpStyle as 'headingLevel' | 'bodyStyle';
      const value = field === 'headingLevel' ? (el.value === 'none' ? 'none' : Number(el.value)) : el.value;
      const err = actions.setStyle(open.index, field, value as HeadingLevel | BodyStyle);
      if (err) { // put the choice back to what is really set, and say why
        show(open);
        layer.querySelector<HTMLElement>('[data-err-for="style"]')!.textContent = err;
      }
    } else if (el.hasAttribute('data-pcp-outline') && open.kind === 'image') actions.setOutline(open.index, el.checked);
    else if (el.type === 'file' && el.files?.[0]) {
      const t = open;
      if (t.kind === 'card') await actions.replaceCardFile(t.slug, el.files[0]);
      else if (t.kind === 'image') await actions.replaceFile(t.index, el.files[0]);
      else if (t.kind === 'file') {
        const err = await actions.replaceDownload(t.index, el.files[0]);
        if (open === t) {
          show(t);
          if (err) {
            const out = layer.querySelector<HTMLElement>('[data-err-for="download"]');
            if (out) out.textContent = err;
          }
        }
        return;
      } else if (t.kind === 'video') await actions.replaceCover(t.index, el.files[0]);
      if (open === t) show(t); // the label now says "Replace"
    }
  });

  return { open: show, close, isOpen: () => open !== null, onEscape };
}
