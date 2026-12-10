// Width control for the Preview toolbar (12 segments, keyboard and pointer).
// Editor-only: never included in the built site.
import { escapeHtml as esc } from './markdown.ts';
import { MAX_COLS, MIN_COLS, widthLabel, widthPhrase } from './blocks.ts';

export { widthLabel, widthPhrase };

export const WIDTH_BAR_CSS = `
.pc-wbar{position:relative;display:inline-flex;align-items:center;gap:.4rem;box-sizing:border-box;height:1.6rem;padding:0 .35rem 0 .45rem;border:1px solid #ced4da;border-radius:6px;background:#f8f9fa;font:12px/1 system-ui,sans-serif;color:#343a40;user-select:none;-webkit-user-select:none;touch-action:manipulation;vertical-align:middle}
.pc-wbar:focus{outline:none}
.pc-wbar:focus-visible{outline:2px solid var(--bs-primary);outline-offset:2px}
.pc-wbar-label{min-width:2.2em;font-weight:600;text-align:right}
.pc-wbar-track{display:flex;align-items:stretch;height:1rem}
.pc-wseg{position:relative;flex:0 0 16px;width:16px;min-width:16px;height:100%;cursor:pointer}
.pc-wseg::before{content:"";position:absolute;left:50%;top:2px;bottom:2px;width:2px;transform:translateX(-50%);background:#adb5bd;border-radius:1px}
.pc-wseg.is-on::before{inset:0 1px;width:auto;transform:none;border-radius:2px;background:#495057}
.pc-wbar:hover .pc-wseg::before,.pc-wbar.is-previewing .pc-wseg::before{left:50%;right:auto;top:2px;bottom:2px;width:2px;transform:translateX(-50%);border-radius:1px}
.pc-wbar:hover .pc-wseg:hover::before,.pc-wbar:hover .pc-wseg:has(~ .pc-wseg:hover)::before,.pc-wbar.is-previewing .pc-wseg.is-preview::before{inset:0 1px;width:auto;transform:none;border-radius:2px;background:#495057}
.pc-wtip{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);padding:.2rem .45rem;border-radius:6px;background:#212529;color:#fff;font:11px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none;opacity:0;visibility:hidden;z-index:8}
.pc-wtip::after{content:"";position:absolute;top:100%;left:50%;transform:translateX(-50%);border:5px solid transparent;border-top-color:#212529}
.pc-wseg:hover .pc-wtip,.pc-wbar:focus .pc-wseg.is-on:not(:has(~ .pc-wseg.is-on)) .pc-wtip{opacity:1;visibility:visible}
.pc-wbar:focus:hover .pc-wseg.is-on:not(:hover) .pc-wtip{opacity:0;visibility:hidden}
/* Vertical variant: the same slider stacked, for the narrow side-gutter toolbar.
   The tooltip is hidden here (the label and the filled segments show the width); a tooltip
   beside the bar would be clipped by the preview edge on one side or the other. */
.pc-wbar.vertical{flex-direction:column;width:100%;height:auto;padding:.3rem 0;gap:.2rem}
.pc-wbar.vertical .pc-wbar-label{min-width:0;text-align:center;font-size:10px;line-height:1.2}
.pc-wbar.vertical .pc-wbar-track{flex-direction:column;width:100%;height:auto;gap:2px}
.pc-wbar.vertical .pc-wseg{flex:0 0 8px;width:100%;min-width:0;height:8px}
.pc-wbar.vertical .pc-wseg::before{left:3px;right:3px;top:50%;bottom:auto;width:auto;height:2px;transform:translateY(-50%)}
.pc-wbar.vertical .pc-wseg.is-on::before{inset:0;width:auto;height:auto;transform:none;border-radius:2px;background:#495057}
.pc-wbar.vertical:hover .pc-wseg::before{left:3px;right:3px;top:50%;bottom:auto;width:auto;height:2px;transform:translateY(-50%)}
.pc-wbar.vertical:hover .pc-wseg:hover::before,.pc-wbar.vertical:hover .pc-wseg:has(~ .pc-wseg:hover)::before,.pc-wbar.vertical.is-previewing .pc-wseg.is-preview::before{inset:0;width:auto;height:auto;transform:none;border-radius:2px;background:#495057}
.pc-wbar.vertical .pc-wtip{display:none}
`;

export type WidthBarOpts = {
  value: number;
  valueAttr: 'data-pc-width' | 'data-edit-width';
  valueAttrValue?: string;
  testId?: string;
  ariaLabel: string;
  /** Stack the 12 segments vertically (the narrow side-gutter toolbar). Same slider, same keys. */
  vertical?: boolean;
};

