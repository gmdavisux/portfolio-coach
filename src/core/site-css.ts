// Theme for generated sites. Kept small; Bootstrap 5.3 does the heavy lifting.
// The colors come from style.ts, which sets --bs-primary (the site's primary color)
// and --bs-dark (the header band) on :root. This file holds no color of its own
// except the image outline.
import { WIDTH_BAR_CSS } from './width-bar.ts';
export const SITE_CSS = `:root{--pc-image-outline:#8a8a8a}
body{padding-top:56px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#222;line-height:1.6}
.header{background:var(--bs-dark)}
.navbar-brand{font-weight:600;letter-spacing:.02em}
.pc-hero{background:var(--bs-dark)!important}
.pc-hero h1{max-width:22ch}
.pc-headline{max-width:28ch}
.pc-lede p{margin-bottom:.5rem}
.pc-hero .pc-facts dd{color:#fff}
.pc-head{padding-top:2.5rem}
.pc-kicker{font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--bs-primary)}
.pc-subtitle{font-size:1.15rem;font-weight:500}
.pc-head .pc-facts{border-top:1px solid #dee2e6;border-bottom:1px solid #dee2e6;padding:.75rem 0;margin-left:0;margin-right:0}
.pc-content{max-width:960px;margin:0 auto}
.pc-row{margin:2.5rem 0}
.pc-row+.pc-row{margin-top:2.5rem}
.pc-section{margin:3rem auto}
.pc-block .pc-figure{margin:0}
.pc-text h2{font-size:1.5rem;font-weight:700;margin-bottom:1rem}
.pc-section h2{font-size:1.5rem;font-weight:700;margin-bottom:1rem}
.pc-body a:not(.btn),.pc-content a:not(.btn){color:var(--bs-link-color)}
.pc-body a:not(.btn):hover,.pc-content a:not(.btn):hover{color:var(--bs-link-hover-color)}
.pc-figure{margin:1.5rem 0}
.pc-hero-figure{margin-top:2rem}
.pc-hero-figure img{width:100%;height:auto;display:block}
.pc-placeholder{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.5rem;min-height:220px;padding:1.5rem;text-align:center;border:2px dashed #adb5bd;border-radius:.5rem;background:repeating-linear-gradient(45deg,#f8f9fa,#f8f9fa 12px,#f1f3f5 12px,#f1f3f5 24px);color:#495057}
.pc-placeholder-tag{font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--bs-primary)}
.pc-card{color:inherit;transition:transform .15s ease,box-shadow .15s ease}
.pc-card:hover{transform:translateY(-3px);box-shadow:0 .5rem 1.25rem rgba(0,0,0,.12)}
.pc-card img{aspect-ratio:1/1;object-fit:cover}
.pc-card-ph{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;background:#e9ecef;color:#6c757d;font-weight:600}
.pc-caption{margin-top:.5rem;font-size:.9rem;opacity:.75}
.pc-img-outline{border:1px solid var(--pc-image-outline)}
.pc-pager{max-width:860px;margin:3rem auto}
.site-footer{background:var(--bs-dark);color:#adb5bd}
@media print{.header,.site-footer,.pc-pager{display:none}body{padding-top:0}}
`;

