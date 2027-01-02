// Theme for generated sites: Benchdog's own CSS, no framework. Classic look,
// extracted from the previous framework-based rendering with the same measures:
// wide 1140px, text 960px, 1.5rem gutters, 2rem row gap. Colors come from
// style.ts as --pc-* variables on :root.
import { WIDTH_BAR_CSS } from './width-bar.ts';
export const SITE_CSS = `:root{--pc-image-outline:rgb(240,239,234);--pc-radius:.375rem;--pc-border:#dee2e6}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;padding-top:56px;display:flex;flex-direction:column;min-height:100vh;min-height:100dvh;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:1rem;font-weight:400;color:var(--pc-ink);line-height:1.65;background:var(--pc-paper);-webkit-text-size-adjust:100%}
main{flex:1 0 auto}
h1,h2,h3,h4,h5,h6{margin-top:0;margin-bottom:.5rem;font-weight:500;line-height:1.2}
p{margin-top:0;margin-bottom:1rem}
ul{margin-top:0;margin-bottom:1rem;padding-left:2rem}
a{color:var(--pc-link);text-decoration:underline}
a:hover{color:var(--pc-link-hover)}
strong{font-weight:bolder}
img{vertical-align:middle}
button{font-family:inherit;font-size:inherit;line-height:inherit}
::selection{background:rgba(var(--pc-primary-rgb),.25)}
:focus-visible{outline:2px solid var(--pc-focus-ring);outline-offset:2px}
.pc-container,.pc-container-fluid{width:100%;padding-right:.75rem;padding-left:.75rem;margin-right:auto;margin-left:auto}
@media (min-width:576px){.pc-container{max-width:540px}}
@media (min-width:768px){.pc-container{max-width:720px}}
@media (min-width:992px){.pc-container{max-width:960px}}
@media (min-width:1200px){.pc-container{max-width:1140px}}
.pc-content{max-width:960px;margin:0 auto}
.pc-pager{max-width:960px;margin:3rem auto;display:flex;justify-content:space-between;gap:1rem}
.header{background:var(--pc-band)}
.pc-fixed-top{position:fixed;top:0;right:0;left:0;z-index:1030}
.pc-navbar{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:.5rem 0}
.pc-navbar-inner{display:flex;flex-wrap:inherit;align-items:center;justify-content:space-between}
.pc-brand{font-weight:600;letter-spacing:.02em;font-size:1.25rem;color:var(--pc-on-band);text-decoration:none;padding:.3125rem 0;margin-right:1rem;white-space:nowrap}
.pc-brand:hover,.pc-brand:focus{color:var(--pc-on-band)}
.pc-brand{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:.45rem;min-width:0;max-width:calc(100% - 3.5rem);white-space:normal}
.pc-brand-owner,.pc-brand-studio{overflow-wrap:anywhere}
.pc-brand-studio{color:var(--pc-on-band-muted);font-size:.86em;font-weight:500;letter-spacing:0}
.pc-nav-toggler{padding:.25rem .75rem;font-size:1.25rem;line-height:1;color:var(--pc-on-band-muted);background:transparent;border:1px solid var(--pc-on-band-muted);border-radius:.375rem;cursor:pointer}
.pc-nav-toggler-icon{display:inline-block;width:1.5em;height:1.5em;vertical-align:middle;background-image:url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='rgba(255,255,255,0.55)' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e");background-repeat:no-repeat;background-position:center;background-size:100%}
.pc-nav-collapse{flex-basis:100%;flex-grow:1;align-items:center;display:none}
.pc-nav-collapse.pc-open{display:block}
.pc-nav-list{display:flex;flex-direction:column;padding-left:0;margin-bottom:0;list-style:none}
.pc-nav-link{display:block;padding:.5rem 0;color:var(--pc-on-band-muted);text-decoration:none}
.pc-nav-link:hover,.pc-nav-link:focus{color:var(--pc-on-band)}
.pc-nav-link.active{color:var(--pc-on-band)}
@media (min-width:768px){.pc-nav-toggler{display:none}.pc-nav-collapse{display:flex!important;flex-basis:auto}.pc-nav-list{flex-direction:row;margin-left:auto}.pc-nav-link{padding-right:.5rem;padding-left:.5rem}}
.pc-dropdown{position:relative}
.pc-dropdown-toggle::after{display:inline-block;margin-left:.255em;vertical-align:.255em;content:"";border-top:.3em solid;border-right:.3em solid transparent;border-bottom:0;border-left:.3em solid transparent}
.pc-dropdown-menu{position:absolute;top:100%;left:0;z-index:1000;display:none;min-width:10rem;padding:.5rem 0;margin:0;font-size:1rem;color:var(--pc-ink);text-align:left;list-style:none;background:var(--pc-surface);border:1px solid var(--pc-border);border-radius:.375rem;box-shadow:0 .5rem 1rem rgba(0,0,0,.15)}
.pc-dropdown-menu.pc-open{display:block}
.pc-dropdown-item{display:block;width:100%;padding:.25rem 1rem;font-weight:400;color:var(--pc-ink);text-decoration:none;white-space:nowrap;background:transparent;border:0}
.pc-dropdown-item:hover,.pc-dropdown-item:focus{color:var(--pc-ink);background:color-mix(in srgb,var(--pc-ink) 7%,var(--pc-surface))}
.pc-dropdown-item.active{color:var(--pc-btn-color);background:var(--pc-primary)}
.pc-hero{background:var(--pc-band);color:var(--pc-on-band);padding:3rem 0}
.pc-hero-row{padding:1rem 0}
@media (min-width:992px){.pc-hero-text{width:calc(75% - 6px)}}
.pc-hero h1{letter-spacing:-.015em;line-height:1.08}
.pc-headline{letter-spacing:-.015em;line-height:1.1;font-weight:700;margin-bottom:.5rem}
.pc-display-home{font-size:clamp(1.425rem,1.425rem + 2.1vw,3rem)}
.pc-display-page{font-size:clamp(1.375rem,1.375rem + 1.5vw,2.5rem)}
.pc-lede{font-size:1.25rem;margin-bottom:.5rem}
.pc-lede p{margin-bottom:.5rem}
.pc-muted{color:var(--pc-muted)}
.pc-hero .pc-subtitle,.pc-hero .pc-lede{color:var(--pc-on-band-muted)}
.pc-head{padding-top:2.5rem}
.pc-subtitle{font-size:1.15rem;font-weight:500;margin-bottom:1rem}
.pc-page-pad{padding-top:3rem;padding-bottom:3rem}
.pc-h5{font-size:1.25rem;font-weight:700}
.pc-h6{font-size:1rem;font-weight:700}
.pc-uppercase{text-transform:uppercase}
.pc-lead{font-size:1.25rem;font-weight:300}
.pc-small{font-size:.875em}
.pc-mb-1{margin-bottom:.25rem}
.pc-list-unstyled{padding-left:0;list-style:none}
/* Grid rows. The 0.75rem side padding plus 1.5rem column gap reproduces the
   old flex-column content boxes exactly: a span-N block's content width is
   unchanged at every width, so Classic measures do not drift. */
.pc-row{display:grid;grid-template-columns:repeat(12,1fr);column-gap:1.5rem;padding:1.5rem .75rem 0;margin:2rem 0}
.pc-col{grid-column:span 12;min-width:0}
@media (min-width:992px){.pc-w-1{grid-column:span 1}.pc-w-2{grid-column:span 2}.pc-w-3{grid-column:span 3}.pc-w-4{grid-column:span 4}.pc-w-5{grid-column:span 5}.pc-w-6{grid-column:span 6}.pc-w-7{grid-column:span 7}.pc-w-8{grid-column:span 8}.pc-w-9{grid-column:span 9}.pc-w-10{grid-column:span 10}.pc-w-11{grid-column:span 11}.pc-w-12{grid-column:span 12}}
/* Body layout columns. A one-block column is display:contents, so the
   block itself remains the row's grid item and migrated pages keep
   their exact legacy geometry. A stacked column is the grid item
   (pc-col pc-w-N): natural heights, top-aligned, no cropping to align
   column bottoms. The stack gap matches today's 56px row separation
   until the rhythm controls land. On narrow screens columns stack
   column by column in DOM order with the same separation. */
.pc-layout-col{display:contents}
.pc-layout-stack{display:flex;flex-direction:column;gap:3.5rem;align-self:start}
@media (max-width:991px){.pc-row-stacked{row-gap:3.5rem}}
/* The header section: headline, subtitle, intro, and any blocks added
   into the header are items in one 12-column row, their own section.
   Body rows below never wrap onto it. A field with no width set keeps
   the design's default span (.pc-head-default rules per design below);
   a set width is a plain pc-w-N span, like a body block. */
.pc-head-section{position:relative}
.pc-head-row{display:grid;grid-template-columns:repeat(12,1fr);column-gap:1.5rem;align-items:start}
.pc-head-row .pc-ov-bleed{grid-column:1/-1}
.pc-hero .pc-head-row{padding:1rem 0}
@media (min-width:992px){.pc-hero .pc-head-headline.pc-head-default{grid-column:1/span 6}.pc-hero .pc-head-subtitle.pc-head-default,.pc-hero .pc-head-lede.pc-head-default{grid-column:1/span 9}.pc-head .pc-head-headline.pc-head-default{grid-column:1/span 7}}
.pc-section{margin:3rem auto}
.pc-block .pc-figure{margin:0}
.pc-text h2{font-size:1.5rem;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin-bottom:1rem}
.pc-section h2{font-size:1.5rem;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin-bottom:1rem}
.pc-body a:not(.pc-btn),.pc-content a:not(.pc-btn){color:var(--pc-link)}
.pc-body a:not(.pc-btn):hover,.pc-content a:not(.pc-btn):hover{color:var(--pc-link-hover)}
.pc-figure{margin:1.5rem 0}
.pc-img{max-width:100%;height:auto;border-radius:var(--pc-radius)}
.pc-placeholder{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.5rem;min-height:220px;padding:1.5rem;text-align:center;border:2px dashed var(--pc-border);border-radius:.5rem;background:repeating-linear-gradient(45deg,var(--pc-placeholder-bg),var(--pc-placeholder-bg) 12px,var(--pc-placeholder-stripe) 12px,var(--pc-placeholder-stripe) 24px);color:var(--pc-muted)}
.pc-placeholder-tag{font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--pc-link)}
.pc-cards{display:grid;grid-template-columns:1fr;gap:1.5rem;margin:0 -.75rem;padding:0 .75rem}
@media (min-width:768px){.pc-cards{grid-template-columns:repeat(2,1fr)}}
@media (min-width:992px){.pc-cards{grid-template-columns:repeat(3,1fr)}}
@supports (grid-template-columns:1fr){.pc-section{container-type:inline-size}@container (min-width:660px){.pc-cards{grid-template-columns:repeat(2,1fr)}}@container (min-width:900px){.pc-cards{grid-template-columns:repeat(3,1fr)}}}
.pc-card{display:flex;flex-direction:column;height:100%;color:inherit;text-decoration:none;background:var(--pc-surface);border:1px solid var(--pc-border);border-radius:var(--pc-radius);overflow:hidden;transition:transform .15s ease,box-shadow .15s ease}
.pc-card:hover{transform:translateY(-3px);box-shadow:0 .5rem 1.25rem rgba(0,0,0,.12)}
.pc-card-img{width:100%;aspect-ratio:1/1;object-fit:cover}
.pc-card-ph{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;background:var(--pc-placeholder-stripe);color:var(--pc-muted);font-weight:600}
.pc-card-body{flex:1 1 auto;padding:1rem}
.pc-card-title{font-size:1.25rem;margin-bottom:.5rem}
.pc-card-text{margin-bottom:1rem}
.pc-caption{margin-top:.5rem;font-size:.9rem;color:var(--pc-muted)}
.pc-img-outline{border:1px solid var(--pc-image-outline)}
.pc-crop{position:relative;display:block;overflow:hidden;border-radius:var(--pc-radius)}
.pc-crop img{position:absolute;height:auto;max-width:none}
.pc-btn{display:inline-block;padding:.375rem .75rem;font-size:1rem;font-weight:400;line-height:1.5;color:var(--pc-ink);text-align:center;text-decoration:none;vertical-align:middle;cursor:pointer;background:transparent;border:1px solid transparent;border-radius:var(--pc-radius);transition:color .15s ease,background-color .15s ease,border-color .15s ease,box-shadow .15s ease}
.pc-btn-lg{padding:.5rem 1rem;font-size:1.25rem;border-radius:.5rem}
.pc-btn-primary{color:var(--pc-btn-color);background:var(--pc-btn-bg);border-color:var(--pc-btn-border)}
.pc-btn-primary:hover{color:var(--pc-btn-color);background:var(--pc-btn-hover-bg);border-color:var(--pc-btn-hover-border)}
.pc-btn-primary:active{color:var(--pc-btn-color);background:var(--pc-btn-active-bg);border-color:var(--pc-btn-active-border)}
.pc-btn-outline{color:var(--pc-muted);border-color:var(--pc-muted)}
.pc-btn-outline:hover{color:var(--pc-paper);background:var(--pc-muted);border-color:var(--pc-muted)}
.pc-btn:focus-visible{outline:0;box-shadow:0 0 0 .25rem rgba(var(--pc-primary-rgb),.25)}
.site-footer{margin-top:auto;background:var(--pc-band);color:var(--pc-on-band-muted);padding:1.5rem 0}
.pc-footer-inner{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem;font-size:.875em}
/* Inspector bleed: full-width background on wide screens, derives away
   on small screens. Reading order never changes. */
@media (min-width:768px){.pc-ov-bleed{width:100vw;margin-left:calc(50% - 50vw);padding-left:max(1.5rem,calc((100vw - 960px)/2));padding-right:max(1.5rem,calc((100vw - 960px)/2));position:relative}}
@media print{
.header,.pc-pager,.pc-nav-toggler{display:none!important}
body{display:block;min-height:0;padding-top:0;background:#fff!important;color:#000!important}
main,.pc-container,.pc-content{max-width:none!important}
.pc-hero,.pc-head{background:#fff!important;color:#000!important;padding-top:0!important}
.pc-hero *,.pc-head *{color:#000!important}
.pc-row{display:block!important;margin:1rem 0!important}
.pc-layout-stack{display:block!important}
.pc-block{width:100%!important;max-width:none!important;transform:none!important;margin-left:0!important;margin-right:0!important;left:auto!important;right:auto!important}
figure{margin-left:0!important;margin-right:0!important;display:block!important;width:100%!important}
.pc-caption,figcaption{padding-left:0!important;padding-right:0!important;width:auto!important;max-width:none!important}
.pc-crop{aspect-ratio:auto!important}
.pc-crop img{position:static!important;width:100%!important;height:auto!important}
h1,h2,h3,h4,h5{break-after:avoid;color:#000!important}
p,li{orphans:3;widows:3}
figure,.pc-card{break-inside:avoid}
img{max-width:100%!important}
a{color:#000!important;text-decoration:underline}
a[href^="http"]::after,a[href^="mailto:"]::after{content:" (" attr(href) ")";font-size:.85em;word-break:break-all}
.site-footer{display:block!important;background:#fff!important;color:#000!important;border-top:1px solid #999;padding:.5rem 0;font-size:.85em}
.site-footer *{color:#000!important}
}
`;


