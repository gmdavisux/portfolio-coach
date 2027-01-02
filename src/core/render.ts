// Deterministic static-site renderer. Same project + images in => same files out.
// HTML structure follows the layout of usersimple.com (Gary's portfolio),
// but every page is a real file (/work/<slug>/index.html) with its own title.
import { escapeHtml as esc, inline, markdownToHtml, stripInline } from './markdown.ts';
import { pageDir, rootPrefix, imagePath, filePath } from './paths.ts';
import { fileTypeLabel, formatFileSize, providerLabel, validStoredVideo, videoEmbedUrl, videoWatchUrl } from './file-video.ts';
import { EDIT_CSS } from './site-css.ts';
import { siteCss } from './style.ts';
import { resolvedDesign, type DesignChoice, type ResolvedDesign } from './design.ts';
import { captionOverrideStyle, figureOverrideStyle, imageOverrideStyle, sectionOverrideStyle, styleAttr, textOverrideStyle } from './inspector.ts';
import type { ElementOverride } from './types.ts';
import { blockSectionIndex, headerFieldWidth, headerItemKey, headerItems, mediaAt, mediaWidth, sectionWidth, widthClass, hasLede, headingLevels, pageBlocks, type Block } from './blocks.ts';
import { blockKey, normalizeLayout, type LayoutRow } from './layout.ts';
import { widthBarHtml } from './width-bar.ts';
import { icon } from './icons.ts';
import { splitTitle } from './titles.ts';
import { resolveSiteText } from './site-text.ts';
import type { FileBlock, HeaderField, HeaderItem, ImageSlot, ImageStore, ImageTreatment, OutFile, PageDraft, PortfolioPageV1, Section, SiteProject } from './types.ts';

/** Nav behavior for generated sites: mobile collapse plus the Work dropdown.
 *  Small vanilla script, no framework. Without it the Work link still jumps
 *  to the work section and nav links remain in the page. */
const NAV_SCRIPT = `<script>(function(){var t=document.querySelector('[data-nav-toggle]'),n=document.getElementById('siteNav');if(t&&n)t.addEventListener('click',function(){var open=n.classList.toggle('pc-open');t.setAttribute('aria-expanded',open?'true':'false');});document.querySelectorAll('[data-nav-dropdown]').forEach(function(btn){var menu=btn.parentElement.querySelector('.pc-dropdown-menu');if(!menu)return;function close(focus){menu.classList.remove('pc-open');btn.setAttribute('aria-expanded','false');if(focus)btn.focus();}btn.addEventListener('click',function(e){e.preventDefault();var open=menu.classList.toggle('pc-open');btn.setAttribute('aria-expanded',open?'true':'false');});document.addEventListener('click',function(e){if(!btn.parentElement.contains(e.target))close(false);});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&menu.classList.contains('pc-open'))close(true);});menu.addEventListener('click',function(e){if(e.target.closest('a'))close(false);});});})();</script>`;
/** Lets the site be browsed straight from an unzipped folder: folder links get index.html added. */
const FILE_LINK_SHIM = `<script>if(location.protocol==='file:')document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href');if(!/^[a-z]+:/i.test(h)&&!/^#/.test(h)){var p=h.split('#');if(p[0]===''||/\\/$/.test(p[0]))a.setAttribute('href',(p[0]||'./')+'index.html'+(p[1]?'#'+p[1]:''));}});</script>`;
/** Click-to-play: nothing loads from YouTube/Vimeo until the visitor
 *  presses play; only then is the player iframe built, from the embed
 *  address on the field. The editable preview uses the same press, so a
 *  video can be checked in place; clicking elsewhere on the block still
 *  opens its panel (the preview wiring leaves the play button alone). */
const VIDEO_SCRIPT = `<script>document.addEventListener('click',function(e){var btn=e.target.closest?e.target.closest('.pc-video-play'):null;if(!btn)return;var box=btn.closest('.pc-video');if(!box)return;var f=document.createElement('iframe');f.src=box.getAttribute('data-pc-video-embed');f.title=box.getAttribute('data-pc-video-title')||'Video player';f.allow='accelerometer; autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;box.replaceChildren(f);});</script>`;
export const MANIFEST_PATH = 'benchdog-works.json';

/** True when any page carries a file download or a video. */
export const projectHasMedia = (project: SiteProject): boolean =>
  project.pages.some((d) => (d.content?.files?.length ?? 0) + (d.content?.videos?.length ?? 0) > 0);
const pageHasMedia = (p: PortfolioPageV1 | null): boolean =>
  !!p && ((p.files?.length ?? 0) + (p.videos?.length ?? 0) > 0);

export interface RenderOptions {
  /** Inline the CSS instead of linking assets/site.css (used for the in-app preview). */
  inlineCss?: boolean;
  /** Override image URLs (preview uses blob: URLs). Receives the store key "slug/id". */
  imageUrl?: (key: string) => string | undefined;
  /** In-app preview only: adds data attributes, width bar and editing styles. Never used for the built site. */
  editable?: boolean;
  /** Preview a design without committing it. */
  design?: DesignChoice;
}

interface Ctx {
  project: SiteProject;
  design: ResolvedDesign;
  pages: PortfolioPageV1[]; // validated content, in site order
  images: ImageStore;
  opts: RenderOptions;
  siteName: string;
  ownerName: string;
  workHeading: string;
}

const ORDER: Record<PortfolioPageV1['pageType'], number> = { home: 0, about: 1, caseStudy: 2, contact: 3 };

/** Validated pages in stable site order: Home, About, case studies (as added), Contact. */
export function sitePages(project: SiteProject): PortfolioPageV1[] {
  return project.pages
    .map((d, i) => ({ c: d.content, i }))
    .filter((x): x is { c: PortfolioPageV1; i: number } => !!x.c)
    .sort((a, b) => ORDER[a.c.pageType] - ORDER[b.c.pageType] || a.i - b.i)
    .map((x) => x.c);
}

function ctxFor(project: SiteProject, images: ImageStore, opts: RenderOptions): Ctx {
  const { ownerName, siteName, workHeading } = resolveSiteText(project);
  return { project, design: resolvedDesign(project, opts.design), pages: sitePages(project), images, opts, siteName, ownerName, workHeading };
}

function imgSrc(ctx: Ctx, slug: string, slot: ImageSlot, prefix: string): string | null {
  const key = `${slug}/${slot.id}`;
  const file = ctx.images[key];
  if (!file) return null;
  return ctx.opts.imageUrl?.(key) ?? prefix + imagePath(slug, slot.id, file.ext);
}

/** Missing outline means on. The class is the only switch the preview, zip, and publish share. */
function outlineClass(slot: ImageSlot | undefined): string {
  return slot?.outline === false ? '' : ' pc-img-outline';
}

function figure(
  ctx: Ctx, p: PortfolioPageV1, index: number, prefix: string, cls = '', focusable = false,
  defaultTreatment: ImageTreatment = ctx.design.preset.imageTreatment,
): string {
  const slot = p.images[index];
  const ov = overrideOf(ctx, `image:${slot.id}`);
  const src = imgSrc(ctx, p.slug, slot, prefix);
  const line = outlineClass(slot);
  // In the preview the caption is editable in place; with no caption yet, an
  // empty one waits hidden until the figure is hovered or holds focus, so the
  // preview matches the published page at rest. The built site only ever
  // shows a real caption, with no edit attributes.
  const captionText = slot.caption?.trim() ?? '';
  const captionField = captionText || ctx.opts.editable
    ? `<figcaption class="pc-caption${captionText ? '' : ' pc-caption-empty'}"${styleAttr(captionOverrideStyle(ov))}${ed(ctx, `data-pc-field="caption" data-pc-image="${index}" data-placeholder="Add a caption"`)}>${esc(captionText)}</figcaption>`
    : '';
  const caption = releaseWrap(ctx, captionField, draftOf(ctx, p), `images.${slot.id}.caption`, 'caption');
  const edit = ed(ctx, `data-pc-figure="${index}"${focusable ? ' tabindex="0"' : ''}`);
  if (src) {
    const cropBtn = ctx.opts.editable
      ? `<button type="button" class="pc-crop-btn" data-pc-crop="${index}" aria-label="Crop this image" title="Crop" contenteditable="false">${icon('crop')}</button>` : '';
    const c = slot.crop;
    const imgStyle = imageOverrideStyle(ov);
    const img = c
      ? `<span class="pc-crop${line}" style="aspect-ratio:${(c.w * c.ratio / c.h).toFixed(4)}${imgStyle ? `;${imgStyle}` : ''}"><img src="${esc(src)}" alt="${esc(slot.alt)}" loading="lazy" style="width:${(100 / c.w).toFixed(2)}%;left:${(-100 * c.x / c.w).toFixed(2)}%;top:${(-100 * c.y / c.h).toFixed(2)}%"></span>`
      : `<img src="${esc(src)}" alt="${esc(slot.alt)}" loading="lazy" class="pc-img${line}"${styleAttr(imgStyle)}>`;
    return `<figure class="pc-figure ${cls}"${styleAttr(figureOverrideStyle(ov, defaultTreatment))}${edit}>${img}${cropBtn}${caption}</figure>`;
  }
  if (slot.optional && !ctx.opts.editable) return '';
  const emptyEdit = ed(ctx, `data-pc-empty-image="${index}" tabindex="0" role="button" aria-label="Add an image: ${esc(slot.alt)}" title="Click to choose an image"`);
  return `<figure class="pc-figure ${cls}"${styleAttr(figureOverrideStyle(ov, defaultTreatment))}${edit}><div class="pc-placeholder${line}"${styleAttr(imageOverrideStyle(ov))}${ctx.opts.editable ? emptyEdit : ` role="img" aria-label="${esc(slot.alt)}"`}>` +
    `<span class="pc-placeholder-tag">Image needed</span><span>${esc(slot.suggestedShot)}</span>${ctx.opts.editable ? '<span class="pc-empty-hint">Click to choose an image</span>' : ''}</div>${caption}</figure>`;
}

