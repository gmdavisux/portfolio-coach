// The small control panel that opens when an image or text block is clicked in Preview, and the
// "Remove this?" confirmation. They live outside the preview iframe (so the style drawer and the
// preview's scaling never hide them) and call back into main.ts to change the page.
import { escapeHtml as esc } from '../core/markdown.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type HeadingLevel } from '../core/types.ts';

export type Target = { kind: 'image' | 'text'; index: number };

export interface PanelModel {
  /** Image id, or the text block's heading, for the panel title. */
  name: string;
  /** This block starts a new row on purpose. */
  breakBefore: boolean;
  /** False for the intro and hero images, which are not part of the rows. */
  canBreak: boolean;
  text?: { hasHeading: boolean; headingLevel: HeadingLevel; maxHeadingLevel: HeadingLevel; bodyStyle: BodyStyle };
  image?: { caption: string; alt: string; outline: boolean; description: string; hasFile: boolean };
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
        <input type="file" accept="image/*" data-testid="panel-file" aria-label="${m.hasFile ? 'Replace photo' : 'Choose a photo'}">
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

  const BODY_LABELS: Record<BodyStyle, string> = { normal: 'Normal', lead: 'Lead (larger)', small: 'Small' };

  function textBody(m: NonNullable<PanelModel['text']>, rowBreak: string): string {
    const radio = (field: string, value: string, label: string, checked: boolean, disabled = false) =>
      `<label class="check"><input type="radio" name="pcp-${field}" value="${value}" data-pcp-style="${field}" data-testid="panel-${field}-${value}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}> ${label}</label>`;
    const level = m.hasHeading ? `
      <fieldset class="pcp-field"><legend class="pcp-label">Heading level</legend>
        <div class="pcp-choices">${HEADING_LEVELS.map((l) => radio('headingLevel', String(l), `H${l}`, l === m.headingLevel, l > m.maxHeadingLevel)).join('')}</div>
        <small class="pcp-hint">H2 is a main heading. H3 and H4 are smaller sub-headings. A heading can only go one level deeper than the one before it.</small></fieldset>` : '';
    return `
      <section aria-label="Style">
        <h3 class="pcp-sub">Style</h3>${level}
        <fieldset class="pcp-field"><legend class="pcp-label">Body text</legend>
          <div class="pcp-choices">${BODY_STYLES.map((s) => radio('bodyStyle', s, BODY_LABELS[s], s === m.bodyStyle)).join('')}</div></fieldset>
        <small class="pcp-err" data-err-for="style" role="alert"></small>
      </section>
      <p class="pcp-hint">Click the text in the preview to change the words. Here you can change its style or take the whole block off the page.</p>
      ${rowBreak}
      <button type="button" class="danger" data-pcp-remove data-testid="panel-remove">Remove this text block…</button>`;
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
    const title = t.kind === 'image' ? `Image: ${m.name}` : `Text block: ${m.name}`;
    const body = t.kind === 'image' && m.image ? imageBody(m.image, breakBody(m)) : textBody(m.text!, breakBody(m));
    const wrap = document.createElement('div');
    wrap.className = 'pcp-wrap';
    wrap.innerHTML = `
      <aside class="pcp" role="dialog" aria-labelledby="pcp-title" tabindex="-1" data-testid="image-panel">
        <div class="pcp-head"><h2 id="pcp-title">${esc(title)}</h2>
          <button type="button" class="ghost small" data-pcp-close aria-label="Close" data-testid="panel-close">×</button></div>
        ${body}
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
      ? 'It comes off the page, the downloaded site and the Edit tab.'
      : 'The text comes off the page, the downloaded site and the Edit tab. Images next to it stay.';
    const el = document.createElement('div');
    el.className = 'pcm-backdrop';
    el.innerHTML = `
      <div class="pcm" role="alertdialog" aria-modal="true" aria-labelledby="pcm-title" aria-describedby="pcm-text" data-testid="confirm-remove">
        <h2 id="pcm-title">Remove this ${what}?</h2>
        <p id="pcm-text">${m ? `<strong>${esc(m.name)}</strong><br>` : ''}${note} You can't undo this.</p>
        <div class="row"><button type="button" class="ghost" data-pcm-cancel data-testid="confirm-cancel">Cancel</button>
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
    else if (b.hasAttribute('data-pcm-cancel')) cancelRemove();
    else if (b.hasAttribute('data-pcm-ok')) confirmRemove();
  });
  layer.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).classList.contains('pcm-backdrop')) { e.preventDefault(); cancelRemove(); }
  });
  layer.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!open || !el.dataset.pcpField) return;
    const err = actions.setField(open.index, el.dataset.pcpField as 'alt', el.value);
    const out = layer.querySelector<HTMLElement>(`[data-err-for="${el.dataset.pcpField}"]`);
    if (out) out.textContent = err ?? '';
    el.toggleAttribute('aria-invalid', !!err);
  });
  layer.addEventListener('change', async (e) => {
    const el = e.target as HTMLInputElement;
    if (!open) return;
    if (el.dataset.pcpStyle) {
      const field = el.dataset.pcpStyle as 'headingLevel' | 'bodyStyle';
      const err = actions.setStyle(open.index, field, (field === 'headingLevel' ? Number(el.value) : el.value) as HeadingLevel);
      if (err) { // put the choice back to what is really set, and say why
        show(open);
        layer.querySelector<HTMLElement>('[data-err-for="style"]')!.textContent = err;
      }
    } else if (el.hasAttribute('data-pcp-break')) {
      const err = actions.setBreak(open, el.checked);
      const out = layer.querySelector<HTMLElement>('[data-err-for="break"]');
      if (out) out.textContent = err ?? '';
    } else if (el.hasAttribute('data-pcp-outline')) actions.setOutline(open.index, el.checked);
    else if (el.type === 'file' && el.files?.[0]) {
      const t = open;
      await actions.replaceFile(t.index, el.files[0]);
      if (open === t) show(t); // the label now says "Replace"
    }
  });

  return { open: show, close, isOpen: () => open !== null, onEscape };
}