/** Editorial preset: the portfolio as a magazine. Serif display, warm paper,
 *  hairline rules instead of cards and bands, index listing.
 *  Layered over the Classic base; every rule is scoped to the design class
 *  on <body>, so Classic output is byte-identical with or without it.
 *  Deliberate breaks, earned by the premise: listing numbers (curated order
 *  is information) and serif display with italic accents. No kickers, no
 *  gradient text, no glass, no side stripes. */
export const EDITORIAL_CSS = `
.pc-design-editorial{--pc-rule:color-mix(in srgb,var(--pc-brand) 40%,transparent);line-height:1.7}
.pc-design-editorial .header{background:var(--pc-paper);border-bottom:1px solid var(--pc-rule)}
.pc-design-editorial .pc-navbar{padding:.9rem 0}
.pc-design-editorial .pc-brand{color:var(--pc-brand);font-size:1rem;font-weight:400;letter-spacing:.14em;text-transform:uppercase}
.pc-design-editorial .pc-brand:hover,.pc-design-editorial .pc-brand:focus{color:var(--pc-link)}
.pc-design-editorial .pc-brand-studio{color:var(--pc-muted)}
.pc-design-editorial .pc-nav-link{color:var(--pc-muted);font-size:.85rem;letter-spacing:.12em;text-transform:uppercase}
.pc-design-editorial .pc-nav-link:hover,.pc-design-editorial .pc-nav-link:focus{color:var(--pc-link)}
.pc-design-editorial .pc-nav-link.active{color:var(--pc-ink);text-decoration:underline;text-underline-offset:.35em}
.pc-design-editorial .pc-nav-toggler{color:var(--pc-ink);border-color:var(--pc-rule)}
.pc-design-editorial .pc-dropdown-menu{background:var(--pc-paper);border:1px solid var(--pc-rule);border-radius:0;box-shadow:none}
.pc-design-editorial .pc-dropdown-item{color:var(--pc-ink)}
.pc-design-editorial .pc-dropdown-item:hover,.pc-design-editorial .pc-dropdown-item:focus{background:color-mix(in srgb,var(--pc-ink) 7%,var(--pc-surface));color:var(--pc-link)}
.pc-design-editorial .pc-dropdown-item.active{background:transparent;color:var(--pc-link)}
.pc-design-editorial .pc-ed-head{padding-top:4.5rem;padding-bottom:1rem}
.pc-design-editorial .pc-headline{font-size:clamp(2.4rem,1.6rem + 3.4vw,4.4rem);font-weight:400;letter-spacing:-.02em;line-height:1.04;margin-bottom:1.5rem}
.pc-design-editorial .pc-head-subtitle.pc-head-default,.pc-design-editorial .pc-head-lede.pc-head-default{border-top:1px solid var(--pc-rule);padding-top:1rem}
@media (max-width:991px){.pc-design-editorial .pc-head-row:has(.pc-head-subtitle) .pc-head-lede.pc-head-default{border-top:0;padding-top:.5rem}}
@media (min-width:992px){.pc-design-editorial .pc-head-headline.pc-head-default{grid-column:1/span 8}.pc-design-editorial .pc-head-subtitle.pc-head-default{grid-column:1/span 5}.pc-design-editorial .pc-head-lede.pc-head-default{grid-column:6/span 7}}
.pc-design-editorial .pc-subtitle{font-size:1.05rem;font-style:italic;font-weight:400;margin-bottom:0}
.pc-design-editorial .pc-lede{font-size:1.2rem;line-height:1.6}
.pc-design-editorial .pc-content{max-width:880px}
.pc-design-editorial .pc-text h2,.pc-design-editorial .pc-section h2{font-size:1.7rem;font-weight:400;letter-spacing:-.01em;margin-top:1rem}
.pc-design-editorial .pc-h5{font-size:1.25rem;font-weight:400;font-style:italic}
.pc-design-editorial .pc-h6{font-size:.85rem;font-weight:400;letter-spacing:.12em;text-transform:uppercase}
.pc-design-editorial .pc-caption{font-style:italic;opacity:1;color:var(--pc-muted)}
.pc-design-editorial .pc-img,.pc-design-editorial .pc-crop,.pc-design-editorial .pc-placeholder{border-radius:0}
.pc-design-editorial .pc-placeholder{background:transparent;border:1px dashed var(--pc-rule)}
.pc-design-editorial .pc-section{margin:4rem auto}
.pc-design-editorial .pc-index{max-width:960px}
.pc-design-editorial .pc-index h2{border-bottom:2px solid var(--pc-brand);padding-bottom:.75rem;margin-bottom:0}
.pc-design-editorial .pc-index-list{list-style:none;margin:0;padding:0}
.pc-design-editorial .pc-index-row{display:grid;grid-template-columns:1fr;column-gap:1.25rem;align-items:start;padding:1.4rem 0;border-bottom:1px solid var(--pc-rule);color:inherit;text-decoration:none}
@media (min-width:768px){.pc-design-editorial .pc-index-row{grid-template-columns:1fr 10rem;column-gap:2rem}}
.pc-design-editorial .pc-index-title{font-size:clamp(1.5rem,1.2rem + 1.2vw,2.1rem);font-weight:400;letter-spacing:-.015em;line-height:1.15;margin-bottom:.35rem}
.pc-design-editorial .pc-index-row:hover .pc-index-title,.pc-design-editorial .pc-index-row:focus-visible .pc-index-title{color:var(--pc-link)}
.pc-design-editorial .pc-index-text{color:var(--pc-muted);margin-bottom:0;max-width:56ch}
.pc-design-editorial .pc-index-thumb{display:none}
@media (min-width:768px){.pc-design-editorial .pc-index-thumb{display:block;width:10rem;aspect-ratio:4/3;object-fit:cover}}
.pc-design-editorial .pc-index-ph{display:none}
@media (min-width:768px){.pc-design-editorial .pc-index-ph{display:flex;align-items:center;justify-content:center;width:10rem;aspect-ratio:4/3;border:1px solid var(--pc-rule);color:var(--pc-muted);font-style:italic;padding:.5rem;text-align:center}}
.pc-design-editorial .pc-btn{border-radius:0}
.pc-design-editorial .pc-pager{border-top:1px solid var(--pc-rule);padding-top:1.5rem}
.pc-design-editorial .pc-pager .pc-btn{border-color:transparent;color:var(--pc-ink);font-style:italic;padding-left:0;padding-right:0}
.pc-design-editorial .pc-pager .pc-btn:hover{background:transparent;color:var(--pc-link)}
.pc-design-editorial .site-footer{background:var(--pc-paper);color:var(--pc-muted);border-top:1px solid var(--pc-rule)}
.pc-design-editorial .pc-footer-name{color:var(--pc-brand)}
@media (max-width:767px){.pc-design-editorial{padding-top:0}.pc-design-editorial .header{position:static}.pc-design-editorial .pc-brand{font-size:.9rem;letter-spacing:.08em}.pc-design-editorial .pc-ed-head{padding-top:2.5rem}}
@media print{.pc-design-editorial .pc-ed-head{padding-top:0}}
`;