/** Extra styles used only inside the in-app preview (in-place editing and width bar). Never written to the built site. They follow the primary set by siteCss() in the same <style> tag. */
const EDIT_PREVIEW_CSS = `
[data-pc-field]{cursor:text;border-radius:3px}
[data-pc-field]:hover{outline:2px dashed rgba(var(--bs-primary-rgb),.45);outline-offset:3px}
[data-pc-field]:focus{outline:2px solid var(--bs-primary);outline-offset:3px}
.pc-editing{white-space:pre-wrap;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.95em}
.pc-editing::after{content:"Markdown: **bold**  *italic*  - bullet list  [link](https://…)";display:block;margin-top:.5rem;font:12px system-ui;color:#868e96;white-space:normal}
[data-pc-figure]{cursor:pointer;border-radius:6px}
[data-pc-figure]:hover,[data-pc-figure]:focus-visible{outline:3px solid rgba(var(--bs-primary-rgb),.55);outline-offset:3px}
.pc-block:hover>.pc-text{outline:2px solid rgba(var(--bs-primary-rgb),.3);outline-offset:6px;border-radius:4px}
.pc-block{position:relative}
.pc-block:focus{outline:2px solid rgba(var(--bs-primary-rgb),.2);outline-offset:6px}
/* Block controls live in the side gutter, never above the block and never in the flow.
   The toolbar is a narrow vertical strip (24px) beside the block: the width slider stacked,
   a break toggle, and Options. First in a row it hangs off the left edge into the left
   gutter; last in a row it hangs off the right edge into the right gutter. The gutter is
   70px on desktop, 24px on tablet, so it fits there. On a phone preview the gutter is
   only 8px, too narrow for the toolbar, so it stays hidden and the block controls live in
   the Options panel (click the block); the width slider is there too. */
.pc-wctl{position:absolute;top:0;left:-24px;right:auto;display:flex;flex-direction:column;align-items:stretch;gap:4px;width:24px;max-height:100%;box-sizing:border-box;z-index:6;background:#fff;border:1px solid #ced4da;border-radius:6px;padding:3px 1px;font:12px system-ui;opacity:0;transition:opacity .1s;overflow:hidden}
.pc-wctl-right{left:auto;right:-24px}
.pc-block:hover>.pc-wctl,.pc-block:focus-within>.pc-wctl{opacity:1}
.pc-wctl button{border:0;background:transparent;color:#343a40;padding:.15rem 0;border-radius:4px;font:inherit;cursor:pointer;width:100%;text-align:center;line-height:1.2}
.pc-wctl button:focus-visible{outline:2px solid var(--bs-primary)}
.pc-wctl button[aria-pressed=true]{background:var(--bs-primary);color:var(--pc-on-primary)}
@media (max-width:575.98px){.pc-wctl{display:none}}
.pc-block:not(.pc-w-12){outline:1px dotted #ced4da;outline-offset:6px}
.pc-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.pc-break{display:flex;align-items:center;gap:.75rem;margin:1rem 0;padding:.25rem .5rem;border-top:3px dashed var(--bs-primary);font:13px system-ui;color:var(--bs-primary-text-emphasis)}
.pc-break-label{font-weight:600}
.pc-break button{border:1px solid var(--bs-primary);background:#fff;color:var(--bs-primary-text-emphasis);border-radius:4px;padding:.1rem .5rem;font:inherit;cursor:pointer}
.pc-break button:hover,.pc-break button:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);outline:2px solid var(--bs-primary);outline-offset:2px}
[data-pc-field=subtitle]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=body]:empty:not(.pc-editing)::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=fact-label]:empty::before,[data-pc-field=fact-value]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
/* Insert zones add no height: each row sits in a wrapper that carries the row's 2.5rem
   margin (the built site keeps that margin on the row, so the spacing is identical), and the
   zone is absolutely positioned over the margin gap above its row, or below the last row.
   Hovering the gap shows the dotted outline across the full content width and the two
   buttons, centered. A page with no blocks gets one zone in an empty area instead. */
.pc-rowwrap{position:relative;margin:2.5rem 0}
.pc-rowwrap .pc-row{margin:0}
.pc-insert{position:absolute;left:0;right:0;top:-2.5rem;height:2.5rem;border-radius:6px}
.pc-insert-end{top:auto;bottom:-2.5rem}
.pc-insert:hover,.pc-insert:focus-within{outline:2px dotted var(--bs-primary);outline-offset:3px}
.pc-insert-empty{position:relative;min-height:5rem}
.pc-insert-empty .pc-insert{top:0;bottom:0;height:auto;outline:2px dotted #ced4da;outline-offset:3px}
.pc-insert-empty .pc-insert:hover,.pc-insert-empty .pc-insert:focus-within{outline:2px dotted var(--bs-primary);outline-offset:3px}
.pc-insert-btns{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;gap:2px;background:#fff;border:1px solid #ced4da;border-radius:6px;padding:2px;font:12px system-ui;white-space:nowrap;opacity:0;pointer-events:none;z-index:6}
.pc-insert:hover .pc-insert-btns,.pc-insert:focus-within .pc-insert-btns{opacity:1;pointer-events:auto}
.pc-insert-btns button{border:0;background:transparent;color:#343a40;padding:.15rem .5rem;border-radius:4px;font:inherit;cursor:pointer}
.pc-insert-btns button:hover,.pc-insert-btns button:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);outline:2px solid var(--bs-primary);outline-offset:2px}
.pc-add-fact{border:1px dashed #adb5bd;background:transparent;color:#495057;border-radius:4px;padding:.2rem .6rem;font:13px system-ui;cursor:pointer}
.pc-instructions{max-width:60ch;margin:0 0 1rem;padding:1rem 1.25rem;border:1px dashed #adb5bd;border-radius:6px;background:#f8f9fa;color:#495057;font:15px/1.6 system-ui}
.pc-instructions p{margin:0}
.pc-add-fact:hover,.pc-add-fact:focus-visible{border-color:var(--bs-primary);color:var(--bs-primary-text-emphasis);outline:2px solid var(--bs-primary);outline-offset:2px}
.pc-fact-remove{border:0;background:transparent;color:#868e96;border-radius:4px;padding:0 .3rem;font:16px/1 system-ui;cursor:pointer;vertical-align:middle}
.pc-fact-remove:hover,.pc-fact-remove:focus-visible{color:var(--bs-primary-text-emphasis);outline:2px solid var(--bs-primary)}
`;
export const EDIT_CSS = EDIT_PREVIEW_CSS + WIDTH_BAR_CSS;