/** Caption under a file card or video, editable in place like an image caption. */
function mediaCaption(ctx: Ctx, ov: ElementOverride, kind: 'file' | 'video', index: number, caption: string | undefined): string {
  const text = caption?.trim() ?? '';
  if (!text && !ctx.opts.editable) return '';
  return `<figcaption class="pc-caption${text ? '' : ' pc-caption-empty'}"${styleAttr(captionOverrideStyle(ov))}${ed(ctx, `data-pc-field="${kind}-caption" data-pc-${kind}="${index}" data-placeholder="Add a caption"`)}>${esc(text)}</figcaption>`;
}

/**
 * A download card: file icon, name, type and size, and a Download action.
 * The whole card is the link, with the original name as the download name.
 * With no file picked yet (or its bytes missing) it is the same dashed
 * placeholder an image gets, and the builder warns.
 */
function fileFigure(ctx: Ctx, p: PortfolioPageV1, index: number, prefix: string): string {
  const slot = p.files![index];
  const ov = overrideOf(ctx, `file:${slot.id}`);
  const key = `${p.slug}/${slot.id}`;
  const stored = ctx.images[key];
  const href = stored ? (ctx.opts.imageUrl?.(key) ?? prefix + filePath(p, slot)) : null;
  const caption = mediaCaption(ctx, ov, 'file', index, slot.caption);
  const edit = ed(ctx, `data-pc-file-figure="${index}"`);
  const cardStyle = styleAttr(imageOverrideStyle(ov));
  if (!href || !slot.name) {
    const emptyEdit = ed(ctx, `data-pc-empty-file="${index}" tabindex="0" role="button" aria-label="${slot.name ? 'Add the missing file again' : 'Choose a file to download'}" title="Click to choose a file"`);
    const meta = ctx.opts.editable
      ? (slot.name ? 'The file itself is missing. Click to add it again.' : 'Click to choose a file. It will download from here.')
      : (slot.name ? 'The file itself is missing. Add it again in Options.' : 'Choose a file in Options. It will download from here.');
    return `<figure class="pc-figure pc-file-figure"${edit}><div class="pc-file-card pc-file-missing"${cardStyle}${emptyEdit}>` +
      `<span class="pc-file-icon">${icon('file')}</span><span class="pc-file-main">` +
      `<span class="pc-file-name">${esc(slot.name || 'File needed')}</span>` +
      `<span class="pc-file-meta">${meta}</span></span></div>${caption}</figure>`;
  }
  const meta = [fileTypeLabel(slot.ext), formatFileSize(slot.size)].filter(Boolean).join(' \u00b7 ');
  return `<figure class="pc-figure pc-file-figure"${edit}><a class="pc-file-card" href="${esc(href)}" download="${esc(slot.name)}"${cardStyle}>` +
    `<span class="pc-file-icon">${icon('file')}</span><span class="pc-file-main">` +
    `<span class="pc-file-name">${esc(slot.name)}</span><span class="pc-file-meta">${esc(meta)}</span></span>` +
    `<span class="pc-file-action">${icon('download')}Download</span></a>${caption}</figure>`;
}

/**
 * A click-to-play video: the locally stored cover (fetched once from
 * the provider when the address was added, or the person's own upload),
 * or a plain field naming the provider, with a play button. No iframe
 * and no hotlinked thumbnail, so nothing loads from YouTube/Vimeo until
 * the visitor presses play (see
 * VIDEO_SCRIPT). Without script, a plain link to the video page shows.
 */
function videoFigure(ctx: Ctx, p: PortfolioPageV1, index: number, prefix: string): string {
  const slot = p.videos![index];
  const ov = overrideOf(ctx, `video:${slot.id}`);
  const caption = mediaCaption(ctx, ov, 'video', index, slot.caption);
  const edit = ed(ctx, `data-pc-video-figure="${index}"`);
  if (!slot.videoId || !validStoredVideo(slot)) {
    const urlField = ctx.opts.editable
      ? `<span class="pc-video-url-row"><input type="text" inputmode="url" data-pc-video-url-input="${index}" data-testid="preview-video-url" placeholder="https://www.youtube.com/watch?v=…" aria-label="YouTube or Vimeo address" value="${esc(slot.url)}"><button type="button" data-pc-video-url-apply="${index}" data-testid="preview-video-url-apply">Add video</button></span>` +
        `<span class="pc-video-url-error" data-pc-video-url-error="${index}" role="alert"></span>`
      : '<span>Paste a YouTube or Vimeo address in Options.</span>';
    return `<figure class="pc-figure pc-video-figure"${edit}><div class="pc-video-empty">` +
      `<span class="pc-placeholder-tag">Video needed</span>${urlField}</div>${caption}</figure>`;
  }
  const coverKey = `${p.slug}/${slot.id}-cover`;
  const cover = ctx.images[coverKey];
  const coverSrc = cover ? (ctx.opts.imageUrl?.(coverKey) ?? prefix + imagePath(p.slug, `${slot.id}-cover`, cover.ext)) : null;
  const label = slot.caption?.trim() ? `Play video: ${slot.caption.trim()}` : `Play ${providerLabel(slot.provider)} video`;
  const field = coverSrc
    ? `<img class="pc-video-cover" src="${esc(coverSrc)}" alt="" loading="lazy">`
    : `<span class="pc-video-field"><span class="pc-video-provider">${providerLabel(slot.provider)} video</span></span>`;
  return `<figure class="pc-figure pc-video-figure"${edit}>` +
    `<div class="pc-video"${styleAttr(imageOverrideStyle(ov))} data-pc-video-embed="${esc(videoEmbedUrl(slot))}" data-pc-video-title="${esc(slot.caption?.trim() || 'Video player')}">` +
    `${field}<button type="button" class="pc-video-play" aria-label="${esc(label)}">${icon('play')}</button></div>` +
    `<noscript><p><a href="${esc(videoWatchUrl(slot))}" rel="noopener">Watch on ${providerLabel(slot.provider)}</a></p></noscript>${caption}</figure>`;
}

const cleanName = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/**
 * Header brand: the owner name first, then the studio or site name in a
 * quieter shade beside it, only when the two actually differ. No eyebrow
 * line over the headline. With no owner name yet, the studio name (or the
 * "Portfolio" fallback) stands alone instead of pairing with a placeholder.
 * Both names stay editable in the preview as their own fields.
 */
function brandHtml(ctx: Ctx, prefix: string): string {
  const home = ctx.project.pages.find((p) => p.pageType === 'home');
  const hasOwner = !!(cleanName(ctx.project.settings.ownerName) || cleanName(home?.answers.name));
  const differs = ctx.siteName.trim().toLowerCase() !== ctx.ownerName.trim().toLowerCase();
  const primary = hasOwner
    ? siteReleaseWrap(ctx, `<span class="pc-brand-owner"${ed(ctx, 'data-pc-field="owner-name" data-placeholder="Your name"')}>${esc(ctx.ownerName)}</span>`, 'ownerName', 'your name')
    : siteReleaseWrap(ctx, `<span class="pc-brand-owner"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Studio or site name"')}>${esc(ctx.siteName)}</span>`, 'siteName', 'studio or site name');
  const studio = hasOwner && differs
    ? `<span class="pc-brand-studio"><span aria-hidden="true">&middot;</span> ${siteReleaseWrap(ctx, `<span${ed(ctx, 'data-pc-field="site-name" data-placeholder="Studio or site name"')}>${esc(ctx.siteName)}</span>`, 'siteName', 'studio or site name')}</span>`
    : '';
  return `<a class="pc-brand" href="${prefix || './'}">${primary}${studio}</a>`;
}