/** Gallery preset: the portfolio as an exhibition. Pictures carry it, text
 *  gets out of the way. Warm-white field, near-black ink, minimal corner
 *  nav with no bar, one huge uppercase statement, alternating offset
 *  exhibits at varied widths, full-bleed image breaks on case studies,
 *  captions small and quiet. Layered over the Classic base; every rule is
 *  scoped to the design class on <body>, so Classic and Editorial output
 *  are byte-identical with or without it. Deliberate breaks, earned by the
 *  premise: oversized display type (capped at 6rem, tracking no tighter
 *  than -0.03em) and offset/bleed composition. Offset is CSS only and
 *  derives away on phones; reading order never changes. No kickers, no
 *  gradient text, no glass, no icon-card grid. */
export const GALLERY_CSS = `
.pc-design-gallery{overflow-x:clip;--pc-rule:color-mix(in srgb,var(--pc-brand) 35%,transparent);--pc-gal-muted:var(--pc-muted);padding-top:0;line-height:1.6}
.pc-design-gallery .header{position:static;background:var(--pc-paper)}
.pc-design-gallery .pc-navbar{padding:1.25rem 0}
.pc-design-gallery .pc-navbar-inner{flex-wrap:nowrap}
.pc-design-gallery .pc-brand{flex:1 1 auto;min-width:0}
.pc-design-gallery .pc-brand-studio{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc-design-gallery .pc-brand{color:var(--pc-brand);font-size:.95rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.pc-design-gallery .pc-brand:hover,.pc-design-gallery .pc-brand:focus{color:var(--pc-link)}
.pc-design-gallery .pc-brand-studio{color:var(--pc-muted)}
.pc-design-gallery .pc-nav-link{color:var(--pc-gal-muted);font-size:.85rem;font-weight:600;letter-spacing:.08em;text-transform:uppercase}
.pc-design-gallery .pc-nav-link:hover,.pc-design-gallery .pc-nav-link:focus{color:var(--pc-link)}
.pc-design-gallery .pc-nav-link.active{color:var(--pc-ink);text-decoration:underline;text-underline-offset:.35em}
.pc-design-gallery .pc-nav-toggler{color:var(--pc-ink);border-color:var(--pc-rule);border-radius:0}
.pc-design-gallery .pc-dropdown-menu{background:var(--pc-paper);border:1px solid var(--pc-rule);border-radius:0;box-shadow:none}
.pc-design-gallery .pc-dropdown-item{color:var(--pc-ink)}
.pc-design-gallery .pc-dropdown-item:hover,.pc-design-gallery .pc-dropdown-item:focus{background:color-mix(in srgb,var(--pc-ink) 7%,var(--pc-surface));color:var(--pc-link)}
.pc-design-gallery .pc-dropdown-item.active{background:transparent;color:var(--pc-link)}
.pc-design-gallery .pc-gal-head{padding-top:4rem;padding-bottom:2rem}
.pc-design-gallery .pc-headline{text-transform:uppercase;font-weight:800;letter-spacing:-.03em;line-height:.98;margin-bottom:2rem}
.pc-design-gallery .pc-display-home{font-size:clamp(2.8rem,1.8rem + 6vw,6rem)}
.pc-design-gallery .pc-display-page{font-size:clamp(2.2rem,1.6rem + 3.5vw,4rem)}
@media (min-width:992px){.pc-design-gallery .pc-head-headline.pc-head-default{grid-column:1/span 8}.pc-design-gallery .pc-head-headline.pc-head-default:has(.pc-display-page){grid-column:1/span 7}.pc-design-gallery .pc-head-subtitle.pc-head-default,.pc-design-gallery .pc-head-lede.pc-head-default{grid-column:7/span 6}}
.pc-design-gallery .pc-subtitle{font-size:1.05rem;font-weight:600;color:var(--pc-gal-muted);margin-bottom:.75rem}
.pc-design-gallery .pc-lede{font-size:1.25rem;line-height:1.55}
.pc-design-gallery .pc-content{max-width:1100px}
.pc-design-gallery .pc-row{row-gap:2rem}
.pc-design-gallery .pc-text h2,.pc-design-gallery .pc-section h2{font-size:2rem;font-weight:800;letter-spacing:-.02em;line-height:1.05;margin-top:1rem;margin-bottom:1rem}
.pc-design-gallery .pc-h5{font-size:1.25rem;font-weight:700;letter-spacing:-.01em}
.pc-design-gallery .pc-h6{font-size:.85rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
.pc-design-gallery .pc-caption{font-size:.85rem;opacity:1;color:var(--pc-gal-muted)}
.pc-design-gallery .pc-img,.pc-design-gallery .pc-crop,.pc-design-gallery .pc-placeholder{border-radius:0}
.pc-design-gallery .pc-placeholder{background:transparent;border:1px dashed var(--pc-rule);color:var(--pc-gal-muted)}
.pc-design-gallery .pc-section{margin:4.5rem auto}
.pc-design-gallery .pc-gal-work h2{margin-bottom:2.5rem}
.pc-design-gallery .pc-gal-list{display:grid;grid-template-columns:repeat(12,1fr);column-gap:1.5rem;row-gap:4rem}
.pc-design-gallery .pc-gal-item{grid-column:1/-1;display:block;color:inherit;text-decoration:none;min-width:0}
@media (min-width:768px){
.pc-design-gallery .pc-gal-item:nth-child(3n+1){grid-column:1/span 8}
.pc-design-gallery .pc-gal-item:nth-child(3n+2){grid-column:6/span 7}
.pc-design-gallery .pc-gal-item:nth-child(3n){grid-column:3/span 9}
}
.pc-design-gallery .pc-gal-media{display:block;padding:clamp(1rem,3vw,2.5rem);background:color-mix(in srgb,var(--pc-primary) 12%,var(--pc-paper))}
.pc-design-gallery .pc-gal-img{display:block;width:100%;aspect-ratio:16/10}
.pc-design-gallery .pc-gal-ph{display:flex;align-items:center;justify-content:center;aspect-ratio:16/10;color:var(--pc-gal-muted);font-weight:600;padding:1rem;text-align:center}
.pc-design-gallery .pc-gal-main{display:block;padding-top:1.25rem;border-top:2px solid var(--pc-brand);margin-top:1.25rem}
.pc-design-gallery .pc-gal-title{font-size:clamp(1.6rem,1.3rem + 1.4vw,2.4rem);font-weight:800;letter-spacing:-.02em;line-height:1.08;margin-bottom:.5rem}
.pc-design-gallery .pc-gal-item:hover .pc-gal-title,.pc-design-gallery .pc-gal-item:focus-visible .pc-gal-title{color:var(--pc-link)}
.pc-design-gallery .pc-gal-text{color:var(--pc-gal-muted);margin-bottom:0;max-width:56ch}
@media (min-width:768px){
.pc-design-gallery .pc-gal-break{width:100vw;margin-left:calc(50% - 50vw);position:relative}
.pc-design-gallery .pc-gal-break .pc-figure{margin:0}
.pc-design-gallery .pc-gal-break .pc-img,.pc-design-gallery .pc-gal-break .pc-crop,.pc-design-gallery .pc-gal-break .pc-placeholder{width:100%}
.pc-design-gallery .pc-gal-break .pc-caption{padding-left:max(1.5rem,calc((100vw - 1100px)/2));padding-right:max(1.5rem,calc((100vw - 1100px)/2))}
}
.pc-design-gallery .pc-btn{border-radius:0}
.pc-design-gallery .pc-pager{max-width:1100px;border-top:1px solid var(--pc-rule);padding-top:1.5rem}
.pc-design-gallery .pc-pager .pc-btn{border-color:transparent;color:var(--pc-ink);font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:.85rem;padding-left:0;padding-right:0}
.pc-design-gallery .pc-pager .pc-btn:hover{background:transparent;color:var(--pc-link)}
.pc-design-gallery .site-footer{background:var(--pc-paper);color:var(--pc-gal-muted);border-top:1px solid var(--pc-rule)}
.pc-design-gallery .pc-footer-name{color:var(--pc-brand)}
@media (max-width:767px){.pc-design-gallery .pc-gal-head{padding-top:2.5rem}.pc-design-gallery .pc-gal-list{row-gap:3rem}}
@media print{.pc-design-gallery .pc-gal-head{padding-top:0}}
`;

/** Index preset: the portfolio as a catalog/workbench. Dense, systematic,
 *  everything labeled, nothing decorated. Table-row nav, spec-sheet intro
 *  beside the statement, a true table listing, sticky spec rail on case
 *  studies, oversized footer name. Layered over the Classic base; every
 *  rule is scoped to the design class on <body>, so Classic, Editorial,
 *  and Gallery output are byte-identical with or without it. Deliberate
 *  breaks, earned by the catalog premise: monospace for labels and table
 *  data only (never headlines or body), hard 1px borders, zero radius,
 *  dense table, listing numbers (curated order is information). No
 *  kickers, no gradient text, no glass, no icon-card grid, no hard offset
 *  shadows. */
