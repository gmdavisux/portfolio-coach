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
.pc-content{max-width:960px}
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
.pc-wctl{position:absolute;left:0;right:auto;bottom:100%;top:auto;margin-bottom:4px;display:flex;flex-wrap:nowrap;align-items:center;gap:2px;z-index:6;background:#fff;border:1px solid #ced4da;border-radius:6px;padding:2px;font:12px system-ui;white-space:nowrap;opacity:0;transition:opacity .1s;overflow:visible}
.pc-block:hover>.pc-wctl,.pc-block:focus-within>.pc-wctl{opacity:1}
.pc-wctl button{border:0;background:transparent;color:#343a40;padding:.15rem .5rem;border-radius:4px;font:inherit;cursor:pointer}
.pc-wctl button:focus-visible{outline:2px solid var(--bs-primary)}
.pc-wctl button[aria-pressed=true]{background:var(--bs-primary);color:var(--pc-on-primary)}
.pc-block:not(.pc-w-12){outline:1px dotted #ced4da;outline-offset:6px}
.pc-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.pc-break{display:flex;align-items:center;gap:.75rem;margin:1rem 0;padding:.25rem .5rem;border-top:3px dashed var(--bs-primary);font:13px system-ui;color:var(--bs-primary-text-emphasis)}
.pc-break-label{font-weight:600}
.pc-break button{border:1px solid var(--bs-primary);background:#fff;color:var(--bs-primary-text-emphasis);border-radius:4px;padding:.1rem .5rem;font:inherit;cursor:pointer}
.pc-break button:hover,.pc-break button:focus-visible{background:var(--bs-primary);color:var(--pc-on-primary);outline:2px solid var(--bs-primary);outline-offset:2px}
[data-pc-field=subtitle]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
`;
export const EDIT_CSS = EDIT_PREVIEW_CSS + WIDTH_BAR_CSS;