function navHtml(ctx: Ctx, current: PortfolioPageV1 | null, prefix: string): string {
  const items: string[] = [];
  const link = (p: PortfolioPageV1, cls: string) => {
    const isCur = current && current.slug === p.slug && current.pageType === p.pageType;
    return releaseWrap(ctx, `<a class="${cls}${isCur ? ' active' : ''}"${isCur ? ' aria-current="page"' : ''} href="${prefix}${pageDir(p)}"${ed(ctx, `data-pc-field="nav-label" data-pc-nav-slug="${esc(p.slug)}" data-pc-nav-type="${p.pageType}"`)}>${esc(p.navLabel)}</a>`, draftOf(ctx, p), 'navLabel', 'menu label', true);
  };
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy' && p.includeInNav);
  for (const p of ctx.pages) {
    if (p.pageType === 'caseStudy' || !p.includeInNav) continue;
    if (p.pageType === 'contact' && work.length) items.push(workMenu());
    items.push(`<li class="pc-nav-item">${link(p, 'pc-nav-link')}</li>`);
  }
  if (work.length && !ctx.pages.some((p) => p.pageType === 'contact' && p.includeInNav)) items.push(workMenu());
  function workMenu(): string {
    const inWork = current?.pageType === 'caseStudy';
    return `<li class="pc-nav-item pc-dropdown">` +
      siteReleaseWrap(ctx, `<a class="pc-nav-link pc-dropdown-toggle${inWork ? ' active' : ''}" href="${prefix}#work" role="button" data-nav-dropdown aria-haspopup="true" aria-expanded="false"${ed(ctx, 'data-pc-work-menu')}>${esc(ctx.workHeading)}</a>`, 'workHeading', 'work heading') +
      `<ul class="pc-dropdown-menu">${work.map((p) => `<li>${link(p, 'pc-dropdown-item')}</li>`).join('')}</ul></li>`;
  }
  return `<header class="pc-container-fluid pc-fixed-top header">
    <nav class="pc-navbar">
      <div class="pc-container pc-navbar-inner">
        ${brandHtml(ctx, prefix)}
        <button class="pc-nav-toggler" type="button" data-nav-toggle aria-controls="siteNav" aria-expanded="false" aria-label="Toggle navigation"><span class="pc-nav-toggler-icon"></span></button>
        <div class="pc-nav-collapse" id="siteNav">
          <ul class="pc-nav-list">
            ${items.join('\n            ')}
          </ul>
        </div>
      </div>
    </nav>
  </header>`;
}