export const INDEX_CSS = `
.pc-design-index{--pc-rule:color-mix(in srgb,var(--pc-brand) 55%,transparent);--pc-cat-muted:var(--pc-muted);--pc-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;padding-top:0;line-height:1.55}
.pc-design-index .header{position:static;background:var(--pc-paper);border-bottom:1px solid var(--pc-brand)}
.pc-design-index .pc-navbar{padding:0}
.pc-design-index .pc-navbar-inner{align-items:stretch}
.pc-design-index .pc-brand{display:flex;align-items:center;color:var(--pc-brand);font-size:1rem;font-weight:700;letter-spacing:.02em;text-transform:uppercase;padding:.8rem 1rem .8rem 0;margin-right:0;border-right:1px solid var(--pc-brand)}
.pc-design-index .pc-brand:hover,.pc-design-index .pc-brand:focus{color:var(--pc-link)}
.pc-design-index .pc-brand-studio{color:var(--pc-muted)}
.pc-design-index .pc-nav-list{height:100%}
.pc-design-index .pc-nav-item{display:flex}
.pc-design-index .pc-nav-link{display:flex;align-items:center;color:var(--pc-cat-muted);font-family:var(--pc-mono);font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;padding:.8rem 1rem;border-left:1px solid var(--pc-rule)}
.pc-design-index .pc-nav-link:hover,.pc-design-index .pc-nav-link:focus{color:var(--pc-link);background:color-mix(in srgb,var(--pc-primary) 7%,var(--pc-paper))}
.pc-design-index .pc-nav-link.active{color:var(--pc-ink);box-shadow:inset 0 -3px 0 var(--pc-primary)}
.pc-design-index .pc-nav-toggler{color:var(--pc-ink);border-color:var(--pc-ink);border-radius:0;align-self:center}
.pc-design-index .pc-dropdown-menu{background:var(--pc-paper);border:1px solid var(--pc-ink);border-radius:0;box-shadow:none}
.pc-design-index .pc-dropdown-item{color:var(--pc-ink);font-family:var(--pc-mono);font-size:.85rem}
.pc-design-index .pc-dropdown-item:hover,.pc-design-index .pc-dropdown-item:focus{background:color-mix(in srgb,var(--pc-primary) 7%,var(--pc-paper));color:var(--pc-link)}
.pc-design-index .pc-dropdown-item.active{background:transparent;color:var(--pc-link)}
.pc-design-index .pc-cat-head{padding-top:3rem;padding-bottom:2.5rem;border-bottom:2px solid var(--pc-ink)}
@media (min-width:992px){.pc-design-index .pc-head-headline.pc-head-default{grid-column:1/span 6}.pc-design-index .pc-cat-head:has(.pc-head-spec) .pc-head-subtitle.pc-head-default,.pc-design-index .pc-cat-head:has(.pc-head-spec) .pc-head-lede.pc-head-default{grid-column:1/span 7}.pc-design-index .pc-head-spec{grid-column:8/span 5;grid-row:1/span 3}}
.pc-design-index .pc-headline{font-size:clamp(2.4rem,1.7rem + 3.2vw,4.6rem);font-weight:800;letter-spacing:-.03em;line-height:1.02;margin-bottom:1.25rem}
.pc-design-index .pc-subtitle{font-size:1.1rem;font-weight:600;color:var(--pc-cat-muted);margin-bottom:.75rem}
.pc-design-index .pc-lede{font-size:1.15rem;line-height:1.55}
.pc-design-index .pc-cat-spec{border-top:1px solid var(--pc-ink);align-self:start}
.pc-design-index .pc-cat-spec-row{display:grid;grid-template-columns:8.5rem 1fr;column-gap:1rem;padding:.6rem 0;border-bottom:1px solid var(--pc-rule)}
.pc-design-index .pc-cat-spec-label{font-family:var(--pc-mono);font-size:.75rem;letter-spacing:.1em;text-transform:uppercase;color:var(--pc-cat-muted);padding-top:.2rem}
.pc-design-index .pc-cat-spec-value{font-weight:600;overflow-wrap:anywhere}
.pc-design-index .pc-content{max-width:1140px}
.pc-design-index .pc-row{row-gap:1.5rem}
.pc-design-index .pc-text h2,.pc-design-index .pc-section h2{font-size:1.6rem;font-weight:800;letter-spacing:-.02em;line-height:1.1;margin-top:1rem;margin-bottom:.9rem}
.pc-design-index .pc-h5{font-size:1.2rem;font-weight:700;letter-spacing:-.01em}
.pc-design-index .pc-h6{font-family:var(--pc-mono);font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
.pc-design-index .pc-caption{font-family:var(--pc-mono);font-size:.8rem;opacity:1;color:var(--pc-cat-muted)}
.pc-design-index .pc-img,.pc-design-index .pc-crop,.pc-design-index .pc-placeholder{border-radius:0}
.pc-design-index .pc-placeholder{background:transparent;border:1px dashed var(--pc-rule);color:var(--pc-cat-muted)}
.pc-design-index .pc-section{margin:3rem auto}
.pc-design-index .pc-cat-work h2{display:flex;align-items:baseline;gap:1rem}
.pc-design-index .pc-cat-table{border-top:2px solid var(--pc-brand)}
.pc-design-index .pc-cat-cols,.pc-design-index .pc-cat-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) 5rem;column-gap:1.25rem;align-items:start}
.pc-design-index .pc-cat-table.pc-cat-no-year .pc-cat-cols,.pc-design-index .pc-cat-table.pc-cat-no-year .pc-cat-row{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}
.pc-design-index .pc-cat-cols{font-family:var(--pc-mono);font-size:.72rem;letter-spacing:.1em;text-transform:uppercase;color:var(--pc-cat-muted);padding:.55rem .75rem;border-bottom:1px solid var(--pc-ink)}
.pc-design-index .pc-cat-list{list-style:none;margin:0;padding:0}
.pc-design-index .pc-cat-row{padding:.95rem .75rem;border-bottom:1px solid var(--pc-rule);color:inherit;text-decoration:none}
.pc-design-index .pc-cat-row:hover,.pc-design-index .pc-cat-row:focus-visible{background:color-mix(in srgb,var(--pc-primary) 6%,var(--pc-paper))}
.pc-design-index .pc-cat-year{font-family:var(--pc-mono);font-size:.9rem;font-variant-numeric:tabular-nums;padding-top:.3rem}
.pc-design-index .pc-cat-year{color:var(--pc-cat-muted);text-align:right}
.pc-design-index .pc-cat-cols .pc-cat-col-year{text-align:right}
.pc-design-index .pc-cat-title{font-size:1.3rem;font-weight:700;letter-spacing:-.015em;line-height:1.15;margin-bottom:0;overflow-wrap:anywhere}
.pc-design-index .pc-cat-row:hover .pc-cat-title,.pc-design-index .pc-cat-row:focus-visible .pc-cat-title{color:var(--pc-link)}
.pc-design-index .pc-cat-text{color:var(--pc-cat-muted);font-size:.95rem;margin-bottom:0;max-width:56ch}
.pc-design-index .pc-cat-rail-grid{display:grid;grid-template-columns:1fr;gap:1rem}
@media (min-width:992px){.pc-design-index .pc-cat-rail-grid{grid-template-columns:16rem minmax(0,1fr);column-gap:3rem}.pc-design-index .pc-cat-rail{position:sticky;top:1.5rem;align-self:start}}
.pc-design-index .pc-cat-rail .pc-cat-spec{margin-top:2rem}
.pc-design-index .pc-cat-rail .pc-cat-spec-row{grid-template-columns:1fr;row-gap:.15rem}
.pc-design-index .pc-btn{border-radius:0}
.pc-design-index .pc-pager{max-width:1140px;border-top:1px solid var(--pc-brand);padding-top:1.25rem}
.pc-design-index .pc-pager .pc-btn{border-color:transparent;color:var(--pc-ink);font-family:var(--pc-mono);font-size:.85rem;text-transform:uppercase;letter-spacing:.06em;padding-left:0;padding-right:0}
.pc-design-index .pc-pager .pc-btn:hover{background:transparent;color:var(--pc-link)}
.pc-design-index .site-footer{background:var(--pc-paper);color:var(--pc-cat-muted);border-top:2px solid var(--pc-brand);padding:2rem 0 1.5rem}
.pc-design-index .pc-cat-footer-name{font-size:clamp(2.8rem,1.8rem + 6vw,7rem);font-weight:800;letter-spacing:-.03em;line-height:.95;text-transform:uppercase;color:var(--pc-brand);overflow-wrap:anywhere;margin-bottom:1.5rem}
.pc-design-index .pc-footer-inner{font-family:var(--pc-mono);font-size:.8rem}
.pc-design-index .pc-footer-name{color:var(--pc-brand)}
@media (max-width:767px){
.pc-design-index .pc-brand{border-right:0;font-size:.9rem}
.pc-design-index .pc-nav-item{display:block}
.pc-design-index .pc-nav-link{border-left:0;border-top:1px solid var(--pc-rule);padding:.7rem 0}
.pc-design-index .pc-cat-head{padding-top:2rem}
.pc-design-index .pc-cat-cols,.pc-design-index .pc-cat-row{grid-template-columns:minmax(0,1fr) auto;column-gap:.9rem}
.pc-design-index .pc-cat-table.pc-cat-no-year .pc-cat-cols,.pc-design-index .pc-cat-table.pc-cat-no-year .pc-cat-row{grid-template-columns:minmax(0,1fr)}
.pc-design-index .pc-cat-cols .pc-cat-col-desc{display:none}
.pc-design-index .pc-cat-text{grid-column:1/-1;margin-top:.35rem}
.pc-design-index .pc-cat-year{grid-column:2;grid-row:1}
.pc-design-index .pc-cat-spec-row{grid-template-columns:7rem 1fr}
}
@media print{.pc-design-index .pc-cat-head{padding-top:0}.pc-design-index .pc-cat-rail{position:static}}
`;

/** iDesign preset: the portfolio as a product page. Slim frosted nav,
 *  centered statement intro, work as large flat tiles alternating white,
 *  light-gray, and black fields with 12px gutters, pill actions, quiet
 *  light-gray footer. Grammar only: no borrowed assets, copy, or logos,
 *  and no scroll-driven media. Layered over the Classic base; every rule
 *  is scoped to the design class on <body>, so Classic, Editorial,
 *  Gallery, and Index output are byte-identical with or without it.
 *  Secondary text and the gray field derive from the ink and paper
 *  tokens (about #6e6e73 and #f5f5f7 at the preset values) so Fonts &
 *  colors edits carry; links paint the chosen primary exactly, and
 *  the preset primary #0066cc holds AA on the gray field. The black
 *  field is the one fixed surface, with its own light secondary. No
 *  listing numbers, no kickers, no gradient text. Frosted nav is the
 *  deliberate glass, earned by the premise; without backdrop-filter it
 *  falls back to a near-opaque dark bar. */
