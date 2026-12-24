// The small control panel that opens when an image or text block is clicked in Preview, and the
// "Remove this?" confirmation. They live outside the preview iframe (so the style drawer and the
// preview's scaling never hide them) and call back into main.ts to change the page.
import { escapeHtml as esc } from '../core/markdown.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type CardImageFit, type HeadingLevel } from '../core/types.ts';

/** A card target names its case study by slug; image and text targets use the block index. */
export type Target = { kind: 'image' | 'text'; index: number } | { kind: 'card'; slug: string };

/** Crop positions for a card photo: CSS object-position value, then its plain label. */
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
  /** This block starts a new row on purpose. */
  breakBefore: boolean;
  /** False for the intro and hero images, which are not part of the rows. */
  canBreak: boolean;
  text?: { isLede: boolean; headingLevel: HeadingLevel; maxHeadingLevel: 2 | 3 | 4; bodyStyle: BodyStyle; canMoveUp: boolean; canMoveDown: boolean };
  image?: { caption: string; alt: string; outline: boolean; description: string; hasFile: boolean };
  card?: { fit: CardImageFit; position: string; alt: string; hasFile: boolean; heroId: string };
  /** Hand-edited fields on this block that can be un-edited here. */
  releases?: { path: string; label: string }[];
}

export interface PanelActions {
  model(t: Target): PanelModel | null;
  /** Returns an error message when the value is not allowed (the panel shows it). */
  setField(index: number, field: 'caption' | 'alt' | 'description', value: string): string | undefined;
  /** Returns an error message when a break cannot go here. */
  setBreak(t: Target, on: boolean): string | undefined;
  setOutline(index: number, on: boolean): void;
  /** Returns an error message when the value is not allowed (the panel shows it). */
  setStyle(index: number, field: 'headingLevel' | 'bodyStyle', value: HeadingLevel | BodyStyle): string | undefined;
  replaceFile(index: number, file: File): Promise<void>;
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
  /** Store a photo made for the card (the case study page keeps its own photo). */
  replaceCardFile(slug: string, file: File): Promise<void>;
  /** Drop the card's own photo; the card goes back to using the hero photo. */
  removeCardFile(slug: string): void;
  /** Put keyboard focus back on the block that was open. */
  restoreFocus(t: Target): void;
}

const FOCUSABLE = 'button, input, textarea, select, [href]';