function layout(ctx: Ctx, page: PortfolioPageV1 | null, title: string, description: string, main: string): string {
  const dir = page ? pageDir(page) : '';
  const prefix = rootPrefix(dir);
  const base = ctx.project.settings.siteUrl.replace(/\/+$/, '');
  const canonical = page && base ? `\n  <link rel="canonical" href="${esc(`${base}/${dir}`)}">` : '';
  const css = ctx.opts.inlineCss
    ? `<style>${siteCss(ctx.design.style, ctx.design.preset.id, { media: pageHasMedia(page) })}${ctx.opts.editable ? EDIT_CSS : ''}</style>`
    : `<link href="${prefix}assets/site.css" rel="stylesheet">`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">${canonical}
  <meta name="generator" content="Benchdog Works v0.9">
  ${css}
</head>
<body class="pc-design-${ctx.design.preset.id}">
  ${navHtml(ctx, page, prefix)}
  <main id="content">
${main}
  </main>
  <footer class="site-footer">${ctx.design.slots.intro === 'spec-sheet' ? `
    <div class="pc-container">
      <div class="pc-cat-footer-name" aria-hidden="true">${esc(ctx.ownerName)}</div>
      <div class="pc-footer-inner">
        <span class="pc-footer-name"${ed(ctx, 'data-pc-owner-name')}>&copy; ${new Date().getFullYear()} ${esc(ctx.ownerName)}</span>
        ${ctx.project.settings.showCredit === false ? '' : '<span>Built with Benchdog Works</span>'}
      </div>
    </div>` : `
    <div class="pc-container pc-footer-inner">
      <span class="pc-footer-name"${ed(ctx, 'data-pc-owner-name')}>&copy; ${new Date().getFullYear()} ${esc(ctx.ownerName)}</span>
      ${ctx.project.settings.showCredit === false ? '' : '<span>Built with Benchdog Works</span>'}
    </div>`}
  </footer>
  ${NAV_SCRIPT}${pageHasMedia(page) ? `\n  ${VIDEO_SCRIPT}` : ''}
  ${FILE_LINK_SHIM}
</body>
</html>
`;
}

/** The headline alone, plus a smaller line under it (subtitle, or parts split off an old "A | B | Site" title). */
export function headingParts(p: PortfolioPageV1, siteNames: string[]): { headline: string; subtitle: string } {
  const split = splitTitle(p.title, siteNames);
  return { headline: split.headline, subtitle: p.subtitle?.trim() || split.extra.join(' · ') };
}
const heading = (ctx: Ctx, p: PortfolioPageV1) => headingParts(p, [ctx.siteName, ctx.ownerName]);

/** Browser tab title: "Headline | Site name". The site name never appears in on-page headings. */
function pageTitle(ctx: Ctx, p: PortfolioPageV1): string {
  const { headline } = heading(ctx, p);
  const plain = stripInline(headline);
  return plain.toLowerCase() === ctx.siteName.toLowerCase() ? plain : `${plain} | ${ctx.siteName}`;
}

const ed = (ctx: Ctx, attrs: string): string => (ctx.opts.editable ? ` ${attrs}` : '');

/** Preview only: an un-edit (release) button over a hand-edited field. It
 *  removes the field's hand-edit protection, so the next AI revise may
 *  replace it; where the last AI reply still holds the original, that
 *  wording comes back at once. Absolute overlay, shown on hover or focus,
 *  so it never shifts the layout and never reaches the built site. */
function releaseWrap(ctx: Ctx, html: string, draft: PageDraft | undefined, path: string, label: string, inline = false): string {
  if (!ctx.opts.editable || !draft || !(draft.editedFields ?? []).includes(path)) return html;
  return `<span class="pc-release-anchor${inline ? ' pc-release-inline' : ''}">${html}<button type="button" class="pc-release" data-pc-release="${esc(path)}" data-pc-release-draft="${esc(draft.id)}" aria-label="Un-edit ${esc(label)}: let AI revise this again" title="Un-edit: let AI revise this again" contenteditable="false">${icon('rotateCcw')}</button></span>`;
}
function siteReleaseWrap(ctx: Ctx, html: string, key: 'ownerName' | 'siteName' | 'workHeading', label: string): string {
  if (!ctx.opts.editable || !ctx.project.settings[key]) return html;
  return `<span class="pc-release-anchor pc-release-inline">${html}<button type="button" class="pc-release" data-pc-release-site="${key}" aria-label="Un-edit ${esc(label)}: use the name from your answers again" title="Un-edit: use the name from your answers again" contenteditable="false">${icon('rotateCcw')}</button></span>`;
}
const draftOf = (ctx: Ctx, p: PortfolioPageV1) => ctx.project.pages.find((d) => d.content === p);

/** This design's inspector fiddles for one element, by stable id. */
const overrideOf = (ctx: Ctx, id: string): ElementOverride => ctx.design.stash.elements[id] ?? {};
const bleedClass = (o: ElementOverride): string => (o.bleed ? ' pc-ov-bleed' : '');

/**
 * The block toolbar, a horizontal strip above the block (never in the flow). It holds
 * the Options icon button and the horizontal width slider, in that order.
 * Options is an icon button with its full label as the accessible name.
 */
function widthControls(ctx: Ctx, b: { kind: string; width: number }): string {
  if (!ctx.opts.editable) return '';
  const label = b.kind === 'text' ? 'text block' : b.kind === 'file' ? 'file download'
    : b.kind === 'head' ? 'header text' : b.kind;
  return `<div class="pc-wctl" role="group" aria-label="Block layout" contenteditable="false">` +
    `<button type="button" data-pc-open aria-label="Options" title="Edit or remove this ${label}">${icon('settings')}</button>` +
    widthBarHtml({ value: b.width, valueAttr: 'data-pc-width', ariaLabel: 'Width on desktop' }) + `</div>` +
    `<button type="button" class="pc-drag" data-pc-drag aria-label="Drag to move this block" title="Drag to move. Arrow keys move and resize a focused block." contenteditable="false">${icon('grip')}</button>` +
    `<div class="pc-resize" data-pc-resize aria-hidden="true" contenteditable="false"></div>`;
}

/** H2 keeps the site's section style; H3 and H4 use smaller heading sizes so they read as sub-headings. */
const HEADING_CLASS: Record<number, string> = { 2: '', 3: ' class="pc-h5"', 4: ' class="pc-h6"', 5: ' class="pc-h6 pc-uppercase pc-muted"' };

/**
 * Preview only: a heading or body field in a wrapper that holds its remove (⨉) button.
 * The wrapper is unstyled and adds no height; the button is absolutely positioned at the
 * field's top-right corner and only shows while the field is hovered or focused. The built
 * site has neither the wrapper nor the button.
 */
function fieldWrap(ctx: Ctx, fieldHtml: string, field: 'heading' | 'body', sectionIndex: number): string {
  if (!ctx.opts.editable) return fieldHtml;
  const label = field === 'heading' ? 'Remove heading' : 'Remove body text';
  return `<div class="pc-fieldwrap">${fieldHtml}<button type="button" class="pc-field-remove" data-pc-remove-field="${field}" data-pc-section="${sectionIndex}" aria-label="${label}" contenteditable="false">${icon('eyeOff')}</button></div>`;
}

/** True when this text block shows anything in the built site: a heading with words, or body text. */
function textVisible(s: Section): boolean {
  return (!!s.heading?.trim() && s.headingLevel !== 'none') || (!!s.body.trim() && s.bodyStyle !== 'none');
}

function blockHtml(ctx: Ctx, p: PortfolioPageV1, b: Block, prefix: string, levels: ReturnType<typeof headingLevels>, inStack = false): string {
  // A full-width text block starts at the design's reading measure, as a
  // block span the person can widen, not a hidden max-width on the text
  // inside a wider block. The text always fills its block. Inside a
  // stacked column the column span is the measure, so text fills it.
  const measureSpan = !inStack && b.kind === 'text' && b.width >= 12
    ? { classic: 12, editorial: 8, gallery: 6, index: 7, idesign: p.pageType === 'home' ? 8 : 9, darkroom: 7 }[ctx.design.preset.id]
    : b.width;
  const centerCls = ctx.design.preset.id === 'idesign' && b.kind === 'text'
    ? ` pc-head-center-${measureSpan}` : '';
  const cls = `${widthClass(measureSpan)} pc-block${centerCls}`;
  if (b.kind === 'text') {
    const s = p.sections[b.sectionIndex];
    const ov = s.id ? overrideOf(ctx, `text:${s.id}`) : {};
    const i = b.sectionIndex;
    const headingRemoved = s.headingLevel === 'none';
    const bodyRemoved = s.bodyStyle === 'none';
    const bodyCls = s.bodyStyle === 'lead' || s.bodyStyle === 'small' ? ` pc-${s.bodyStyle}` : '';
    // A heading that is not removed renders in the preview even when its words are
    // empty, so the person can type it after adding it back; the built site only
    // renders a heading with words (its level is null without them).
    const level = levels[i];
    const headingLevel: 2 | 3 | 4 | 5 = level ?? (s.headingLevel === 'none' ? 2 : (s.headingLevel ?? 2));
    const headingScale = { 2: 1.5, 3: 1.25, 4: 1, 5: 0.85 }[headingLevel];
    const headingField = `<h${headingLevel}${HEADING_CLASS[headingLevel]}${styleAttr(textOverrideStyle(ov, headingScale))}${ed(ctx, `data-pc-field="heading" data-pc-section="${i}" data-placeholder="Add a heading"`)}>${inline(s.heading ?? '')}</h${headingLevel}>`;
    const headingHtml = !headingRemoved && (ctx.opts.editable || level !== null) ? fieldWrap(ctx, releaseWrap(ctx, headingField, draftOf(ctx, p), `sections.${i}.heading`, 'heading'), 'heading', i) : '';
    const bodyField = `<div class="pc-body${bodyCls}"${styleAttr(textOverrideStyle(ov))}${ed(ctx, `data-pc-field="body" data-pc-section="${i}" data-placeholder="Write your text here"`)}>${markdownToHtml(s.body)}</div>`;
    const bodyHtml = !bodyRemoved && (ctx.opts.editable || s.body.trim()) ? fieldWrap(ctx, releaseWrap(ctx, bodyField, draftOf(ctx, p), `sections.${i}.body`, 'body text'), 'body', i) : '';
    // Both elements removed: the block is empty. In the preview it still renders,
    // with a note, so the person can click it and add one back. The built site
    // never reaches this block (blocksHtml leaves it out).
    const emptyHtml = ctx.opts.editable && headingRemoved && bodyRemoved
      ? `<div class="pc-empty-block" contenteditable="false">Empty block. Open Options to add a heading or body text back.</div>`
      : '';
    return `      <div class="${cls}${bleedClass(ov)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-block="text" data-pc-section="${i}" tabindex="0"`)}>${widthControls(ctx, { ...b, width: measureSpan })}
        <div class="pc-text">
          ${headingHtml}
          ${bodyHtml}
          ${emptyHtml}
        </div>
      </div>`;
  }
  if (b.kind === 'file' || b.kind === 'video') {
    const slot = mediaAt(p, b)!;
    const mov = overrideOf(ctx, `${b.kind}:${slot.id}`);
    const inner = b.kind === 'file' ? fileFigure(ctx, p, b.fileIndex, prefix) : videoFigure(ctx, p, b.videoIndex, prefix);
    return `      <div class="${cls}${bleedClass(mov)}"${styleAttr(sectionOverrideStyle(mov))}${ed(ctx, `data-pc-block="${b.kind}" data-pc-${b.kind}="${b.kind === 'file' ? b.fileIndex : b.videoIndex}" tabindex="0"`)}>${widthControls(ctx, b)}${inner}</div>`;
  }
  const iov = overrideOf(ctx, `image:${p.images[b.imageIndex].id}`);
  // Gallery case studies: a full-width image breaks edge to edge between
  // text bursts. The break is plain by default (the image itself bleeds);
  // an explicit framed/field override still wins. Narrower images keep the
  // design's field-backed default and their place in the row.
  const galBreak = !inStack && ctx.design.slots.caseStudy === 'bleed-breaks' && p.pageType === 'caseStudy' && b.width >= 12;
  // Darkroom: a full-width image breaks edge to edge on any page, the
  // photograph at viewport width between reading-column text.
  const drBreak = !inStack && ctx.design.slots.caseStudy === 'photo-bleed' && b.width >= 12;
  return `      <div class="${cls}${bleedClass(iov)}${galBreak ? ' pc-gal-break' : ''}${drBreak ? ' pc-dr-break' : ''}"${styleAttr(sectionOverrideStyle(iov))}${ed(ctx, `data-pc-block="image" data-pc-image="${b.imageIndex}" tabindex="0"`)}>${widthControls(ctx, b)}${figure(ctx, p, b.imageIndex, prefix, '', false, galBreak || drBreak ? 'plain' : ctx.design.preset.imageTreatment)}</div>`;
}

/** Preview only: a hover target between rows that adds a block here. Never exported.
    Absolutely positioned over the row gap, so it adds no height to the page. Keyboard
    focusable; the two buttons inside are real buttons. `atEnd` puts it over the gap
    below the last row instead of above its row. */
function insertZone(ctx: Ctx, k: number, atEnd = false, breakBlock?: Block): string {
  if (!ctx.opts.editable) return '';
  const at = breakBlock ? (breakBlock.kind === 'text' ? ` data-pc-break-section="${breakBlock.sectionIndex}"`
    : ` data-pc-break-${breakBlock.kind}="${breakBlock.kind === 'image' ? breakBlock.imageIndex : breakBlock.kind === 'file' ? breakBlock.fileIndex : breakBlock.videoIndex}"`) : '';
  const toggle = breakBlock
    ? `<button type="button" role="menuitem" data-pc-break-toggle="${breakBlock.breakBefore ? 'remove' : 'add'}"${at}>${breakBlock.breakBefore ? 'Remove row break' : 'Add row break here'}</button>`
    : '';
  return `    <div class="pc-insert${atEnd ? ' pc-insert-end' : ''}" data-pc-insert="${k}" contenteditable="false" tabindex="0" role="group" aria-label="Add a block here">` +
    `<button type="button" class="pc-insert-btn" data-pc-insert-btn aria-label="Add a block" aria-haspopup="menu" aria-expanded="false">${icon('plus')}</button>` +
    `<div class="pc-insert-menu" role="menu" aria-label="Add a block"><button type="button" role="menuitem" data-pc-add="text">Add text block</button><button type="button" role="menuitem" data-pc-add="image">Add image</button><button type="button" role="menuitem" data-pc-add="file">Add file</button><button type="button" role="menuitem" data-pc-add="video">Add video</button>${toggle}</div></div>`;
}

/**
 * Body blocks in their stored layout: rows of columns, columns holding
 * blocks stacked vertically. A one-block column is display:contents, so
 * the block itself stays the grid item and migrated pages keep their
 * exact legacy geometry; a stacked column is the grid item, spanning
 * its columns on desktop and all 12 on phones, where columns read
 * column by column in DOM order.
 * In the editable preview, each row sits in a wrapper that carries the row's margin, and an
 * insert zone sits inside that wrapper over the gap above the row (the last wrapper also
 * holds the zone for after the last row), carrying the section index a new block would go
 * before. A page with no blocks gets one zone in an empty area. The zones are absolutely
 * positioned, so the preview rows sit exactly where the built site puts them.
 */
function blocksHtml(ctx: Ctx, p: PortfolioPageV1, prefix: string): string {
  const visible = (im: ImageSlot, j: number) => ctx.opts.editable || !im.optional || imgSrc(ctx, p.slug, im, prefix) !== null;
  const levels = headingLevels(p.sections);
  // In the built site, a text block with neither a heading nor a body to show renders
  // nothing, so it takes no column. In the preview it stays, empty, so the person can
  // click it and add an element back. Images attached to the section are separate blocks
  // and stay either way.
  const blocks = ctx.opts.editable ? pageBlocks(p, visible) : pageBlocks(p, visible).filter((b) => b.kind !== 'text' || textVisible(p.sections[b.sectionIndex]));
  const byKey = new Map(blocks.map((b) => [blockKey(p, b), b]));
  // The stored layout, reconciled with current flat data, filtered to
  // the blocks this render shows. Columns left empty dissolve here too.
  const rows: LayoutRow[] = normalizeLayout(p).rows
    .map((row) => ({
      id: row.id,
      columns: row.columns
        .map((col) => ({ ...col, blocks: col.blocks.filter((k) => byKey.has(k)) }))
        .filter((col) => col.blocks.length),
    }))
    .filter((row) => row.columns.length);
  const rowHtml = (row: LayoutRow) => {
    const stacked = row.columns.some((c) => c.blocks.length > 1);
    const inner = row.columns.map((col) => {
      const ids = ed(ctx, `data-pc-layout-row="${esc(row.id)}" data-pc-layout-column="${esc(col.id)}"`);
      if (col.blocks.length === 1)
        return `      <div class="pc-layout-col"${ids}>\n${blockHtml(ctx, p, byKey.get(col.blocks[0])!, prefix, levels)}\n      </div>`;
      const stack = col.blocks.map((k) => blockHtml(ctx, p, byKey.get(k)!, prefix, levels, true)).join('\n');
      return `      <div class="pc-layout-col pc-layout-stack ${widthClass(col.span)}"${ids}>\n${stack}\n      </div>`;
    }).join('\n');
    return `    <div class="pc-row${stacked ? ' pc-row-stacked' : ''}">\n${inner}\n    </div>`;
  };
  if (!ctx.opts.editable) return rows.map(rowHtml).join('\n');
  if (!rows.length) return `    <div class="pc-insert-empty">${insertZone(ctx, 0)}</div>`;
  const parts: string[] = [];
  rows.forEach((row, ri) => {
    const first = byKey.get(row.columns[0].blocks[0])!;
    // A new block goes before the section this row starts with: the text
    // block's own index, or the section the first image sits on.
    const k = blockSectionIndex(p, first);
    const trailing = ri === rows.length - 1 ? `\n${insertZone(ctx, p.sections.length, true)}` : '';
    const marker = first.breakBefore ? `${breakMarker(ctx, p, first)}\n` : '';
    parts.push(`    <div class="pc-rowwrap">\n${insertZone(ctx, k, false, ri > 0 ? first : undefined)}\n${marker}${rowHtml(row)}${trailing}\n    </div>`);
  });
  return parts.join('\n');
}

/** Preview only: a hover-only dotted line in the row gap where a break was added, with an icon button to remove it. Absolute overlay, zero flow height. Never exported. */
function breakMarker(ctx: Ctx, p: PortfolioPageV1, b: Block): string {
  if (!ctx.opts.editable) return '';
  const slot = b.kind === 'text' ? null : mediaAt(p, b);
  const name = b.kind === 'text' ? (p.sections[b.sectionIndex].heading ?? 'text block')
    : b.kind === 'file' ? `file ${(slot as FileBlock).name || slot!.id}` : `${b.kind} ${slot!.id}`;
  const at = b.kind === 'text' ? `data-pc-break-section="${b.sectionIndex}"`
    : `data-pc-break-${b.kind}="${b.kind === 'image' ? b.imageIndex : b.kind === 'file' ? b.fileIndex : b.videoIndex}"`;
  return `    <div class="pc-break" role="group" aria-label="Row break before ${esc(name)}" contenteditable="false" ${at}>` +
    `<button type="button" data-pc-break-remove aria-label="Remove row break before ${esc(name)}" title="Remove row break">\u00d7</button></div>`;
}

/**
 * Top of the page: the header section. Headline, subtitle, and intro are
 * blocks in their own row, editable like body blocks (hover outline,
 * width, drag, full inspector), and blocks added by hand join the same
 * row. Body blocks never wrap onto it. Each design's intro composition
 * is the default layout of that row (see .pc-head-default rules in
 * site-css); a width the person sets replaces the default span. The
 * navbar above stays its own thing, never a column in this row.
 */
function pageHead(ctx: Ctx, p: PortfolioPageV1, prefix: string): string {
  const dark = p.pageType === 'home';
  const { headline, subtitle } = heading(ctx, p);
  const lede = hasLede(p) ? p.sections[0].body : null;
  const muted = 'pc-muted';
  const subPlaceholder = {
    home: 'Add a sentence about the value you provide',
    caseStudy: 'Add a short line: client, project type, year',
    about: 'Add a short line about who you are and what you do',
    contact: 'Add a short line about how to reach you',
  }[p.pageType];
  const draftId = draftOf(ctx, p)?.id ?? p.slug;
  const headOv = (field: HeaderField) => overrideOf(ctx, `head:${draftId}:${field}`);
  // The studio or site name lives in the header brand beside the owner
  // name, never as an eyebrow line over the headline. When the headline
  // itself is the site name, the headline is that editable field; otherwise
  // the headline is the page title, as it has always been.
  const headlineIsSiteName = dark && headline.trim().toLowerCase() === ctx.siteName.trim().toLowerCase();

  const fieldInner = (field: HeaderField): string => {
    if (field === 'headline') {
      const el = `<h1 class="${dark ? 'pc-display-home' : 'pc-display-page'} pc-headline"${styleAttr(textOverrideStyle(headOv('headline'), 2.5))}${ed(ctx, `data-pc-field="${headlineIsSiteName ? 'site-name' : 'title'}"`)}>${headlineIsSiteName ? esc(headline) : inline(headline)}</h1>`;
      return headlineIsSiteName
        ? siteReleaseWrap(ctx, el, 'siteName', 'studio or site name')
        : releaseWrap(ctx, el, draftOf(ctx, p), 'title', 'headline');
    }
    if (field === 'subtitle') {
      if (!subtitle && !ctx.opts.editable) return '';
      const el = `<p class="pc-subtitle ${muted}"${styleAttr(textOverrideStyle(headOv('subtitle'), 1.15))}${ed(ctx, `data-pc-field="subtitle" data-placeholder="${subPlaceholder}"`)}>${inline(subtitle)}</p>`;
      return releaseWrap(ctx, el, draftOf(ctx, p), 'subtitle', 'line under the headline');
    }
    // An empty intro still renders in the preview, with a placeholder, so it
    // can be typed in; the built site shows nothing until it has words.
    if (lede === null || (lede === '' && !ctx.opts.editable)) return '';
    const el = `<div class="${muted} pc-lede"${styleAttr(textOverrideStyle(headOv('lede'), 1.25))}${ed(ctx, 'data-pc-field="body" data-pc-section="0" data-placeholder="Add intro text"')}>${markdownToHtml(lede)}</div>`;
    return releaseWrap(ctx, el, draftOf(ctx, p), 'sections.0.body', 'intro text');
  };

  const levels = headingLevels(p.sections);
  const itemHtml = (item: HeaderItem): string => {
    if (item.kind === 'field') {
      const inner = fieldInner(item.field);
      if (!inner) return '';
      const ov = headOv(item.field);
      const width = headerFieldWidth(p, item.field);
      // The span this design gives the field by default, so width controls
      // and drag-resize start from the designed size, not from full width.
      const intro = ctx.design.slots.intro;
      const defaultSpan = intro === 'band' ? (item.field === 'headline' ? (dark ? 6 : 7) : dark ? 9 : 12)
        : intro === 'statement' ? (item.field === 'headline' ? 8 : item.field === 'subtitle' ? 5 : 7)
        : intro === 'exhibition' ? (item.field === 'headline' ? (dark ? 8 : 7) : 6)
        : intro === 'spec-sheet' ? (item.field === 'headline' ? 6 : dark ? 7 : 12)
        : intro === 'centered-statement' ? 8
        : item.field === 'headline' ? (dark ? 8 : 6) : item.field === 'subtitle' ? 8 : 6;
      const centerCls = ctx.design.preset.id === 'idesign' && width ? ` pc-head-center-${width}` : '';
      const cls = `pc-col pc-block pc-head-block pc-head-${item.field}${width ? ` pc-w-${width} pc-head-custom` : ' pc-head-default'}${centerCls}${bleedClass(ov)}`;
      return `      <div class="${cls}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-block="head" data-pc-head-field="${item.field}" data-pc-cols="${width ?? defaultSpan}" tabindex="0"`)}>${widthControls(ctx, { kind: 'head', width: width ?? defaultSpan })}
        <div class="pc-text">${inner}</div>
      </div>`;
    }
    // A block added into the header row renders exactly like a body block.
    let block: Block | null = null;
    if (item.kind === 'text') {
      const i = p.sections.findIndex((s) => s.id === item.id);
      if (i < 0) return '';
      if (!ctx.opts.editable && !textVisible(p.sections[i])) return '';
      block = { kind: 'text', sectionIndex: i, width: sectionWidth(p.sections[i]), breakBefore: false };
    } else {
      const list = item.kind === 'image' ? p.images : item.kind === 'file' ? (p.files ?? []) : (p.videos ?? []);
      const i = list.findIndex((b) => b.id === item.id);
      if (i < 0) return '';
      if (item.kind === 'image' && !ctx.opts.editable && p.images[i].optional && !imgSrc(ctx, p.slug, p.images[i], prefix)) return '';
      const width = mediaWidth(item.kind, list[i]);
      block = item.kind === 'image' ? { kind: 'image', imageIndex: i, width, breakBefore: false }
        : item.kind === 'file' ? { kind: 'file', fileIndex: i, width, breakBefore: false }
        : { kind: 'video', videoIndex: i, width, breakBefore: false };
    }
    return blockHtml(ctx, p, block, prefix, levels);
  };

  const items = headerItems(p);
  const customized = !!p.header;
  // Index home keeps its spec sheet beside the statement by default; it is
  // design furniture in the header row, not a block the person moves.
  const spec = ctx.design.slots.intro === 'spec-sheet' && dark
    ? `\n      <div class="pc-col pc-head-spec">${homeSpecSheet(ctx)}</div>` : '';
  const row = `    <div class="pc-head-row${customized ? ' pc-head-customized' : ''}">\n${items.map(itemHtml).filter(Boolean).join('\n')}${spec}\n    </div>`;
  // Preview only: add a block into the header row. Absolute overlay on the
  // section's bottom edge, so the preview matches the published page.
  const insert = ctx.opts.editable
    ? `\n    <div class="pc-insert pc-head-insert" data-pc-insert-header="${esc(headerItemKey(items[items.length - 1]))}" contenteditable="false" tabindex="0" role="group" aria-label="Add a block to the header">` +
      `<button type="button" class="pc-insert-btn" data-pc-insert-btn aria-label="Add a block to the header" aria-haspopup="menu" aria-expanded="false">${icon('plus')}</button>` +
      `<div class="pc-insert-menu" role="menu" aria-label="Add a block to the header"><button type="button" role="menuitem" data-pc-add-header="text">Add text block</button><button type="button" role="menuitem" data-pc-add-header="image">Add image</button><button type="button" role="menuitem" data-pc-add-header="file">Add file</button><button type="button" role="menuitem" data-pc-add-header="video">Add video</button></div></div>`
    : '';
  const section = (cls: string) => `    <div class="${cls} pc-head-section">\n${row}${insert}\n    </div>`;
  switch (ctx.design.slots.intro) {
    case 'exhibition': return section('pc-container pc-gal-head');
    case 'spec-sheet': return section('pc-container pc-cat-head');
    case 'photo-statement': return section('pc-container pc-dr-head');
    case 'centered-statement': return section('pc-id-head');
    case 'statement': return section('pc-container pc-content pc-ed-head');
    default:
      return dark
        ? `    <div class="pc-container-fluid pc-hero">\n      <div class="pc-container pc-head-section">\n${row}${insert}\n      </div>\n    </div>`
        : section('pc-container pc-content pc-head');
  }
}

/** A year plainly stated in existing content, or ''. Sources, in order:
 *  the case study's own "Year and duration" answer, its subtitle (the
 *  prompt puts client, type, and year there), a legacy Year fact. Never
 *  inferred from edit dates or anything else; blank stays blank. */
export function derivedYear(ctx: Ctx, p: PortfolioPageV1): string {
  const yearIn = (v: unknown) => (typeof v === 'string' ? v.match(/\b(?:19|20)\d{2}\b/)?.[0] ?? '' : '');
  return yearIn(draftOf(ctx, p)?.answers.yearDuration)
    || yearIn(p.subtitle)
    || yearIn(p.facts.find((f) => /year/i.test(f.label))?.value);
}

/** Spec-sheet rows derived from answers that already exist. A row with no
 *  honest value is left out entirely; nothing is invented to fill the sheet. */
function specRows(rows: [string, string][]): string {
  const shown = rows.filter(([, v]) => v.trim());
  if (!shown.length) return '';
  return `<div class="pc-cat-spec">${shown.map(([label, value]) =>
    `<div class="pc-cat-spec-row"><span class="pc-cat-spec-label">${esc(label)}</span><span class="pc-cat-spec-value">${esc(value.trim())}</span></div>`).join('')}</div>`;
}

function homeSpecSheet(ctx: Ctx): string {
  const home = ctx.project.pages.find((p) => p.pageType === 'home');
  const contact = ctx.project.pages.find((p) => p.pageType === 'contact');
  const differs = ctx.siteName.trim().toLowerCase() !== ctx.ownerName.trim().toLowerCase();
  return specRows([
    ['Name', ctx.ownerName],
    ['Studio', differs ? ctx.siteName : ''],
    ['Location', contact?.answers.location ?? ''],
    ['Clients', home?.answers.wantedClients ?? ''],
    ['Availability', contact?.answers.howStart ?? ''],
  ]);
}

/** Sticky spec rail for Index case studies, from the case study's own
 *  answers. Rows without a value are omitted; with no rows, no rail. */
function caseSpecRail(ctx: Ctx, p: PortfolioPageV1): string {
  const a = draftOf(ctx, p)?.answers ?? {};
  const sheet = specRows([
    ['Client', a.client ?? ''],
    ['Role', a.role ?? ''],
    ['Year', a.yearDuration ?? derivedYear(ctx, p)],
  ]);
  return sheet ? `<aside class="pc-cat-rail">${sheet}</aside>` : '';
}

/** Which image a case study shows on its home-page card by default: its first image (-1 when none). */
export function cardImageIndex(p: Pick<PortfolioPageV1, 'images'>): number {
  return p.images.length ? 0 : -1;
}

/**
 * Which image a case study's home-page card shows, and how it is cropped.
 * An image stored under "slug/card" is made for the card and wins over the
 * chosen card image; the crop settings live on the page's draft (hand-set, never from the AI).
 */
function cardPhoto(ctx: Ctx, p: PortfolioPageV1, prefix: string): { src: string; alt: string; fit: string; position: string } | null {
  const draft = ctx.project.pages.find((d) => d.content === p);
  const card = draft?.card;
  const fit = card?.fit === 'contain' ? 'contain' : 'cover';
  const position = card?.position?.trim() || 'center';
  const chosen = card?.imageId ? p.images.find((im) => im.id === card.imageId) : undefined;
  const hero = chosen ?? p.images[cardImageIndex(p)];
  const cardFile = ctx.images[`${p.slug}/card`];
  if (cardFile) {
    const src = ctx.opts.imageUrl?.(`${p.slug}/card`) ?? prefix + imagePath(p.slug, 'card', cardFile.ext);
    return { src, alt: card?.alt?.trim() || (hero ? hero.alt : p.navLabel), fit, position };
  }
  if (!hero) return null;
  const src = imgSrc(ctx, p.slug, hero, prefix);
  if (!src) return null;
  return { src, alt: hero.alt, fit, position };
}

function workCards(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const cards = work.map((p) => {
    const hero = p.images[cardImageIndex(p)];
    const photo = cardPhoto(ctx, p, prefix);
    const line = outlineClass(hero);
    const media = photo
      ? `<img src="${esc(photo.src)}" class="pc-card-img${line}" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : `<div class="pc-card-img pc-card-ph${line}" aria-hidden="true">${esc(p.navLabel)}</div>`;
    const ov = overrideOf(ctx, `card:${p.slug}`);
    return `<a class="pc-card${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}>${media}
          <div class="pc-card-body">${releaseWrap(ctx, `<h3 class="pc-card-title"${styleAttr(textOverrideStyle(ov, 1.25))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-card-text"${styleAttr(textOverrideStyle(ov))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}</div></a>`;
  }).join('\n        ');
  return `    <section class="pc-container pc-section" id="work">
      ${siteReleaseWrap(ctx, `<h2${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</h2>`, 'workHeading', 'work heading')}
      <div class="pc-cards">
        ${cards}
      </div>
    </section>`;
}

