// Theme for generated sites. Kept small; Bootstrap 5.3 does the heavy lifting.
// The colors come from style.ts, which sets --bs-primary (the site's primary color)
// and --bs-dark (the header band) on :root. This file holds no color of its own
// except the image outline.
import { WIDTH_BAR_CSS } from './width-bar.ts';
export const SITE_CSS = `:root{--pc-image-outline:#8a8a8a}
/* Sticky footer: the page is a full-height column, main takes the spare
   room, and the footer sits at the bottom of the screen on short pages.
   Longer content pushes it below the fold as usual. In the preview the
   iframe is the viewport, so the footer pins to the preview bottom. */
body{margin:0;box-sizing:border-box;padding-top:56px;display:flex;flex-direction:column;min-height:100vh;min-height:100dvh;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#222;line-height:1.65}
main{flex:1 0 auto}
.header{background:var(--bs-dark)}
.navbar-brand{font-weight:600;letter-spacing:.02em}
/* Brand: owner name, then studio name in a quieter shade of the header ink.
   Long names wrap inside the brand instead of pushing the menu toggle off
   the bar; each name may wrap anywhere rather than overflow. */
.pc-brand{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:.45rem;min-width:0;max-width:calc(100% - 3.5rem)}
.pc-brand-owner,.pc-brand-studio{overflow-wrap:anywhere}
.pc-brand-studio{color:inherit;opacity:.68;font-size:.86em;font-weight:500;letter-spacing:0}
.pc-hero{background:var(--bs-dark)!important}
.pc-hero h1{max-width:22ch;letter-spacing:-.015em;line-height:1.08}
.pc-headline{max-width:28ch;letter-spacing:-.015em;line-height:1.1}
.pc-lede p{margin-bottom:.5rem}
.pc-hero .pc-facts dd{color:#fff}
.pc-head{padding-top:2.5rem}
.pc-kicker{font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.11em;color:var(--bs-primary)}
.pc-subtitle{font-size:1.15rem;font-weight:500}
.pc-head .pc-facts{border-top:1px solid #dee2e6;border-bottom:1px solid #dee2e6;padding:.85rem 0;margin-left:0;margin-right:0}
.pc-facts dt{letter-spacing:.045em}
.pc-facts dd{line-height:1.4}
/* Two measures: wide 1140px for header, hero, work, and footer; text 960px
   for content and pager. Bootstrap containers grow wider at 1400px and up,
   so cap the wide ones back to the 1140px step. Content and pager containers
   keep their own narrower cap. */
@media (min-width:1400px){.container:not(.pc-content):not(.pc-pager){max-width:1140px}}
.pc-content{max-width:960px;margin:0 auto}
.pc-row{margin:2.5rem 0}
.pc-row+.pc-row{margin-top:2.5rem}
.pc-section{margin:3rem auto}
.pc-block .pc-figure{margin:0}
.pc-text h2{font-size:1.5rem;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin-bottom:1rem}
.pc-section h2{font-size:1.5rem;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin-bottom:1rem}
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
.pc-pager{max-width:960px;margin:3rem auto}
.site-footer{margin-top:auto;background:var(--bs-dark);color:#adb5bd}
@media print{.header,.site-footer,.pc-pager{display:none}body{display:block;min-height:0;padding-top:0}}
`;