export const IDESIGN_CSS = `
.pc-design-idesign{overflow-x:clip;--pc-id-secondary:var(--pc-muted);--pc-id-gray:color-mix(in srgb,var(--pc-ink) 4.5%,var(--pc-paper));--pc-id-link:var(--pc-link);--pc-id-rule:color-mix(in srgb,var(--pc-ink) 12%,var(--pc-paper));padding-top:44px;font-size:17px;line-height:1.47;letter-spacing:-.01em}
.pc-design-idesign a{color:var(--pc-id-link)}
.pc-design-idesign .pc-body a:not(.pc-btn),.pc-design-idesign .pc-content a:not(.pc-btn){color:var(--pc-id-link)}
.pc-design-idesign a:hover{text-decoration:underline}
.pc-design-idesign .header{background:color-mix(in srgb,var(--pc-band) 82%,transparent);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px)}
.pc-design-idesign .pc-navbar{padding:0;min-height:44px}
.pc-design-idesign .pc-navbar-inner{max-width:1024px;min-height:44px;padding-left:22px;padding-right:22px;flex-wrap:nowrap}
.pc-design-idesign .pc-brand{flex-wrap:nowrap;align-items:center;min-width:0;color:var(--pc-on-band);font-size:13px;font-weight:600;letter-spacing:0;padding:0;margin-right:1rem}
.pc-design-idesign .pc-brand:hover,.pc-design-idesign .pc-brand:focus{color:var(--pc-on-band);text-decoration:none}
.pc-design-idesign .pc-brand-owner,.pc-design-idesign .pc-brand-studio{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal}
.pc-design-idesign .pc-brand-studio{color:var(--pc-on-band-muted);font-weight:400;font-size:1em;flex-shrink:2}
.pc-design-idesign .pc-nav-link{color:var(--pc-on-band-muted);font-size:12px;line-height:44px;padding:0 10px;white-space:nowrap}
.pc-design-idesign .pc-nav-link:hover,.pc-design-idesign .pc-nav-link:focus{color:var(--pc-on-band);text-decoration:none}
.pc-design-idesign .pc-nav-link.active{color:var(--pc-on-band);font-weight:600}
.pc-design-idesign .header :focus-visible{outline-color:var(--pc-primary)}
.pc-design-idesign .pc-nav-toggler{color:var(--pc-on-band);border-color:color-mix(in srgb,var(--pc-on-band) 28%,transparent);border-radius:980px;padding:.2rem .55rem;font-size:1rem}
.pc-design-idesign .pc-dropdown-menu{left:auto;right:0;min-width:12rem;padding:.5rem;background:color-mix(in srgb,var(--pc-band) 94%,transparent);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border:1px solid color-mix(in srgb,var(--pc-on-band) 14%,transparent);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.28)}
.pc-design-idesign .pc-dropdown-item{color:var(--pc-on-band);font-size:13px;padding:.45rem .7rem;border-radius:8px}
.pc-design-idesign .pc-dropdown-item:hover,.pc-design-idesign .pc-dropdown-item:focus{background:color-mix(in srgb,var(--pc-on-band) 12%,transparent);color:var(--pc-on-band);text-decoration:none}
.pc-design-idesign .pc-dropdown-item.active{background:transparent;color:var(--pc-on-band);font-weight:600}
.pc-design-idesign .pc-id-head{max-width:1024px;margin:0 auto;padding:76px 22px 60px;text-align:center}
@media (min-width:992px){.pc-design-idesign .pc-head-default{grid-column:3/span 8}.pc-head-center-1{grid-column:6/span 1}.pc-head-center-2{grid-column:6/span 2}.pc-head-center-3{grid-column:5/span 3}.pc-head-center-4{grid-column:5/span 4}.pc-head-center-5{grid-column:4/span 5}.pc-head-center-6{grid-column:4/span 6}.pc-head-center-7{grid-column:3/span 7}.pc-head-center-8{grid-column:3/span 8}.pc-head-center-9{grid-column:2/span 9}.pc-head-center-10{grid-column:2/span 10}.pc-head-center-11{grid-column:1/span 11}.pc-head-center-12{grid-column:1/span 12}}
.pc-design-idesign .pc-headline{font-size:clamp(40px,6vw,56px);font-weight:600;letter-spacing:-.015em;line-height:1.07;margin:0 auto}
.pc-design-idesign .pc-subtitle{font-size:clamp(21px,3vw,28px);font-weight:400;line-height:1.21;letter-spacing:-.01em;color:var(--pc-id-secondary);margin:14px auto 0}
.pc-design-idesign .pc-lede{font-size:clamp(21px,3vw,28px);font-weight:400;line-height:1.25;color:var(--pc-id-secondary);margin:14px auto 0}
.pc-design-idesign .pc-lede p{margin-bottom:0}
.pc-design-idesign .pc-id-head:has(.pc-subtitle:not(:empty)) .pc-lede{font-size:19px;line-height:1.47;margin-top:20px}
.pc-design-idesign .pc-subtitle:empty{font-size:19px}
.pc-design-idesign .pc-muted{color:var(--pc-id-secondary)}
.pc-design-idesign .pc-content{max-width:1024px;padding-left:22px;padding-right:22px}
.pc-design-idesign .pc-row{padding-left:0;padding-right:0;row-gap:2rem}
.pc-design-idesign .pc-text{margin-left:auto;margin-right:auto}
.pc-design-idesign .pc-text h2,.pc-design-idesign .pc-section h2{font-size:32px;font-weight:600;letter-spacing:-.015em;line-height:1.13;margin-top:1rem;margin-bottom:14px}
.pc-design-idesign .pc-h5{font-size:21px;font-weight:600;letter-spacing:-.01em;line-height:1.24}
.pc-design-idesign .pc-h6{font-size:17px;font-weight:600;letter-spacing:-.01em}
.pc-design-idesign .pc-lead{font-size:21px;font-weight:400;line-height:1.38;color:var(--pc-id-secondary)}
.pc-design-idesign .pc-small{font-size:14px;color:var(--pc-id-secondary)}
.pc-design-idesign .pc-caption{font-size:14px;line-height:1.43;opacity:1;color:var(--pc-id-secondary);text-align:center;margin-top:12px}
.pc-design-idesign .pc-img,.pc-design-idesign .pc-crop{display:block;margin-left:auto;margin-right:auto}
.pc-design-idesign .pc-img-outline{border-color:rgba(0,0,0,.08)}
.pc-design-idesign .pc-placeholder{background:var(--pc-id-gray);border:1px dashed color-mix(in srgb,var(--pc-ink) 28%,var(--pc-paper));color:var(--pc-id-secondary)}
.pc-design-idesign .pc-placeholder-tag{color:var(--pc-id-link)}
.pc-design-idesign .pc-section{margin:4rem auto}
.pc-design-idesign main:has(>.pc-id-work) .pc-content{text-align:center}
.pc-design-idesign main:has(>.pc-id-work) .pc-body ul,.pc-design-idesign main:has(>.pc-id-work) .pc-body ol{list-style-position:inside;padding-left:0}
.pc-design-idesign main:has(>.pc-id-work) .pc-file-card{justify-content:center}
.pc-design-idesign main:has(>.pc-id-work) .pc-video-field{justify-content:center;text-align:center}
.pc-design-idesign .pc-id-work{margin:0;padding:12px 12px 0}
.pc-design-idesign .pc-id-tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pc-design-idesign .pc-id-tile{display:flex;flex-direction:column;text-align:center;color:var(--pc-ink);text-decoration:none;background:var(--pc-paper);padding:clamp(48px,5vw,64px) 22px 0;overflow:hidden}
.pc-design-idesign .pc-id-tile:last-child:nth-child(odd){grid-column:1/-1}
.pc-design-idesign .pc-id-tile.pc-ov-bleed{grid-column:1/-1;width:auto;margin-left:0;margin-right:0}
.pc-design-idesign .pc-id-tile:hover{text-decoration:none}
.pc-design-idesign .pc-id-tile:nth-child(3n+2){background:var(--pc-id-gray)}
.pc-design-idesign .pc-id-tile:nth-child(3n){background:var(--pc-tile-dark-bg);color:var(--pc-tile-dark-ink)}
.pc-design-idesign .pc-id-tile-main{display:block;max-width:560px;margin:0 auto;padding-bottom:36px}
.pc-design-idesign .pc-id-title{font-size:clamp(32px,3.2vw,40px);font-weight:600;letter-spacing:-.015em;line-height:1.08;margin:0 auto}
.pc-design-idesign .pc-id-text{font-size:21px;line-height:1.38;color:var(--pc-id-secondary);max-width:52ch;margin:14px auto 0}
.pc-design-idesign .pc-id-tile:nth-child(3n) .pc-id-text{color:var(--pc-tile-dark-muted)}
.pc-design-idesign .pc-id-actions{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:22px}
.pc-design-idesign .pc-id-pill{display:inline-block;padding:9px 20px;border-radius:980px;background:var(--pc-primary);color:var(--pc-btn-color);font-size:17px;line-height:1.3}
.pc-design-idesign .pc-id-tile:hover .pc-id-pill,.pc-design-idesign .pc-id-tile:focus-visible .pc-id-pill{background:var(--pc-btn-hover-bg)}
.pc-design-idesign .pc-id-media{display:block;width:100%;max-width:720px;margin:auto auto 0}
.pc-design-idesign .pc-id-img{display:block;width:100%;aspect-ratio:16/10}
.pc-design-idesign .pc-id-ph{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/10;padding:1.5rem;text-align:center;font-weight:600;color:var(--pc-id-secondary)}
.pc-design-idesign .pc-id-tile:nth-child(3n) .pc-id-ph{color:var(--pc-tile-dark-muted)}
.pc-design-idesign .pc-id-tile:nth-child(3n) .pc-img-outline{border-color:rgba(245,245,247,.16)}
.pc-design-idesign .pc-btn{border-radius:980px;padding:9px 20px;font-size:17px;line-height:1.3}
.pc-design-idesign .pc-btn-lg{padding:11px 24px;font-size:17px;border-radius:980px}
.pc-design-idesign .pc-btn-primary:hover{background:var(--pc-btn-hover-bg);border-color:var(--pc-btn-hover-border)}
.pc-design-idesign .pc-btn-outline{color:var(--pc-id-link);border-color:var(--pc-id-link);background:transparent}
.pc-design-idesign .pc-btn-outline:hover{color:var(--pc-paper);background:var(--pc-id-link);border-color:var(--pc-id-link)}
.pc-design-idesign .pc-contact{text-align:center}
.pc-design-idesign .pc-contact .pc-list-unstyled{padding-left:0}
.pc-design-idesign .pc-pager{max-width:1024px;padding-left:22px;padding-right:22px}
.pc-design-idesign .pc-page-pad{text-align:center}
.pc-design-idesign .site-footer{background:var(--pc-id-gray);color:var(--pc-id-secondary);border-top:1px solid var(--pc-id-rule);padding:22px 0 28px;font-size:13px}
.pc-design-idesign .pc-footer-inner{max-width:1024px;margin:0 auto;padding-left:22px;padding-right:22px;font-size:13px}
@media (max-width:767px){
.pc-design-idesign .pc-navbar{flex-wrap:wrap}
.pc-design-idesign .pc-navbar-inner{flex-wrap:wrap;padding-left:16px;padding-right:16px}
.pc-design-idesign .pc-nav-collapse{flex-basis:100%}
.pc-design-idesign .pc-nav-list{padding:8px 0 16px}
.pc-design-idesign .pc-nav-link{font-size:17px;line-height:1.4;padding:11px 0;border-top:1px solid color-mix(in srgb,var(--pc-on-band) 14%,transparent)}
.pc-design-idesign .pc-dropdown-menu{position:static;box-shadow:none;border:0;background:transparent;padding:0 0 8px 16px}
.pc-design-idesign .pc-dropdown-item{font-size:15px;padding:.4rem 0}
.pc-design-idesign .pc-id-head{padding:52px 22px 44px}
.pc-design-idesign .pc-content{padding-left:22px;padding-right:22px}
.pc-design-idesign .pc-id-tiles{grid-template-columns:1fr}
.pc-design-idesign .pc-id-tile{padding:52px 22px 0}
.pc-design-idesign .pc-id-text{font-size:19px}
.pc-design-idesign .pc-id-media{margin-top:36px}
.pc-design-idesign .pc-id-img,.pc-design-idesign .pc-id-ph{aspect-ratio:4/3}
.pc-design-idesign .pc-text h2,.pc-design-idesign .pc-section h2{font-size:28px}
.pc-design-idesign .pc-pager{flex-wrap:wrap}
}
@media print{.pc-design-idesign{padding-top:0}.pc-design-idesign .pc-id-head{padding-top:0}.pc-design-idesign .pc-id-tile{break-inside:avoid}}
`;