/** Next width for Left, Right, Home or End. Other keys return undefined. */
export function widthFromKey(current: number, key: string): number | undefined {
  if (key === 'Home') return MIN_COLS;
  if (key === 'End') return MAX_COLS;
  if (!Number.isInteger(current) || current < MIN_COLS || current > MAX_COLS) return undefined;
  if (key === 'ArrowLeft') return Math.max(MIN_COLS, current - 1);
  if (key === 'ArrowRight') return Math.min(MAX_COLS, current + 1);
  return undefined;
}

export function widthBarHtml(opts: WidthBarOpts): string {
  const cols = Number.isInteger(opts.value) && opts.value >= MIN_COLS && opts.value <= MAX_COLS ? opts.value : MAX_COLS;
  const attr = opts.valueAttrValue !== undefined ? `${opts.valueAttr}="${esc(opts.valueAttrValue)}"` : opts.valueAttr;
  const testId = opts.testId ? ` data-testid="${esc(opts.testId)}"` : '';
  const segs = Array.from({ length: MAX_COLS }, (_, i) => {
    const n = i + 1;
    const on = n <= cols ? ' is-on' : '';
    return `<span class="pc-wseg${on}" data-cols="${n}" aria-hidden="true"><span class="pc-wtip">${esc(widthPhrase(n))}</span></span>`;
  }).join('');
  return `<div class="pc-wbar${opts.vertical ? ' vertical' : ''}" role="slider" tabindex="0" ${attr}${testId} aria-label="${esc(opts.ariaLabel)}" aria-valuemin="${MIN_COLS}" aria-valuemax="${MAX_COLS}" aria-valuenow="${cols}" aria-valuetext="${esc(widthPhrase(cols))}"><span class="pc-wbar-label" aria-hidden="true">${esc(widthLabel(cols))}</span><span class="pc-wbar-track">${segs}</span></div>`;
}

export function barOf(t: EventTarget | null): HTMLElement | null {
  return (t as Element | null)?.closest?.('.pc-wbar') ?? null;
}

export function colsFromTarget(t: EventTarget | null): number | undefined {
  const seg = (t as Element | null)?.closest?.('[data-cols]');
  if (!seg || !barOf(seg)) return undefined;
  const n = Number(seg.getAttribute('data-cols'));
  return Number.isInteger(n) && n >= MIN_COLS && n <= MAX_COLS ? n : undefined;
}

export function paintWidthBar(bar: HTMLElement, cols: number): void {
  bar.setAttribute('aria-valuenow', String(cols));
  bar.setAttribute('aria-valuetext', widthPhrase(cols));
  const label = bar.querySelector('.pc-wbar-label');
  if (label) label.textContent = widthLabel(cols);
  bar.querySelectorAll('.pc-wseg').forEach((s) => {
    const n = Number(s.getAttribute('data-cols'));
    s.classList.toggle('is-on', n <= cols);
    s.classList.remove('is-preview');
  });
  bar.classList.remove('is-previewing');
}

export function previewWidthBar(bar: HTMLElement, cols: number | null): void {
  const current = Number(bar.getAttribute('aria-valuenow'));
  const shown = cols ?? (Number.isInteger(current) ? current : MAX_COLS);
  const label = bar.querySelector('.pc-wbar-label');
  if (label) label.textContent = widthLabel(shown);
  bar.classList.toggle('is-previewing', cols !== null);
  bar.querySelectorAll('.pc-wseg').forEach((s) => {
    const n = Number(s.getAttribute('data-cols'));
    s.classList.toggle('is-preview', cols !== null && n <= cols);
  });
}

/** Pointer and keyboard handling for every width bar under root. Call once per root. */
export function bindWidthBars(root: ParentNode, onCommit: (bar: HTMLElement, cols: number) => void): void {
  root.addEventListener('pointerover', (e) => {
    const bar = barOf(e.target);
    const cols = colsFromTarget(e.target);
    if (bar && cols) previewWidthBar(bar, cols);
  });
  root.addEventListener('pointerout', (e) => {
    const bar = barOf(e.target);
    const next = (e as PointerEvent).relatedTarget as Node | null;
    if (!bar || (next && bar.contains(next))) return;
    previewWidthBar(bar, null);
  });
  root.addEventListener('click', (e) => {
    const bar = barOf(e.target);
    const cols = colsFromTarget(e.target);
    if (!bar || !cols) return;
    (e as Event).stopPropagation();
    onCommit(bar, cols);
  });
  root.addEventListener('keydown', (e) => {
    const ev = e as KeyboardEvent;
    const bar = ev.target instanceof HTMLElement && ev.target.classList.contains('pc-wbar') ? ev.target : null;
    if (!bar) return;
    const next = widthFromKey(Number(bar.getAttribute('aria-valuenow')), ev.key);
    if (next === undefined) return;
    ev.preventDefault();
    if (next !== Number(bar.getAttribute('aria-valuenow'))) onCommit(bar, next);
  });
}