function workIndex(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const rows = work.map((p) => {
    const hero = p.images[cardImageIndex(p)];
    const photo = cardPhoto(ctx, p, prefix);
    const line = outlineClass(hero);
    const media = photo
      ? `<img src="${esc(photo.src)}" class="pc-index-thumb${line}" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : `<span class="pc-index-ph${line}" aria-hidden="true">${esc(p.navLabel)}</span>`;
    const ov = overrideOf(ctx, `card:${p.slug}`);
    return `<li><a class="pc-index-row${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}><span class="pc-index-main">${releaseWrap(ctx, `<h3 class="pc-index-title"${styleAttr(textOverrideStyle(ov, 1.6))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-index-text"${styleAttr(textOverrideStyle(ov))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}</span>${media}</a></li>`;
  }).join('\n        ');
  return `    <section class="pc-container pc-section pc-index" id="work">
      ${siteReleaseWrap(ctx, `<h2${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</h2>`, 'workHeading', 'work heading')}
      <ol class="pc-index-list">
        ${rows}
      </ol>
    </section>`;
}

/** Gallery listing: alternating offset exhibits at varied widths, never a
 *  uniform grid. Visual offset is CSS only; DOM and reading order stay the
 *  curated order, and the offset derives away on phones. The image sits
 *  field-backed, the template's answer to gray enterprise screenshots. */
function workGallery(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const items = work.map((p) => {
    const hero = p.images[cardImageIndex(p)];
    const photo = cardPhoto(ctx, p, prefix);
    const line = outlineClass(hero);
    const media = photo
      ? `<img src="${esc(photo.src)}" class="pc-gal-img${line}" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : `<span class="pc-gal-ph${line}" aria-hidden="true">${esc(p.navLabel)}</span>`;
    const ov = overrideOf(ctx, `card:${p.slug}`);
    return `<a class="pc-gal-item${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}><span class="pc-gal-media">${media}</span><span class="pc-gal-main">${releaseWrap(ctx, `<h3 class="pc-gal-title"${styleAttr(textOverrideStyle(ov, 1.6))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-gal-text"${styleAttr(textOverrideStyle(ov))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}</span></a>`;
  }).join('\n        ');
  return `    <section class="pc-container pc-section pc-gal-work" id="work">
      ${siteReleaseWrap(ctx, `<h2${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</h2>`, 'workHeading', 'work heading')}
      <div class="pc-gal-list">
        ${items}
      </div>
    </section>`;
}

/** Index listing: a dense catalog table, project / description /
 *  year. Grid rows, not a <table>: the whole row is one link holding the
 *  editable card title and text fields, which table markup cannot wrap
 *  honestly, so no table roles are claimed either; it reads as a list of
 *  links and looks like a table. The year is derived or blank (see
 *  derivedYear); when no row has one, the column is dropped entirely so
 *  the table never shows an empty column. Pictures are demoted by the
 *  catalog premise; the row is the exhibit label. */
function workCatalog(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const years = work.map((p) => derivedYear(ctx, p));
  const hasYear = years.some(Boolean);
  const rows = work.map((p, i) => {
    const ov = overrideOf(ctx, `card:${p.slug}`);
    return `<li><a class="pc-cat-row${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}>${releaseWrap(ctx, `<h3 class="pc-cat-title"${styleAttr(textOverrideStyle(ov, 1.25))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-cat-text"${styleAttr(textOverrideStyle(ov))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}${hasYear ? `<span class="pc-cat-year">${esc(years[i])}</span>` : ''}</a></li>`;
  }).join('\n        ');
  return `    <section class="pc-container pc-section pc-cat-work" id="work">
      <h2>${siteReleaseWrap(ctx, `<span${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</span>`, 'workHeading', 'work heading')}</h2>
      <div class="pc-cat-table${hasYear ? '' : ' pc-cat-no-year'}">
        <div class="pc-cat-cols" aria-hidden="true"><span>Project</span><span class="pc-cat-col-desc">Description</span>${hasYear ? '<span class="pc-cat-col-year">Year</span>' : ''}</div>
        <ol class="pc-cat-list">
        ${rows}
        </ol>
      </div>
    </section>`;
}

/** iDesign listing: case studies as a two-column tile grid, like the
 *  lower half of a product page, each tile on a flat field, white,
 *  light gray, then black, repeating, with 12px gutters between tiles
 *  and the viewport edge; one column on phones, and a lone last tile
 *  spans the row. No "Work" heading: the tiles follow the statement
 *  directly. Centered title and subhead, one "Learn more" pill (the
 *  case study is the only destination a tile has, so no second action
 *  is invented), and the card image below, flush with the tile's
 *  bottom edge. The whole tile is the link, as in every other listing;
 *  the pill is its visible action, not a nested link. No listing
 *  numbers: order is the curated order, unlabelled. */
function workTiles(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const tiles = work.map((p) => {
    const hero = p.images[cardImageIndex(p)];
    const photo = cardPhoto(ctx, p, prefix);
    const line = outlineClass(hero);
    const media = photo
      ? `<img src="${esc(photo.src)}" class="pc-id-img${line}" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : `<span class="pc-id-ph${line}" aria-hidden="true">${esc(p.navLabel)}</span>`;
    const ov = overrideOf(ctx, `card:${p.slug}`);
    return `<a class="pc-id-tile${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}><span class="pc-id-tile-main">${releaseWrap(ctx, `<h3 class="pc-id-title"${styleAttr(textOverrideStyle(ov, 2.5))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-id-text"${styleAttr(textOverrideStyle(ov, 1.3125))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}<span class="pc-id-actions"><span class="pc-id-pill">Learn more</span></span></span><span class="pc-id-media">${media}</span></a>`;
  }).join('\n        ');
  return `    <section class="pc-id-work" id="work">
      <div class="pc-id-tiles">
        ${tiles}
      </div>
    </section>`;
}

/** Darkroom listing: the work as a full-bleed contact sheet. Image
 *  tiles edge to edge with 2px seams, no chrome, no text at rest.
 *  Hover or keyboard focus darkens the tile with the brand-tinted
 *  overlay and reveals the white title and card text; touch devices
 *  always show the text on a bottom scrim (see DARKROOM_CSS). A case
 *  study with no image is a brand field tile with its white title and
 *  card text showing at rest. Image tiles sit on the page background,
 *  so transparent images read as page.
 *  The whole tile is the link, as in every other listing. */
function workPhotoGrid(ctx: Ctx, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  if (!work.length) return '';
  const tiles = work.map((p) => {
    const photo = cardPhoto(ctx, p, prefix);
    const ov = overrideOf(ctx, `card:${p.slug}`);
    const media = photo
      ? `<img src="${esc(photo.src)}" class="pc-dr-img" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : '';
    return `<a class="pc-dr-tile${photo ? '' : ' pc-dr-empty'}${bleedClass(ov)}" href="${prefix}${pageDir(p)}"${styleAttr(sectionOverrideStyle(ov))}${ed(ctx, `data-pc-card="${p.slug}"`)}>${media}<span class="pc-dr-shade" aria-hidden="true"></span><span class="pc-dr-main">${releaseWrap(ctx, `<h3 class="pc-card-title pc-dr-title"${styleAttr(textOverrideStyle(ov, 1.35))}${ed(ctx, 'data-pc-field="card-title"')}>${esc(stripInline(heading(ctx, p).headline))}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="pc-card-text"${styleAttr(textOverrideStyle(ov))}${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}</span></a>`;
  }).join('\n        ');
  return `    <section class="pc-dr-work" id="work">
      <div class="pc-container pc-dr-work-head">${siteReleaseWrap(ctx, `<h2${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</h2>`, 'workHeading', 'work heading')}</div>
      <div class="pc-dr-grid">
        ${tiles}
      </div>
    </section>`;
}

function workListing(ctx: Ctx, prefix: string): string {
  if (ctx.design.slots.listing === 'index') return workIndex(ctx, prefix);
  if (ctx.design.slots.listing === 'offset') return workGallery(ctx, prefix);
  if (ctx.design.slots.listing === 'table') return workCatalog(ctx, prefix);
  if (ctx.design.slots.listing === 'tiles') return workTiles(ctx, prefix);
  if (ctx.design.slots.listing === 'photo-grid') return workPhotoGrid(ctx, prefix);
  return workCards(ctx, prefix);
}

function contactDetails(draft: PageDraft | undefined): string {
  if (!draft) return '';
  const a = draft.answers;
  const rows: string[] = [];
  const email = a.email?.trim();
  if (email) rows.push(`<p><a class="pc-btn pc-btn-primary pc-btn-lg" href="mailto:${esc(email)}">Email ${esc(email)}</a></p>`);
  if (a.location?.trim()) rows.push(`<p class="pc-mb-1"><strong>Location:</strong> ${esc(a.location.trim())}</p>`);
  const urls = (a.links ?? '').split(/[\s,]+/).filter((u) => /^https?:\/\//i.test(u));
  if (urls.length) rows.push(`<ul class="pc-list-unstyled">${urls.map((u) => `<li><a href="${esc(u)}" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a></li>`).join('')}</ul>`);
  const resume = a.resume?.trim();
  if (resume && /^https?:\/\//i.test(resume)) rows.push(`<p><a class="pc-btn pc-btn-outline" href="${esc(resume)}" rel="noopener">Download capability sheet</a></p>`);
  return rows.length ? `    <section class="pc-section pc-contact">${rows.join('\n')}</section>` : '';
}

export function renderPage(project: SiteProject, page: PortfolioPageV1, images: ImageStore = {}, opts: RenderOptions = {}): string {
  const ctx = ctxFor(project, images, opts);
  const prefix = opts.imageUrl ? '' : rootPrefix(pageDir(page));
  const rail = ctx.design.slots.caseStudy === 'spec-rail' && page.pageType === 'caseStudy' ? caseSpecRail(ctx, page) : '';
  const blocks = blocksHtml(ctx, page, prefix);
  let main = pageHead(ctx, page, prefix) + (rail
    ? `\n    <div class="pc-container pc-content"><div class="pc-cat-rail-grid">${rail}<div>\n${blocks}\n</div></div>\n`
    : `\n    <div class="pc-container pc-content">\n${blocks}\n`);
  if (page.pageType === 'contact') main += contactDetails(project.pages.find((p) => p.pageType === 'contact')) + '\n';
  main += '    </div>\n';
  if (page.pageType === 'home') main += workListing(ctx, prefix) + '\n';
  if (page.pageType === 'caseStudy') main += caseStudyPager(ctx, page, prefix);
  return layout(ctx, page, pageTitle(ctx, page), page.metaDescription, main);
}

function caseStudyPager(ctx: Ctx, page: PortfolioPageV1, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  const i = work.findIndex((p) => p.slug === page.slug);
  if (i < 0 || work.length < 2) return '';
  const prev = work[(i - 1 + work.length) % work.length];
  const next = work[(i + 1) % work.length];
  return `    <nav class="pc-container pc-pager" aria-label="More work">
      <a class="pc-btn pc-btn-outline" href="${prefix}${pageDir(prev)}">&larr; ${esc(prev.navLabel)}</a>
      <a class="pc-btn pc-btn-outline" href="${prefix}${pageDir(next)}">${esc(next.navLabel)} &rarr;</a>
    </nav>\n`;
}

/** Minimal home used only when the Home page has not been written yet. */
function fallbackHome(ctx: Ctx): string {
  const head = ctx.design.slots.intro === 'spec-sheet'
    ? `    <div class="pc-container pc-cat-head pc-head-section"><div class="pc-head-row"><div class="pc-col pc-head-block pc-head-headline pc-head-default"><div class="pc-text">${siteReleaseWrap(ctx, `<h1 class="pc-headline"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div></div><div class="pc-col pc-head-spec">${homeSpecSheet(ctx)}</div></div></div>`
    : ctx.design.slots.intro === 'exhibition'
    ? `    <div class="pc-container pc-gal-head">${siteReleaseWrap(ctx, `<h1 class="pc-display-home pc-headline"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div>`
    : ctx.design.slots.intro === 'statement'
    ? `    <div class="pc-container pc-content pc-ed-head">${siteReleaseWrap(ctx, `<h1 class="pc-headline"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div>`
    : ctx.design.slots.intro === 'photo-statement'
    ? `    <div class="pc-container pc-dr-head">${siteReleaseWrap(ctx, `<h1 class="pc-display-home pc-headline"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div>`
    : ctx.design.slots.intro === 'centered-statement'
    ? `    <div class="pc-id-head">${siteReleaseWrap(ctx, `<h1 class="pc-headline"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div>`
    : `    <div class="pc-container-fluid pc-hero"><div class="pc-container">${siteReleaseWrap(ctx, `<h1 class="pc-display-home"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div></div>`;
  const main = `${head}\n${workListing(ctx, '')}\n`;
  return layout(ctx, null, ctx.siteName, ctx.siteName, main);
}

function notFound(ctx: Ctx): string {
  // GitHub Pages serves 404.html at any depth, so links must be absolute-from-root.
  // We cannot know the repo sub-path here, so link to the site URL when we have it.
  const home = ctx.project.settings.siteUrl ? ctx.project.settings.siteUrl.replace(/\/+$/, '') + '/' : '/';
  const main = `    <div class="pc-container pc-page-pad pc-content"><h1>Page not found</h1><p>That page does not exist. <a href="${esc(home)}">Go to the home page</a>.</p></div>\n`;
  const html = layout({ ...ctx, pages: [] }, null, `Page not found | ${ctx.siteName}`, 'Page not found', main);
  return html.replace(/href="assets\/site.css"/, `href="${esc(home)}assets/site.css"`);
}

export function renderSitemap(project: SiteProject): string {
  const base = project.settings.siteUrl.replace(/\/+$/, '');
  const urls = sitePages(project).map((p) => `  <url><loc>${esc(`${base}/${pageDir(p)}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}

export interface BuildResult {
  files: OutFile[];
  warnings: string[];
}

/** Build every file of the site. Output is sorted by path, so it is fully deterministic. */
export function buildSite(project: SiteProject, images: ImageStore = {}): BuildResult {
  const ctx = ctxFor(project, images, {});
  const warnings: string[] = [];
  const files: OutFile[] = [];
  const pages = ctx.pages;

  if (!pages.some((p) => p.pageType === 'home')) {
    warnings.push('The Home page has no AI copy yet, so a simple placeholder home page was used.');
    files.push({ path: 'index.html', content: fallbackHome(ctx) });
  }
  for (const p of pages) {
    files.push({ path: `${pageDir(p)}index.html`, content: renderPage(project, p, images) });
    for (const im of p.images) {
      const f = images[`${p.slug}/${im.id}`];
      if (f) files.push({ path: imagePath(p.slug, im.id, f.ext), content: f.data });
      else if (!im.optional) warnings.push(`"${p.title}" is still waiting for an image: ${im.suggestedShot}`);
    }
    if (p.pageType === 'caseStudy') {
      const cardFile = images[`${p.slug}/card`];
      if (cardFile) files.push({ path: imagePath(p.slug, 'card', cardFile.ext), content: cardFile.data });
    }
    for (const b of p.files ?? []) {
      const f = images[`${p.slug}/${b.id}`];
      if (f && b.name) files.push({ path: filePath(p, b), content: f.data });
      else warnings.push(`"${p.title}" has a file download with no file yet${b.name ? `: ${b.name}` : ''}. Add it in Options, or delete the block.`);
    }
    for (const b of p.videos ?? []) {
      const cover = images[`${p.slug}/${b.id}-cover`];
      if (cover) files.push({ path: imagePath(p.slug, `${b.id}-cover`, cover.ext), content: cover.data });
      if (!b.videoId) warnings.push(`"${p.title}" has a video block with no YouTube or Vimeo address yet. Paste one in Options, or delete the block.`);
    }
  }
  if (!project.settings.siteUrl) warnings.push('Set the site address (for example https://yourname.github.io) so the sitemap has full links.');
  files.push({ path: '404.html', content: notFound(ctx) });
  files.push({ path: 'assets/site.css', content: siteCss(ctx.design.style, ctx.design.preset.id, { media: projectHasMedia(project) }) });
  files.push({ path: 'sitemap.xml', content: renderSitemap(project) });
  files.push({
    path: 'robots.txt',
    content: `User-agent: *\nAllow: /\n${project.settings.siteUrl ? `Sitemap: ${project.settings.siteUrl.replace(/\/+$/, '')}/sitemap.xml\n` : ''}`,
  });
  files.push({ path: '.nojekyll', content: '' });
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const manifest = {
    generator: 'benchdog-works',
    version: 1,
    design: {
      presetId: ctx.design.preset.id,
      presetVersion: ctx.design.stash.presetVersion,
    },
    files: [...files.map((f) => f.path), MANIFEST_PATH].sort(),
    project,
  };
  files.push({ path: MANIFEST_PATH, content: JSON.stringify(manifest, null, 2) + '\n' });
  return { files, warnings };
}