/** Darkroom preset: the portfolio as a contact sheet. Quiet intro with
 *  the headline in the brand color, then the work as a full-bleed image
 *  grid, 2px seams, square corners, no card chrome and no text at rest.
 *  Hover or keyboard focus darkens a tile with the brand-tinted overlay
 *  (derived in style.ts dark enough that white text holds AA over a
 *  worst-case bright image) and reveals the white title and card text.
 *  Touch devices, which have no hover, always show the text on a bottom
 *  scrim of the same overlay. A tile's own background is the page
 *  background, so a transparent image reads as page, never brand. A
 *  missing image is the exception: a solid brand field (the overlay
 *  color, brand darkened until white holds AA) with its white title
 *  and card text showing at rest. Case-study images at full width break edge to
 *  edge; text keeps a narrow reading column. Layered over the Classic
 *  base; every rule is scoped to the design class on <body>, so the
 *  other designs' output is byte-identical with or without it. */
export const DARKROOM_CSS = `
.pc-design-darkroom{overflow-x:clip;padding-top:0;line-height:1.6}
.pc-design-darkroom .header{position:static;background:var(--pc-paper)}
.pc-design-darkroom .pc-navbar{padding:1.1rem 0}
.pc-design-darkroom .pc-brand{color:var(--pc-brand);font-size:.95rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.pc-design-darkroom .pc-brand:hover,.pc-design-darkroom .pc-brand:focus{color:var(--pc-link)}
.pc-design-darkroom .pc-brand-studio{color:var(--pc-muted)}
.pc-design-darkroom .pc-nav-link{color:var(--pc-muted);font-size:.85rem;font-weight:600;letter-spacing:.08em;text-transform:uppercase}
.pc-design-darkroom .pc-nav-link:hover,.pc-design-darkroom .pc-nav-link:focus{color:var(--pc-link)}
.pc-design-darkroom .pc-nav-link.active{color:var(--pc-ink);text-decoration:underline;text-underline-offset:.35em}
.pc-design-darkroom .pc-nav-toggler{color:var(--pc-ink);border-color:var(--pc-border);border-radius:0}
.pc-design-darkroom .pc-dropdown-menu{background:var(--pc-paper);border:1px solid var(--pc-border);border-radius:0;box-shadow:none}
.pc-design-darkroom .pc-dropdown-item{color:var(--pc-ink)}
.pc-design-darkroom .pc-dropdown-item:hover,.pc-design-darkroom .pc-dropdown-item:focus{background:color-mix(in srgb,var(--pc-ink) 7%,var(--pc-surface));color:var(--pc-link)}
.pc-design-darkroom .pc-dropdown-item.active{background:transparent;color:var(--pc-link)}
.pc-design-darkroom .pc-dr-head{padding-top:3.5rem;padding-bottom:2.5rem}
@media (min-width:992px){.pc-design-darkroom .pc-head-headline.pc-head-default{grid-column:1/span 8}.pc-design-darkroom .pc-head-headline.pc-head-default:has(.pc-display-page){grid-column:1/span 6}.pc-design-darkroom .pc-head-subtitle.pc-head-default{grid-column:1/span 8}.pc-design-darkroom .pc-head-lede.pc-head-default{grid-column:1/span 6}}
.pc-design-darkroom .pc-headline{color:var(--pc-brand);font-weight:800;letter-spacing:-.025em;line-height:1.02;margin-bottom:1rem}
.pc-design-darkroom .pc-display-home{font-size:clamp(2.4rem,1.7rem + 3.4vw,4.6rem)}
.pc-design-darkroom .pc-display-page{font-size:clamp(2rem,1.5rem + 2.6vw,3.6rem)}
.pc-design-darkroom .pc-subtitle{font-size:1.1rem;font-weight:600;margin-bottom:.75rem}
.pc-design-darkroom .pc-lede{font-size:1.2rem;line-height:1.55}
.pc-design-darkroom .pc-content{max-width:880px}
.pc-design-darkroom .pc-text h2,.pc-design-darkroom .pc-section h2{font-size:1.9rem;font-weight:800;letter-spacing:-.02em;line-height:1.08;margin-top:1rem;margin-bottom:1rem}
.pc-design-darkroom .pc-h5{font-size:1.25rem;font-weight:700;letter-spacing:-.01em}
.pc-design-darkroom .pc-h6{font-size:.85rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
.pc-design-darkroom .pc-caption{font-size:.85rem;color:var(--pc-muted)}
.pc-design-darkroom .pc-img,.pc-design-darkroom .pc-crop,.pc-design-darkroom .pc-placeholder{border-radius:0}
.pc-design-darkroom .pc-placeholder{background:transparent;border:1px dashed var(--pc-border);color:var(--pc-muted)}
.pc-design-darkroom .pc-section{margin:3.5rem auto}
.pc-design-darkroom .pc-dr-work{margin:0}
.pc-design-darkroom .pc-dr-work-head{padding-top:1rem;padding-bottom:1.25rem}
.pc-design-darkroom .pc-dr-work-head h2{font-size:.95rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;margin-bottom:0}
.pc-design-darkroom .pc-dr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;background:var(--pc-paper)}
@media (max-width:992px){.pc-design-darkroom .pc-dr-grid{grid-template-columns:repeat(2,1fr)}}
@media (max-width:480px){.pc-design-darkroom .pc-dr-grid{grid-template-columns:1fr}}
.pc-design-darkroom .pc-dr-tile{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;color:#fff;text-decoration:none;background:var(--pc-paper)}
.pc-design-darkroom .pc-dr-tile.pc-ov-bleed{grid-column:1/-1;width:auto;margin-left:0;margin-right:0;padding-left:0;padding-right:0}
.pc-design-darkroom .pc-dr-img{position:absolute;inset:0;width:100%;height:100%;border:0}
.pc-design-darkroom .pc-dr-shade{position:absolute;inset:0;background:var(--pc-photo-overlay);opacity:0;transition:opacity .25s ease}
.pc-design-darkroom .pc-dr-main{position:absolute;inset:auto 0 0 0;display:block;padding:1.25rem;opacity:0;transform:translateY(.5rem);transition:opacity .25s ease,transform .25s ease}
.pc-design-darkroom .pc-dr-tile:hover .pc-dr-shade,.pc-design-darkroom .pc-dr-tile:focus-visible .pc-dr-shade,.pc-design-darkroom .pc-dr-tile:focus-within .pc-dr-shade{opacity:var(--pc-photo-overlay-opacity)}
.pc-design-darkroom .pc-dr-tile:hover .pc-dr-main,.pc-design-darkroom .pc-dr-tile:focus-visible .pc-dr-main,.pc-design-darkroom .pc-dr-tile:focus-within .pc-dr-main{opacity:1;transform:none}
.pc-design-darkroom .pc-dr-tile:focus-visible{outline:3px solid var(--pc-link);outline-offset:-3px}
.pc-design-darkroom .pc-dr-title{color:#fff;font-size:1.35rem;font-weight:800;letter-spacing:-.015em;line-height:1.12;margin-bottom:.35rem}
.pc-design-darkroom .pc-card-text{color:#fff;margin-bottom:0;font-size:.95rem;line-height:1.45}
.pc-design-darkroom .pc-dr-tile.pc-dr-empty{background:var(--pc-photo-overlay)}
.pc-design-darkroom .pc-dr-empty .pc-dr-shade{opacity:0;background:transparent}
.pc-design-darkroom .pc-dr-empty .pc-dr-main{opacity:1;transform:none}
@media (hover:none){
.pc-design-darkroom .pc-dr-shade{opacity:1;background:linear-gradient(to top,color-mix(in srgb,var(--pc-photo-overlay) 92%,transparent) 0%,color-mix(in srgb,var(--pc-photo-overlay) 88%,transparent) 45%,transparent 78%)}
.pc-design-darkroom .pc-dr-main{opacity:1;transform:none}
.pc-design-darkroom .pc-dr-empty .pc-dr-shade{opacity:0;background:transparent}
}
@media (prefers-reduced-motion:reduce){
.pc-design-darkroom .pc-dr-shade,.pc-design-darkroom .pc-dr-main{transition:none}
.pc-design-darkroom .pc-dr-main{transform:none}
}
@media (min-width:768px){
.pc-design-darkroom .pc-dr-break{width:100vw;margin-left:calc(50% - 50vw);position:relative}
.pc-design-darkroom .pc-dr-break .pc-figure{margin:0}
.pc-design-darkroom .pc-dr-break .pc-img,.pc-design-darkroom .pc-dr-break .pc-crop,.pc-design-darkroom .pc-dr-break .pc-placeholder{width:100%}
.pc-design-darkroom .pc-dr-break .pc-caption{padding-left:max(1.5rem,calc((100vw - 880px)/2));padding-right:max(1.5rem,calc((100vw - 880px)/2))}
}
.pc-design-darkroom .pc-btn{border-radius:0}
.pc-design-darkroom .pc-pager{max-width:880px;border-top:1px solid var(--pc-border);padding-top:1.5rem}
.pc-design-darkroom .pc-pager .pc-btn{border-color:transparent;color:var(--pc-ink);font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:.85rem;padding-left:0;padding-right:0}
.pc-design-darkroom .pc-pager .pc-btn:hover{background:transparent;color:var(--pc-link)}
.pc-design-darkroom .site-footer{background:var(--pc-paper);color:var(--pc-muted);border-top:1px solid var(--pc-border)}
.pc-design-darkroom .pc-footer-name{color:var(--pc-brand)}
@media (max-width:767px){.pc-design-darkroom .pc-dr-head{padding-top:2.5rem}}
@media print{.pc-design-darkroom .pc-dr-head{padding-top:0}.pc-design-darkroom .pc-dr-tile{break-inside:avoid}.pc-design-darkroom .pc-dr-main{opacity:1;transform:none}.pc-design-darkroom .pc-dr-shade{opacity:.55}}
`;