/** Extra styles used only inside the in-app preview (in-place editing and width bar). Never written to the built site. They follow the primary set by siteCss() in the same <style> tag. */
const EDIT_PREVIEW_CSS = `
[data-pc-field]{cursor:text;border-radius:3px}
[data-pc-field]:hover{outline:2px dashed rgba(var(--bs-primary-rgb),.45);outline-offset:3px}
[data-pc-field]:focus{outline:2px solid var(--bs-primary);outline-offset:3px}
.pc-editing{white-space:pre-wrap;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.95em}
.pc-editing::after{content:"Markdown: **bold**  *italic*  - bullet list  [link](https://…)";display:block;margin-top:.5rem;font:12px system-ui;color:#868e96;white-space:normal}
[data-pc-figure]{cursor:pointer;border-radius:6px}
[data-pc-figure]:hover{outline:2px dotted rgba(var(--bs-primary-rgb),.55);outline-offset:3px}
[data-pc-figure]:focus-visible{outline:3px solid rgba(var(--bs-primary-rgb),.55);outline-offset:3px}
.pc-block:hover>.pc-text{outline:2px dotted rgba(var(--bs-primary-rgb),.45);outline-offset:6px;border-radius:4px}
.pc-block{position:relative}
.pc-block:focus{outline:2px solid rgba(var(--bs-primary-rgb),.2);outline-offset:6px}
/* Block controls sit above the block, never in the flow: a horizontal strip with the
   Options and break icon buttons and the width slider, left-aligned to the block. It is
   absolutely positioned, so it adds no height to the page. While hidden, the strip
   ignores pointer events, so the invisible strip never blocks a click on the insert
   buttons or the break marker in the same gap. Once shown (block hovered or focused),
   the whole strip takes pointer events, gaps and padding included, so the mouse can
   move from the block onto the strip and across to the width slider without the strip
   vanishing underneath it. The strip sits flush on the block (no bottom margin), so
   there is no dead gap between block and strip. */
.pc-wctl{position:absolute;left:0;bottom:100%;top:auto;display:flex;flex-direction:row;align-items:center;gap:4px;margin-bottom:0;box-sizing:border-box;z-index:6;background:#fff;border:1px solid #ced4da;border-radius:6px;padding:2px;font:12px system-ui;opacity:0;pointer-events:none;transition:opacity .1s}
.pc-block:hover,.pc-block:focus-within{z-index:7}
.pc-block:hover>.pc-wctl,.pc-block:focus-within>.pc-wctl{opacity:1;pointer-events:auto}
.pc-wctl button{border:0;background:transparent;color:#343a40;padding:.15rem .4rem;border-radius:4px;font:inherit;cursor:pointer;text-align:center;line-height:1.2}
.pc-wctl button:focus-visible{outline:2px solid var(--bs-primary)}
.pc-wctl button[aria-pressed=true]{background:var(--bs-primary);color:var(--pc-on-primary)}
/* Drag handle on the block's left edge and a resize grip on its right edge.
   Both are edit chrome: hidden at rest, shown while the block is hovered or
   holds focus, and faintly visible on touch screens where there is no hover.
   Pointer events do the dragging, so mouse, touch and pen share one path. */
.pc-drag{position:absolute;left:-14px;top:0;z-index:7;width:22px;height:34px;padding:0;border:1px solid #ced4da;border-radius:6px;background:#fff;color:#868e96;font:15px/1 system-ui;cursor:grab;opacity:0;pointer-events:none;touch-action:none}
.pc-block:hover>.pc-drag,.pc-block:focus-within>.pc-drag{opacity:1;pointer-events:auto}
.pc-drag:hover,.pc-drag:focus-visible{color:var(--bs-primary);border-color:var(--bs-primary);outline:2px solid var(--bs-primary);outline-offset:1px}
.pc-drag:active{cursor:grabbing}
.pc-resize{position:absolute;right:-7px;top:0;bottom:0;z-index:7;width:14px;cursor:ew-resize;opacity:0;touch-action:none}
.pc-resize::after{content:"";position:absolute;right:6px;top:0;bottom:0;border-right:3px solid var(--bs-primary);border-radius:2px}
.pc-block:hover>.pc-resize,.pc-block:focus-within>.pc-resize{opacity:.55}
.pc-resize:hover{opacity:1}
@media (hover:none){.pc-drag{opacity:.85;pointer-events:auto}.pc-resize{width:22px;right:-11px;opacity:.35}}
.pc-dragging{opacity:.35}
.pc-ghost{position:fixed;z-index:60;pointer-events:none;opacity:.85;background:#fff;border:2px solid var(--bs-primary);border-radius:6px;box-shadow:0 10px 28px rgba(0,0,0,.22);overflow:hidden}
.pc-drop-line{position:fixed;z-index:59;pointer-events:none;background:var(--bs-primary);border-radius:2px;box-shadow:0 0 0 1px #fff}
.pc-width-readout{position:fixed;z-index:61;pointer-events:none;background:#212529;color:#fff;border-radius:6px;padding:.2rem .55rem;font:600 13px system-ui;transform:translate(-50%,-140%)}
body.pc-drag-active{cursor:grabbing;user-select:none}
body.pc-resize-active{cursor:ew-resize;user-select:none}
.pc-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
/* The break marker is an absolute overlay in the 2.5rem row gap above the row it
   breaks before: zero flow height, invisible at rest, so edit layout matches the
   published page. Hovering the gap or the row below (or keyboard focus) shows a
   dotted line across the gap and a small icon button to remove the break. The hit
   area is the full gap band, shared with the insert zone. */
.pc-break{position:absolute;left:0;right:0;top:-2.5rem;height:2.5rem;opacity:0;pointer-events:none;z-index:8}
.pc-break::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:2px dotted var(--bs-primary)}
.pc-rowwrap:hover .pc-break,.pc-rowwrap:focus-within .pc-break{opacity:1}
.pc-break button{position:absolute;right:.25rem;top:50%;transform:translateY(-50%);border:1px solid var(--bs-primary);background:#fff;color:var(--bs-primary-text-emphasis);border-radius:4px;padding:0 .45rem;font:14px/1.5 system-ui;cursor:pointer;pointer-events:none}
.pc-rowwrap:hover .pc-break button,.pc-rowwrap:focus-within .pc-break button{pointer-events:auto}
.pc-break button:hover,.pc-break button:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);outline:2px solid var(--bs-primary);outline-offset:2px}
[data-pc-field=subtitle]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=heading]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=body]:empty:not(.pc-editing)::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=fact-label]:empty::before,[data-pc-field=fact-value]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=owner-name]:empty::before,[data-pc-field=site-name]:empty::before,[data-pc-field=work-heading]:empty::before,[data-pc-field=caption]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
/* An image with no caption yet: the add-a-caption line is edit chrome, hidden
   at rest so the preview matches the published page, shown while the figure
   is hovered or holds focus. */
.pc-caption-empty{display:none}
[data-pc-figure]:hover .pc-caption-empty,[data-pc-figure]:focus-within .pc-caption-empty{display:block}
/* The remove (×) button on a heading or body field: a plain wrapper holds the field
   and the button, so the button can sit at the field's top-right corner without adding
   height or shifting the text. The wrapper is unstyled; the button only shows while its
   field is hovered or focused, and it lives inside the wrapper, so moving the mouse
   from the field onto the button never makes it vanish. */
.pc-fieldwrap{position:relative}
.pc-field-remove{position:absolute;top:0;right:0;z-index:5;border:1px solid #ced4da;background:#fff;color:#495057;border-radius:4px;padding:0 .35rem;font:14px/1.4 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-fieldwrap:hover .pc-field-remove,.pc-fieldwrap:focus-within .pc-field-remove{opacity:1;pointer-events:auto}
.pc-field-remove:hover,.pc-field-remove:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);border-color:var(--bs-primary);outline:2px solid var(--bs-primary);outline-offset:2px}
/* A block with both its heading and its body removed: still a block in the preview,
   with a note, so the person can click it and add one back. Never in the built site. */
.pc-empty-block{padding:1rem;border:2px dashed #ced4da;border-radius:6px;color:#868e96;font:14px system-ui;text-align:center}
/* Insert zones add no height: each row sits in a wrapper that carries the row's 2.5rem
   margin (the built site keeps that margin on the row, so the spacing is identical), and the
   zone is absolutely positioned over the margin gap above its row, or below the last row.
   Hovering the gap shows the dotted outline across the full content width and one dotted
   rectangle with a centered +, like the Add Fact button, filling the gap strip. Clicking
   it opens a small menu with "Add text block" and "Add image". A page with no blocks gets
   one zone in an empty area instead. */
.pc-rowwrap{position:relative;margin:2.5rem 0}
.pc-rowwrap .pc-row{margin:0}
.pc-insert{position:absolute;left:0;right:0;top:-2.5rem;height:2.5rem;border-radius:6px}
.pc-insert-end{top:auto;bottom:-2.5rem}
.pc-insert:hover,.pc-insert:focus-within{outline:2px dotted var(--bs-primary);outline-offset:3px}
.pc-insert-empty{position:relative;min-height:5rem}
.pc-insert-empty .pc-insert{top:0;bottom:0;height:auto;outline:2px dotted #ced4da;outline-offset:3px}
.pc-insert-empty .pc-insert:hover,.pc-insert-empty .pc-insert:focus-within{outline:2px dotted var(--bs-primary);outline-offset:3px}
.pc-insert-btn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;width:100%;height:100%;border:1px dashed #adb5bd;background:transparent;color:#495057;border-radius:4px;font:20px/1 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-insert:hover .pc-insert-btn,.pc-insert:focus-within .pc-insert-btn,.pc-insert-open .pc-insert-btn{opacity:1;pointer-events:auto}
.pc-insert-btn:hover,.pc-insert-btn:focus-visible{border-color:var(--bs-primary);color:var(--bs-primary-text-emphasis);outline:2px solid var(--bs-primary);outline-offset:2px}
.pc-insert-menu{position:absolute;top:calc(100% + 2px);left:50%;transform:translateX(-50%);min-width:11rem;display:none;background:#fff;border:1px solid #ced4da;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,.15);padding:2px;z-index:10}
.pc-insert-open .pc-insert-menu{display:block}
.pc-insert-menu button{display:block;width:100%;border:0;background:transparent;color:#343a40;padding:.4rem .6rem;border-radius:4px;font:13px system-ui;text-align:left;cursor:pointer}
.pc-insert-menu button:hover,.pc-insert-menu button:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);outline:none}
/* Add Fact and fact remove are edit chrome: hidden at rest so the preview matches
   the published page, shown while the facts row is hovered or holds focus. A header
   with no facts yet has no row to hover, so hovering or tabbing into the header
   itself reveals Add Fact; the empty facts strip collapses so no bordered gap is
   left where the published page has nothing. */
.pc-facts:not(:has([data-pc-field="fact-label"])){margin:0!important;border:0;padding:0}
/* Both fact controls are absolute overlays, like the text-block toolbar:
   revealing them on hover adds no height and shifts nothing. The add cell
   keeps its grid space; on a fact-less header the button overlays the area
   below the collapsed strip instead of expanding it. */
.pc-fact,.pc-add-fact-cell{position:relative}
.pc-add-fact{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;width:100%;min-height:3rem;border:1px dashed #adb5bd;background:rgba(255,255,255,.1);color:#495057;border-radius:4px;font:20px/1 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-facts:hover .pc-add-fact,.pc-facts:focus-within .pc-add-fact,.pc-hero:not(:has([data-pc-field="fact-label"])):hover .pc-add-fact,.pc-head:not(:has([data-pc-field="fact-label"])):hover .pc-add-fact,.pc-hero:not(:has([data-pc-field="fact-label"])):focus-within .pc-add-fact,.pc-head:not(:has([data-pc-field="fact-label"])):focus-within .pc-add-fact{opacity:1;pointer-events:auto}
.pc-add-fact:hover,.pc-add-fact:focus-visible{border-color:var(--bs-primary);color:var(--bs-primary-text-emphasis);outline:2px solid var(--bs-primary);outline-offset:2px}
.pc-fact-remove{position:absolute;top:-.35rem;right:.15rem;z-index:3;display:none;width:1.4rem;height:1.4rem;border:0;background:transparent;color:#868e96;border-radius:4px;padding:0 0 2px;font:16px/1 system-ui;cursor:pointer}
.pc-facts>div:hover .pc-fact-remove,.pc-facts>div:focus-within .pc-fact-remove{display:block}
.pc-fact-remove:hover,.pc-fact-remove:focus-visible{color:var(--bs-primary-text-emphasis);outline:2px solid var(--bs-primary)}
/* Un-edit button over a hand-edited field: absolute overlay, hover/focus only,
   so revealing it shifts nothing. The anchor wraps only edited fields. */
.pc-release-anchor{position:relative;display:block}
.pc-release-inline{display:inline-block}
.pc-release{position:absolute;top:-.55rem;right:-.55rem;z-index:6;width:1.45rem;height:1.45rem;border:1px solid #ced4da;background:#fff;color:#495057;border-radius:999px;padding:0 0 2px;font:15px/1 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-release-anchor:hover .pc-release,.pc-release-anchor:focus-within .pc-release{opacity:1;pointer-events:auto}
.pc-release:hover,.pc-release:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);border-color:var(--bs-primary);outline:2px solid var(--bs-primary);outline-offset:2px;opacity:1;pointer-events:auto}
.pc-fact .pc-release{right:1.35rem}
`;
export const EDIT_CSS = EDIT_PREVIEW_CSS + WIDTH_BAR_CSS;