export function createPanel(actions: PanelActions) {
  const layer = document.createElement('div');
  layer.id = 'pc-layer';
  document.body.appendChild(layer);
  let open: Target | null = null;
  let confirming: Target | null = null;

  const panelEl = () => layer.querySelector<HTMLElement>('[data-testid=image-panel]');
  const modalEl = () => layer.querySelector<HTMLElement>('[data-testid=confirm-remove]');

  function imageBody(m: NonNullable<PanelModel['image']>, rowBreak: string): string {
    return `
      <div class="pcp-field"><span class="pcp-label">${m.hasFile ? 'Replace the photo' : 'Add your photo'}</span>
        <label class="file-btn"><input type="file" accept="image/*" data-testid="panel-file" aria-label="${m.hasFile ? 'Replace photo' : 'Choose a photo'}"><span aria-hidden="true">${m.hasFile ? 'Replace photo' : 'Choose a photo'}</span></label>
        <small class="pcp-hint">Pick a picture from your computer. It shows in the preview right away.</small></div>
      <label class="pcp-field"><span class="pcp-label">Caption <small>(optional)</small></span>
        <input data-pcp-field="caption" data-testid="panel-caption" value="${esc(m.caption)}" placeholder="A short line under the image">
        <small class="pcp-err" data-err-for="caption" role="alert"></small></label>
      <label class="pcp-field"><span class="pcp-label">Alt text</span>
        <input data-pcp-field="alt" data-testid="panel-alt" value="${esc(m.alt)}">
        <small class="pcp-hint">Say what is in the picture in one short sentence. People using screen readers hear it, and search engines read it.</small>
        <small class="pcp-err" data-err-for="alt" role="alert"></small></label>
      <label class="check"><input type="checkbox" data-pcp-outline data-testid="panel-outline"${m.outline ? ' checked' : ''}> Thin gray outline</label>
      <label class="pcp-field"><span class="pcp-label">Notes <small>(not shown on the page)</small></span>
        <textarea rows="2" data-pcp-field="description" data-testid="panel-description">${esc(m.description)}</textarea></label>
      ${rowBreak}
      <button type="button" class="danger" data-pcp-remove data-testid="panel-remove">Remove this image…</button>`;
  }

  function cardBody(m: NonNullable<PanelModel['card']>): string {
    const fitOpt = (v: string, label: string) => `<option value="${v}"${m.fit === v ? ' selected' : ''}>${label}</option>`;
    const posOpt = ([v, label]: [string, string]) => `<option value="${v}"${m.position === v ? ' selected' : ''}>${label}</option>`;
    return `
      <div class="pcp-field"><span class="pcp-label">${m.hasFile ? 'Replace the card photo' : 'Add a card photo'}</span>
        <label class="file-btn"><input type="file" accept="image/*" data-testid="panel-card-file" aria-label="${m.hasFile ? 'Replace the card photo' : 'Choose a card photo'}"><span aria-hidden="true">${m.hasFile ? 'Replace photo' : 'Choose a photo'}</span></label>
        <small class="pcp-hint">A photo made for the card, cropped square. The case study page keeps its own photo.</small></div>
      <label class="pcp-field"><span class="pcp-label">Crop</span>
        <select data-pcp-card="fit" data-testid="panel-card-fit" aria-label="How the card photo is cropped">${fitOpt('cover', 'Crop to fill the square')}${fitOpt('contain', 'Show the whole image')}</select></label>
      <label class="pcp-field"><span class="pcp-label">Crop position</span>
        <select data-pcp-card="position" data-testid="panel-card-position" aria-label="Which part of the card photo stays in the square">${CARD_POSITIONS.map(posOpt).join('')}</select>
        <small class="pcp-hint">Where the square crops from. Top keeps heads in a tall photo; Center is the safe default.</small></label>
      <label class="pcp-field"><span class="pcp-label">Alt text for the card photo</span>
        <input data-pcp-card="alt" data-testid="panel-card-alt" value="${esc(m.alt)}" aria-label="Alt text for the card photo">
        <small class="pcp-hint">Only used when the card has its own photo; otherwise the ${esc(m.heroId)} photo's alt text is used.</small></label>
      ${m.hasFile ? `
      <button type="button" class="ghost" data-pcp-remove-card data-testid="panel-card-remove">Remove card photo</button>
      <small class="pcp-hint">The card goes back to using the ${esc(m.heroId)} photo.</small>` : ''}`;
  }

  const BODY_LABELS: Record<BodyStyle, string> = { none: 'Hide', normal: 'Normal', lead: 'Lead (larger)', small: 'Small' };

  function textBody(m: NonNullable<PanelModel['text']>, rowBreak: string): string {
    const radio = (field: string, value: string, label: string, checked: boolean, disabled = false) =>
      `<label class="check"><input type="radio" name="pcp-${field}" value="${value}" data-pcp-style="${field}" data-testid="panel-${field}-${value}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}> ${label}</label>`;
    const level = !m.isLede ? `
      <fieldset class="pcp-field"><legend class="pcp-label">Heading level</legend>
        <div class="pcp-choices">${radio('headingLevel', 'none', 'Hide', m.headingLevel === 'none')}${HEADING_LEVELS.map((l) => radio('headingLevel', String(l), `H${l}`, l === m.headingLevel, l > m.maxHeadingLevel)).join('')}</div>
        <small class="pcp-hint">Hide takes the heading off the page. The words stay, so picking a level brings it back. H2 is a main heading. H3 and H4 are smaller sub-headings. A heading can only go one level deeper than the one before it.</small></fieldset>` : '';
    return `
      <section aria-label="Style">
        <h3 class="pcp-sub">Style</h3>${level}
        <fieldset class="pcp-field"><legend class="pcp-label">Body text</legend>
          <div class="pcp-choices">${BODY_STYLES.map((s) => radio('bodyStyle', s, BODY_LABELS[s], s === m.bodyStyle)).join('')}</div>
          <small class="pcp-hint">Hide takes the body text off the page. The words stay, so picking a style brings it back.</small></fieldset>
        <small class="pcp-err" data-err-for="style" role="alert"></small>
      </section>
      <p class="pcp-hint">Click the text in the preview to change the words. Here you can change its style or take the whole block off the page.</p>
      <section aria-label="Move">
        <h3 class="pcp-sub">Move</h3>
        <div class="pcp-choices">
          <button type="button" class="ghost" data-pcp-move="up" data-testid="panel-move-up" aria-label="Move this block up"${m.canMoveUp ? '' : ' disabled'}>Move up</button>
          <button type="button" class="ghost" data-pcp-move="down" data-testid="panel-move-down" aria-label="Move this block down"${m.canMoveDown ? '' : ' disabled'}>Move down</button>
        </div>
        <small class="pcp-hint">Moves this heading and its text. Photos attached to it move along. The intro at the top stays put.</small>
        <small class="pcp-err" data-err-for="move" role="alert"></small>
      </section>
      ${rowBreak}
      <button type="button" class="danger" data-pcp-remove data-testid="panel-remove">Remove this text block…</button>`;
  }

  function releaseBody(m: PanelModel): string {
    if (!m.releases?.length) return '';
    return `
      <section aria-label="Edited by you">
        <h3 class="pcp-sub">Edited by you</h3>
        <div class="pcp-choices">${m.releases.map((r) => `<button type="button" class="ghost" data-pcp-release="${esc(r.path)}" data-testid="panel-release-${esc(r.path.replaceAll('.', '-'))}">Un-edit ${esc(r.label)}</button>`).join('')}</div>
        <small class="pcp-hint">Un-editing lets the AI revise that part again. If the last AI draft still has the original wording, it comes back right away.</small>
      </section>`;
  }

  function breakBody(m: PanelModel): string {
    if (!m.canBreak) return '';
    return `
      <section aria-label="Row break">
        <label class="check"><input type="checkbox" data-pcp-break data-testid="panel-break"${m.breakBefore ? ' checked' : ''}> Break before this (starts a new row)</label>
        <small class="pcp-hint">Blocks share a row while they fit. A break makes this one start a new row. In the preview a dashed orange line marks it, with a Remove break button.</small>
        <small class="pcp-err" data-err-for="break" role="alert"></small>
      </section>`;
  }

  function show(t: Target): void {
    const m = actions.model(t);
    if (!m) { close(false); return; }
    open = t;
    layer.querySelector('.pcp-wrap')?.remove();
    const title = t.kind === 'card' ? `Card: ${m.name}` : t.kind === 'image' ? `Image: ${m.name}` : `Text block: ${m.name}`;
    const body = (t.kind === 'card' && m.card ? cardBody(m.card)
      : t.kind === 'image' && m.image ? imageBody(m.image, breakBody(m)) : textBody(m.text!, breakBody(m))) + releaseBody(m);
    const wrap = document.createElement('div');
    wrap.className = 'pcp-wrap';
    wrap.innerHTML = `
      <aside class="pcp" role="dialog" aria-labelledby="pcp-title" tabindex="-1" data-testid="image-panel">
        <div class="pcp-head dlg-head"><h2 id="pcp-title">${esc(title)}</h2>
          <button type="button" class="ghost small" data-pcp-close aria-label="Close" data-testid="panel-close">×</button></div>
        <div class="dlg-body">${body}</div>
      </aside>`;
    layer.prepend(wrap);
    panelEl()!.focus();
  }

  function close(restore: boolean): void {
    const t = open;
    open = null;
    confirming = null;
    layer.replaceChildren();
    if (restore && t) actions.restoreFocus(t);
  }

  function askRemove(): void {
    if (!open) return;
    confirming = open;
    const m = actions.model(open);
    const what = open.kind === 'image' ? 'image' : 'text block';
    const note = open.kind === 'image'
      ? 'It comes off the page, the downloaded site and Page settings.'
      : 'The text comes off the page and the downloaded site. Images next to it stay.';
    const el = document.createElement('div');
    el.className = 'pcm-backdrop';
    el.innerHTML = `
      <div class="pcm" role="alertdialog" aria-modal="true" aria-labelledby="pcm-title" aria-describedby="pcm-text" data-testid="confirm-remove">
        <div class="dlg-head"><h2 id="pcm-title">Remove this ${what}?</h2></div>
        <div class="dlg-body"><p id="pcm-text">${m ? `<strong>${esc(m.name)}</strong><br>` : ''}${note} You can't undo this.</p></div>
        <div class="dlg-foot"><button type="button" class="ghost" data-pcm-cancel data-testid="confirm-cancel">Cancel</button>
          <button type="button" class="danger solid" data-pcm-ok data-testid="confirm-ok">Remove</button></div>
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

  // A press anywhere outside the panel closes it. (Presses inside the preview are handled there.)
  document.addEventListener('pointerdown', (e) => {
    if (open && !confirming && !layer.contains(e.target as Node)) close(false);
  });

  layer.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.hasAttribute('data-pcp-close')) close(true);
    else if (b.hasAttribute('data-pcp-remove')) askRemove();
    else if (b.hasAttribute('data-pcp-move')) {
      if (open?.kind !== 'text') return;
      const direction = b.dataset.pcpMove === 'up' ? 'up' : 'down';
      const res = actions.move(open, direction);
      if (typeof res === 'string') {
        const out = layer.querySelector<HTMLElement>('[data-err-for="move"]');
        if (out) out.textContent = res;
        return;
      }
      show({ kind: 'text', index: res });
    }
    else if (b.hasAttribute('data-pcp-release')) {
      if (open) { actions.release(open, b.dataset.pcpRelease!); show(open); }
    }
    else if (b.hasAttribute('data-pcp-remove-card')) {
      // Dropping the card's own photo is not destructive: the card falls back to the hero photo.
      if (open?.kind === 'card') { actions.removeCardFile(open.slug); show(open); }
    }
    else if (b.hasAttribute('data-pcm-cancel')) cancelRemove();
    else if (b.hasAttribute('data-pcm-ok')) confirmRemove();
  });
  layer.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).classList.contains('pcm-backdrop')) { e.preventDefault(); cancelRemove(); }
  });
  layer.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!open) return;
    if (el.dataset.pcpCard === 'alt' && open.kind === 'card') {
      actions.setCardField(open.slug, 'alt', el.value);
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
    if (el.dataset.pcpCard && open.kind === 'card') {
      actions.setCardField(open.slug, el.dataset.pcpCard as 'fit' | 'position', el.value);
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
    } else if (el.hasAttribute('data-pcp-break')) {
      const err = actions.setBreak(open, el.checked);
      const out = layer.querySelector<HTMLElement>('[data-err-for="break"]');
      if (out) out.textContent = err ?? '';
    } else if (el.hasAttribute('data-pcp-outline') && open.kind === 'image') actions.setOutline(open.index, el.checked);
    else if (el.type === 'file' && el.files?.[0]) {
      const t = open;
      if (t.kind === 'card') await actions.replaceCardFile(t.slug, el.files[0]);
      else if (t.kind === 'image') await actions.replaceFile(t.index, el.files[0]);
      if (open === t) show(t); // the label now says "Replace"
    }
  });

  return { open: show, close, isOpen: () => open !== null, onEscape };
}