/** File download cards and click-to-play videos. Appended to the site
 *  stylesheet only when the project actually has such a block, so a
 *  project without them publishes byte-identical CSS. The video field is
 *  a plain 16:9 surface with a play button; the provider's player (and
 *  any request to it) arrives only on click, when the inline script swaps
 *  in the iframe. No provider thumbnail is ever fetched. */
export const MEDIA_CSS = `
.pc-icon{display:block}
.pc-file-figure,.pc-video-figure{margin:0}
.pc-content a.pc-file-card{color:inherit}
.pc-file-card{display:flex;align-items:center;gap:1rem;padding:1rem 1.25rem;border:1px solid var(--pc-border);border-radius:var(--pc-radius);background:color-mix(in srgb,var(--pc-primary) 5%,var(--pc-paper));color:inherit;text-decoration:none}
a.pc-file-card:hover{border-color:var(--pc-link)}
.pc-file-icon{display:grid;place-items:center;flex:none;width:2.75rem;height:2.75rem;border-radius:var(--pc-radius);background:color-mix(in srgb,var(--pc-primary) 14%,var(--pc-paper));color:var(--pc-link)}
.pc-file-icon .pc-icon{width:1.35rem;height:1.35rem}
.pc-file-main{flex:1 1 auto;min-width:0}
.pc-file-name{display:block;font-weight:600;overflow-wrap:anywhere}
.pc-file-meta{display:block;font-size:.875rem;color:var(--pc-muted)}
.pc-file-action{display:inline-flex;align-items:center;gap:.4rem;flex:none;font-weight:600;color:var(--pc-link)}
.pc-file-action .pc-icon{width:1rem;height:1rem}
.pc-file-missing{border-style:dashed}
.pc-video{position:relative;aspect-ratio:16/9;border-radius:var(--pc-radius);overflow:hidden;background:#111}
.pc-video-cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pc-video-field{position:absolute;inset:0;display:flex;align-items:flex-end;padding:1rem;background:linear-gradient(160deg,color-mix(in srgb,var(--pc-primary) 32%,#111),#111 72%);color:#fff}
.pc-video-provider{font-size:.8125rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.pc-video-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:4rem;height:4rem;border:0;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;cursor:pointer}
.pc-video-play:hover,.pc-video-play:focus-visible{background:var(--pc-primary);outline:2px solid #fff;outline-offset:2px}
.pc-video-play .pc-icon{width:1.6rem;height:1.6rem;fill:currentColor;margin-left:.2rem}
.pc-video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.pc-video-empty{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.5rem;min-height:220px;padding:1.5rem;text-align:center;border:2px dashed var(--pc-border);border-radius:.5rem;background:repeating-linear-gradient(45deg,var(--pc-placeholder-bg),var(--pc-placeholder-bg) 12px,var(--pc-placeholder-stripe) 12px,var(--pc-placeholder-stripe) 24px);color:var(--pc-muted)}
`;

/** Extra styles used only inside the in-app preview (in-place editing and width bar). Never written to the built site. They use the app green primary, independent of the site theme in the same <style> tag. */
const EDIT_PREVIEW_CSS = `
:root{--pc-app-primary:#14753a;--pc-app-primary-rgb:20,117,58;--pc-app-primary-d:#116332;--pc-app-on-primary:#fff;--pc-app-bad:#d92d20}
[data-pc-field]{cursor:text;border-radius:3px}
[data-pc-field]:hover{outline:2px dashed rgba(var(--pc-app-primary-rgb),.45);outline-offset:3px}
[data-pc-field]:focus{outline:2px solid var(--pc-app-primary);outline-offset:3px}
.pc-editing{white-space:pre-wrap;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.95em}
.pc-format-bar{position:fixed;z-index:70;display:flex;align-items:center;gap:2px;background:#212529;color:#fff;border-radius:8px;padding:3px;box-shadow:0 8px 24px rgba(0,0,0,.28);font:14px system-ui}
.pc-format-bar[hidden]{display:none}
.pc-format-bar button{display:grid;place-items:center;border:0;background:transparent;color:#fff;border-radius:5px;padding:.3rem .45rem;font:inherit;cursor:pointer}
.pc-format-bar svg{width:18px;height:18px;display:block}
.pc-icon{width:1rem;height:1rem;display:block}
.pc-release .pc-icon{width:.85rem;height:.85rem;margin:auto}
.pc-field-remove .pc-icon{width:.9rem;height:.9rem;margin:auto}
.pc-insert-btn .pc-icon{margin:auto}
.pc-format-bar button:hover,.pc-format-bar button:focus-visible{background:rgba(255,255,255,.16);outline:none}
.pc-format-link,.pc-format-color{position:relative;display:flex;align-items:center;gap:2px}
.pc-format-link[hidden],.pc-format-color[hidden]{display:none}
.pc-format-link input,.pc-format-color input{width:13rem;border:0;border-radius:5px;padding:.35rem .5rem;font:inherit}
.pc-format-swatch{display:block;width:18px;height:14px;border:1.5px solid currentColor;border-radius:4px}
.pc-format-error{position:absolute;top:calc(100% + 8px);left:0;width:max-content;max-width:19rem;background:var(--pc-app-bad);color:#fff;border-radius:6px;padding:.35rem .55rem;font-size:.82rem;line-height:1.3;box-shadow:0 8px 24px rgba(0,0,0,.28)}
.pc-format-error[hidden]{display:none}
.pc-editing::after{content:"Markdown: **bold**  *italic*  - bullet list  [link](https://…)";display:block;margin-top:.5rem;font:12px system-ui;color:#868e96;white-space:normal}
[data-pc-figure],.pc-file-figure,.pc-video-figure{cursor:pointer;border-radius:6px}
[data-pc-figure]{position:relative}
[data-pc-figure]:hover,.pc-file-figure:hover,.pc-video-figure:hover{outline:2px dotted rgba(var(--pc-app-primary-rgb),.55);outline-offset:3px}
.pc-crop-btn{position:absolute;top:.5rem;right:.5rem;z-index:5;display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;padding:0;border:1px solid var(--pc-border);border-radius:.375rem;background:var(--pc-paper);color:var(--pc-ink);opacity:0;pointer-events:none;cursor:pointer}
.pc-crop-btn .pc-icon{width:1rem;height:1rem}
[data-pc-figure]:hover .pc-crop-btn,[data-pc-figure]:focus-within .pc-crop-btn{opacity:1;pointer-events:auto}
.pc-crop-btn:hover,.pc-crop-btn:focus-visible{background:var(--pc-app-primary);color:var(--pc-app-on-primary);outline:none}
.pc-cropper{position:absolute;inset:0;z-index:20;background:#000}
.pc-cropper img{width:100%;height:100%;display:block;object-fit:fill;opacity:.45}
.pc-crop-rect{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.45);cursor:move;touch-action:none}
.pc-crop-rect img{opacity:1}
.pc-crop-handle{position:absolute;width:18px;height:18px;margin:-9px;background:#fff;border:2px solid #333;border-radius:3px;touch-action:none}
.pc-crop-bar{position:absolute;left:50%;bottom:.5rem;transform:translateX(-50%);z-index:21;display:flex;gap:.4rem}
.pc-crop-bar button{padding:.3rem .8rem;border:1px solid #333;border-radius:.375rem;background:#fff;color:#111;font:inherit;font-size:.85rem;cursor:pointer}
.pc-crop-bar button.pc-crop-done{background:var(--pc-app-primary);border-color:var(--pc-app-primary);color:#fff}
[data-pc-figure]:focus-visible{outline:3px solid rgba(var(--pc-app-primary-rgb),.55);outline-offset:3px}
[data-pc-empty-image],[data-pc-empty-file]{cursor:pointer}
[data-pc-empty-image]:hover,[data-pc-empty-file]:hover{border-color:var(--pc-app-primary-d)}
[data-pc-empty-image]:focus-visible,[data-pc-empty-file]:focus-visible{outline:3px solid var(--pc-app-primary);outline-offset:3px}
.pc-empty-hint{font-size:.875rem;font-weight:600;color:var(--pc-app-primary-d)}
.pc-video-url-row{display:flex;gap:.5rem;width:min(34rem,100%)}
.pc-video-url-row input{flex:1 1 auto;min-width:0;padding:.55rem .7rem;border:1px solid var(--pc-border);border-radius:.375rem;background:var(--pc-paper);color:var(--pc-ink);font:inherit}
.pc-video-url-row input:focus-visible{outline:3px solid var(--pc-app-primary);outline-offset:2px}
.pc-video-url-row input[aria-invalid=true]{border-color:var(--pc-app-bad)}
.pc-video-url-row button{flex:none;padding:.55rem .9rem;border:1px solid var(--pc-app-primary);border-radius:.375rem;background:var(--pc-app-primary);color:var(--pc-app-on-primary);font:inherit;font-weight:600;cursor:pointer}
.pc-video-url-row button:hover,.pc-video-url-row button:focus-visible{outline:3px solid var(--pc-app-primary);outline-offset:2px}
.pc-video-url-row button:disabled{opacity:.65;cursor:wait}
.pc-video-url-error{min-height:1.2em;color:var(--pc-app-bad);font-size:.875rem;font-weight:600}
@media (max-width:560px){.pc-video-url-row{flex-direction:column}.pc-video-url-row button{align-self:center}}
.pc-block:hover>.pc-text{outline:2px dotted rgba(var(--pc-app-primary-rgb),.45);outline-offset:6px;border-radius:4px}
.pc-block.pc-panel-target>.pc-text{outline:2px dotted var(--pc-app-primary);outline-offset:6px;border-radius:4px}
.pc-block.pc-panel-target [data-pc-figure],.pc-block.pc-panel-target .pc-file-figure,.pc-block.pc-panel-target .pc-video-figure,[data-pc-card].pc-panel-target{outline:2px dotted var(--pc-app-primary);outline-offset:3px}
.pc-block{position:relative}
.pc-block:focus{outline:2px solid rgba(var(--pc-app-primary-rgb),.2);outline-offset:6px}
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
.pc-wctl button:focus-visible{outline:2px solid var(--pc-app-primary)}
.pc-wctl button[aria-pressed=true]{background:var(--pc-app-primary);color:var(--pc-app-on-primary)}
/* Drag handle on the block's left edge and a resize grip on its right edge.
   Both are edit chrome: hidden at rest, shown while the block is hovered or
   holds focus, and faintly visible on touch screens where there is no hover.
   Pointer events do the dragging, so mouse, touch and pen share one path. */
.pc-drag{position:absolute;left:-14px;top:0;z-index:7;width:22px;height:34px;padding:0;border:1px solid #ced4da;border-radius:6px;background:#fff;color:#868e96;font:15px/1 system-ui;cursor:grab;opacity:0;pointer-events:none;touch-action:none}
.pc-block:hover>.pc-drag,.pc-block:focus-within>.pc-drag{opacity:1;pointer-events:auto}
.pc-drag:hover,.pc-drag:focus-visible{color:var(--pc-app-primary-d);border-color:var(--pc-app-primary-d);outline:2px solid var(--pc-app-primary);outline-offset:1px}
.pc-drag:active{cursor:grabbing}
.pc-resize{position:absolute;right:-7px;top:0;bottom:0;z-index:7;width:14px;cursor:ew-resize;opacity:0;touch-action:none}
.pc-resize::after{content:"";position:absolute;right:6px;top:0;bottom:0;border-right:3px solid var(--pc-app-primary);border-radius:2px}
.pc-block:hover>.pc-resize,.pc-block:focus-within>.pc-resize{opacity:.55}
.pc-resize:hover{opacity:1}
@media (hover:none){.pc-drag{opacity:.85;pointer-events:auto}.pc-resize{width:22px;right:-11px;opacity:.35}}
.pc-dragging{opacity:.35}
.pc-ghost{position:fixed;z-index:60;pointer-events:none;opacity:.85;background:#fff;border:2px solid var(--pc-app-primary);border-radius:6px;box-shadow:0 10px 28px rgba(0,0,0,.22);overflow:hidden}
.pc-drop-line{position:fixed;z-index:59;pointer-events:none;background:var(--pc-app-primary);border-radius:2px;box-shadow:0 0 0 1px #fff}
.pc-width-readout{position:fixed;z-index:61;pointer-events:none;background:#212529;color:#fff;border-radius:6px;padding:.2rem .55rem;font:600 13px system-ui;transform:translate(-50%,-140%)}
body.pc-drag-active{cursor:grabbing;user-select:none}
body.pc-resize-active{cursor:ew-resize;user-select:none}
.pc-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
/* The break marker is an absolute overlay in the 2rem row gap above the row it
   breaks before: zero flow height, invisible at rest, so edit layout matches the
   published page. Hovering the gap or the row below (or keyboard focus) shows a
   dotted line across the gap and a small icon button to remove the break. The hit
   area is the full gap band, shared with the insert zone. */
.pc-break{position:absolute;left:0;right:0;top:-2rem;height:2rem;opacity:0;pointer-events:none;z-index:8}
.pc-break::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:2px dotted var(--pc-app-primary)}
.pc-rowwrap:hover .pc-break,.pc-rowwrap:focus-within .pc-break{opacity:1}
.pc-break button{position:absolute;right:.25rem;top:50%;transform:translateY(-50%);border:1px solid var(--pc-app-primary);background:#fff;color:var(--pc-app-primary-d);border-radius:4px;padding:0 .45rem;font:14px/1.5 system-ui;cursor:pointer;pointer-events:none}
.pc-rowwrap:hover .pc-break button,.pc-rowwrap:focus-within .pc-break button{pointer-events:auto}
.pc-break button:hover,.pc-break button:focus-visible{background:var(--pc-app-primary);color:var(--pc-app-on-primary);outline:2px solid var(--pc-app-primary);outline-offset:2px}
[data-pc-field=subtitle]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=heading]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=body]:empty:not(.pc-editing)::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
[data-pc-field=owner-name]:empty::before,[data-pc-field=site-name]:empty::before,[data-pc-field=work-heading]:empty::before,[data-pc-field=caption]:empty::before{content:attr(data-placeholder);color:#adb5bd;font-style:italic}
/* An image with no caption yet: the add-a-caption line is edit chrome, hidden
   at rest so the preview matches the published page, shown while the figure
   is hovered or holds focus. */
.pc-caption-empty{display:none}
[data-pc-figure]:hover .pc-caption-empty,[data-pc-figure]:focus-within .pc-caption-empty,.pc-file-figure:hover .pc-caption-empty,.pc-file-figure:focus-within .pc-caption-empty,.pc-video-figure:hover .pc-caption-empty,.pc-video-figure:focus-within .pc-caption-empty{display:block}
/* The remove (×) button on a heading or body field: a plain wrapper holds the field
   and the button, so the button can sit at the field's top-right corner without adding
   height or shifting the text. The wrapper is unstyled; the button only shows while its
   field is hovered or focused, and it lives inside the wrapper, so moving the mouse
   from the field onto the button never makes it vanish. */
.pc-fieldwrap{position:relative}
.pc-field-remove{position:absolute;top:0;right:0;z-index:5;border:1px solid #ced4da;background:#fff;color:#495057;border-radius:4px;padding:0 .35rem;font:14px/1.4 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-fieldwrap:hover .pc-field-remove,.pc-fieldwrap:focus-within .pc-field-remove{opacity:1;pointer-events:auto}
.pc-field-remove:hover,.pc-field-remove:focus-visible{background:var(--pc-app-primary);color:var(--pc-app-on-primary);border-color:var(--pc-app-primary-d);outline:2px solid var(--pc-app-primary);outline-offset:2px}
/* A block with both its heading and its body removed: still a block in the preview,
   with a note, so the person can click it and add one back. Never in the built site. */
.pc-empty-block{padding:1rem;border:2px dashed #ced4da;border-radius:6px;color:#868e96;font:14px system-ui;text-align:center}
/* Insert zones add no height: each row sits in a wrapper that carries the row's 2rem
   margin (the built site keeps that margin on the row, so the spacing is identical), and the
   zone is absolutely positioned over the margin gap above its row, or below the last row.
   Hovering the gap shows the dotted outline across the full content width and one dotted
   it opens a small menu with "Add text block" and "Add image". A page with no blocks gets
   one zone in an empty area instead. */
.pc-rowwrap{position:relative;margin:2rem 0}
.pc-rowwrap .pc-row{margin:0}
.pc-insert{position:absolute;left:0;right:0;top:-2rem;height:2rem;border-radius:6px}
.pc-insert-end{top:auto;bottom:-2rem}
.pc-insert:hover,.pc-insert:focus-within{outline:2px dotted var(--pc-app-primary);outline-offset:3px}
.pc-insert-empty{position:relative;min-height:5rem}
/* Add-a-block zone for the header row: absolute overlay on the header
   section's bottom edge, zero flow height like the body insert zones. */
.pc-head-insert{top:auto;bottom:-1rem;height:2rem;z-index:8}
.pc-insert-empty .pc-insert{top:0;bottom:0;height:auto;outline:2px dotted #ced4da;outline-offset:3px}
.pc-insert-empty .pc-insert:hover,.pc-insert-empty .pc-insert:focus-within{outline:2px dotted var(--pc-app-primary);outline-offset:3px}
.pc-insert-btn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;width:100%;height:100%;border:1px dashed #adb5bd;background:transparent;color:#495057;border-radius:4px;font:20px/1 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-insert:hover .pc-insert-btn,.pc-insert:focus-within .pc-insert-btn,.pc-insert-open .pc-insert-btn{opacity:1;pointer-events:auto}
.pc-insert-btn:hover,.pc-insert-btn:focus-visible{border-color:var(--pc-app-primary-d);color:var(--pc-app-primary-d);outline:2px solid var(--pc-app-primary);outline-offset:2px}
.pc-insert-menu{position:absolute;top:calc(100% + 2px);left:50%;transform:translateX(-50%);min-width:11rem;display:none;background:#fff;border:1px solid #ced4da;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,.15);padding:2px;z-index:10}
.pc-insert-open .pc-insert-menu{display:block}
.pc-insert-menu button{display:block;width:100%;border:0;background:transparent;color:#343a40;padding:.4rem .6rem;border-radius:4px;font:13px system-ui;text-align:left;cursor:pointer}
.pc-insert-menu button:hover,.pc-insert-menu button:focus-visible{background:var(--pc-app-primary);color:var(--pc-app-on-primary);outline:none}
/* Un-edit button over a hand-edited field: absolute overlay, hover/focus only,
   so revealing it shifts nothing. The anchor wraps only edited fields. */
.pc-release-anchor{position:relative;display:block}
.pc-release-inline{display:inline-block}
.pc-release{position:absolute;top:-.55rem;right:-.55rem;z-index:6;width:1.45rem;height:1.45rem;border:1px solid #ced4da;background:#fff;color:#495057;border-radius:999px;padding:0 0 2px;font:15px/1 system-ui;cursor:pointer;opacity:0;pointer-events:none}
.pc-release-anchor:hover .pc-release,.pc-release-anchor:focus-within .pc-release{opacity:1;pointer-events:auto}
.pc-release:hover,.pc-release:focus-visible{background:var(--pc-app-primary);color:var(--pc-app-on-primary);border-color:var(--pc-app-primary-d);outline:2px solid var(--pc-app-primary);outline-offset:2px;opacity:1;pointer-events:auto}
.pc-fieldwrap .pc-release{right:1.9rem;top:-.2rem}
`;
export const EDIT_CSS = EDIT_PREVIEW_CSS + WIDTH_BAR_CSS;