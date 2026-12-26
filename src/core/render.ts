// Deterministic static-site renderer. Same project + images in => same files out.
// HTML structure follows the Bootstrap 5 layout of usersimple.com (Gary's portfolio),
// but every page is a real file (/work/<slug>/index.html) with its own title.
import { escapeHtml as esc, markdownToHtml } from './markdown.ts';
import { pageDir, rootPrefix, imagePath } from './paths.ts';
import { EDIT_CSS } from './site-css.ts';
import { siteCss } from './style.ts';
import { widthClass, hasLede, headingLevels, packRows, pageBlocks, type Block } from './blocks.ts';
import { widthBarHtml } from './width-bar.ts';
import { splitTitle } from './titles.ts';
import { resolveSiteText } from './site-text.ts';
import type { Fact, ImageSlot, ImageStore, OutFile, PageDraft, PortfolioPageV1, Section, SiteProject } from './types.ts';

export const BOOTSTRAP_CSS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css';
export const BOOTSTRAP_CSS_SRI = 'sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH';
export const BOOTSTRAP_JS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js';
export const BOOTSTRAP_JS_SRI = 'sha384-YvpcrYf0tY3lHB60NNkmXc5s9fDVZLESaAA55NDzOxhy9GkcIdslK1eN7N6jIeHz';
/** Lets the site be browsed straight from an unzipped folder: folder links get index.html added. */
const FILE_LINK_SHIM = `<script>if(location.protocol==='file:')document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href');if(!/^[a-z]+:/i.test(h)&&!/^#/.test(h)){var p=h.split('#');if(p[0]===''||/\\/$/.test(p[0]))a.setAttribute('href',(p[0]||'./')+'index.html'+(p[1]?'#'+p[1]:''));}});</script>`;
export const MANIFEST_PATH = 'benchdog-works.json';

export interface RenderOptions {
  /** Inline the CSS instead of linking assets/site.css (used for the in-app preview). */
  inlineCss?: boolean;
  /** Override image URLs (preview uses blob: URLs). Receives the store key "slug/id". */
  imageUrl?: (key: string) => string | undefined;
  /** In-app preview only: adds data attributes, width bar and editing styles. Never used for the built site. */
  editable?: boolean;
}

interface Ctx {
  project: SiteProject;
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
  return { project, pages: sitePages(project), images, opts, siteName, ownerName, workHeading };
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

function figure(ctx: Ctx, p: PortfolioPageV1, index: number, prefix: string, cls = '', focusable = false): string {
  const slot = p.images[index];
  const src = imgSrc(ctx, p.slug, slot, prefix);
  const line = outlineClass(slot);
  // In the preview the caption is editable in place; with no caption yet, an
  // empty one waits hidden until the figure is hovered or holds focus, so the
  // preview matches the published page at rest. The built site only ever
  // shows a real caption, with no edit attributes.
  const captionText = slot.caption?.trim() ?? '';
  const captionField = captionText || ctx.opts.editable
    ? `<figcaption class="pc-caption${captionText ? '' : ' pc-caption-empty'}"${ed(ctx, `data-pc-field="caption" data-pc-image="${index}" data-placeholder="Add a caption"`)}>${esc(captionText)}</figcaption>`
    : '';
  const caption = releaseWrap(ctx, captionField, draftOf(ctx, p), `images.${slot.id}.caption`, 'caption');
  const edit = ed(ctx, `data-pc-figure="${index}"${focusable ? ' tabindex="0"' : ''}`);
  if (src) {
    return `<figure class="pc-figure ${cls}"${edit}><img src="${esc(src)}" alt="${esc(slot.alt)}" loading="lazy" class="img-fluid rounded${line}">${caption}</figure>`;
  }
  if (slot.optional) return '';
  return `<figure class="pc-figure ${cls}"${edit}><div class="pc-placeholder${line}" role="img" aria-label="${esc(slot.alt)}">` +
    `<span class="pc-placeholder-tag">Image needed</span><span>${esc(slot.suggestedShot)}</span></div>${caption}</figure>`;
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
  return `<a class="navbar-brand pc-brand" href="${prefix || './'}">${primary}${studio}</a>`;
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
    items.push(`<li class="nav-item">${link(p, 'nav-link')}</li>`);
  }
  if (work.length && !ctx.pages.some((p) => p.pageType === 'contact' && p.includeInNav)) items.push(workMenu());
  function workMenu(): string {
    const inWork = current?.pageType === 'caseStudy';
    return `<li class="nav-item dropdown">` +
      siteReleaseWrap(ctx, `<a class="nav-link dropdown-toggle${inWork ? ' active' : ''}" href="${prefix}#work" role="button" data-bs-toggle="dropdown" aria-expanded="false"${ed(ctx, 'data-pc-work-menu')}>${esc(ctx.workHeading)}</a>`, 'workHeading', 'work heading') +
      `<ul class="dropdown-menu">${work.map((p) => `<li>${link(p, 'dropdown-item')}</li>`).join('')}</ul></li>`;
  }
  return `<header class="container-fluid fixed-top header">
    <nav class="navbar navbar-dark navbar-expand-md">
      <div class="container">
        ${brandHtml(ctx, prefix)}
        <button class="navbar-toggler collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#siteNav" aria-controls="siteNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>
        <div class="collapse navbar-collapse" id="siteNav">
          <ul class="navbar-nav ms-auto">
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
    ? `<style>${siteCss(ctx.project.style)}${ctx.opts.editable ? EDIT_CSS : ''}</style>`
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
  <link href="${BOOTSTRAP_CSS}" rel="stylesheet" integrity="${BOOTSTRAP_CSS_SRI}" crossorigin="anonymous">
  ${css}
</head>
<body>
  ${navHtml(ctx, page, prefix)}
  <main id="content">
${main}
  </main>
  <footer class="site-footer py-4">
    <div class="container d-flex flex-wrap justify-content-between gap-2 small">
      <span${ed(ctx, 'data-pc-owner-name')}>&copy; ${new Date().getFullYear()} ${esc(ctx.ownerName)}</span>
      ${ctx.project.settings.showCredit === false ? '' : '<span>Built with Benchdog Works</span>'}
    </div>
  </footer>
  <script src="${BOOTSTRAP_JS}" integrity="${BOOTSTRAP_JS_SRI}" crossorigin="anonymous"></script>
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
  return headline.toLowerCase() === ctx.siteName.toLowerCase() ? headline : `${headline} | ${ctx.siteName}`;
}

const ed = (ctx: Ctx, attrs: string): string => (ctx.opts.editable ? ` ${attrs}` : '');

/** Preview only: an un-edit (release) button over a hand-edited field. It
 *  removes the field's hand-edit protection, so the next AI revise may
 *  replace it; where the last AI reply still holds the original, that
 *  wording comes back at once. Absolute overlay, shown on hover or focus,
 *  so it never shifts the layout and never reaches the built site. */
function releaseWrap(ctx: Ctx, html: string, draft: PageDraft | undefined, path: string, label: string, inline = false): string {
  if (!ctx.opts.editable || !draft || !(draft.editedFields ?? []).includes(path)) return html;
  return `<span class="pc-release-anchor${inline ? ' pc-release-inline' : ''}">${html}<button type="button" class="pc-release" data-pc-release="${esc(path)}" data-pc-release-draft="${esc(draft.id)}" aria-label="Un-edit ${esc(label)}: let AI revise this again" title="Un-edit: let AI revise this again" contenteditable="false">\u21ba</button></span>`;
}
function siteReleaseWrap(ctx: Ctx, html: string, key: 'ownerName' | 'siteName' | 'workHeading', label: string): string {
  if (!ctx.opts.editable || !ctx.project.settings[key]) return html;
  return `<span class="pc-release-anchor pc-release-inline">${html}<button type="button" class="pc-release" data-pc-release-site="${key}" aria-label="Un-edit ${esc(label)}: use the name from your answers again" title="Un-edit: use the name from your answers again" contenteditable="false">\u21ba</button></span>`;
}
const draftOf = (ctx: Ctx, p: PortfolioPageV1) => ctx.project.pages.find((d) => d.content === p);

/**
 * The block toolbar, a horizontal strip above the block (never in the flow). It holds
 * the Options icon button and the horizontal width slider, in that order.
 * Options is an icon button with its full label as the accessible name.
 */
function widthControls(ctx: Ctx, b: Block): string {
  if (!ctx.opts.editable) return '';
  return `<div class="pc-wctl" role="group" aria-label="Block layout" contenteditable="false">` +
    `<button type="button" data-pc-open aria-label="Options" title="Edit or remove this ${b.kind === 'text' ? 'text block' : 'image'}">⋯</button>` +
    widthBarHtml({ value: b.width, valueAttr: 'data-pc-width', ariaLabel: 'Width on desktop' }) + `</div>` +
    `<button type="button" class="pc-drag" data-pc-drag aria-label="Drag to move this block" title="Drag to move. Arrow keys move and resize a focused block." contenteditable="false">⠿</button>` +
    `<div class="pc-resize" data-pc-resize aria-hidden="true" contenteditable="false"></div>`;
}

/** Stock Bootstrap only: H2 keeps the site's section style; H3 and H4 use Bootstrap's smaller heading sizes so they read as sub-headings. */
const HEADING_CLASS: Record<number, string> = { 2: '', 3: ' class="h5 fw-bold"', 4: ' class="h6 fw-bold"' };

/**
 * Preview only: a heading or body field in a wrapper that holds its remove (⨉) button.
 * The wrapper is unstyled and adds no height; the button is absolutely positioned at the
 * field's top-right corner and only shows while the field is hovered or focused. The built
 * site has neither the wrapper nor the button.
 */
function fieldWrap(ctx: Ctx, fieldHtml: string, field: 'heading' | 'body', sectionIndex: number): string {
  if (!ctx.opts.editable) return fieldHtml;
  const label = field === 'heading' ? 'Remove heading' : 'Remove body text';
  return `<div class="pc-fieldwrap">${fieldHtml}<button type="button" class="pc-field-remove" data-pc-remove-field="${field}" data-pc-section="${sectionIndex}" aria-label="${label}" contenteditable="false">⨉</button></div>`;
}

/** True when this text block shows anything in the built site: a heading with words, or body text. */
function textVisible(s: Section): boolean {
  return (!!s.heading?.trim() && s.headingLevel !== 'none') || (!!s.body.trim() && s.bodyStyle !== 'none');
}

function blockHtml(ctx: Ctx, p: PortfolioPageV1, b: Block, prefix: string, levels: ReturnType<typeof headingLevels>): string {
  const cls = `${widthClass(b.width)} pc-block pc-w-${b.width}`;
  if (b.kind === 'text') {
    const s = p.sections[b.sectionIndex];
    const i = b.sectionIndex;
    const headingRemoved = s.headingLevel === 'none';
    const bodyRemoved = s.bodyStyle === 'none';
    const bodyCls = s.bodyStyle === 'lead' || s.bodyStyle === 'small' ? ` ${s.bodyStyle}` : '';
    // A heading that is not removed renders in the preview even when its words are
    // empty, so the person can type it after adding it back; the built site only
    // renders a heading with words (its level is null without them).
    const level = levels[i];
    const headingLevel: 2 | 3 | 4 = level ?? (s.headingLevel === 'none' ? 2 : (s.headingLevel ?? 2));
    const headingField = `<h${headingLevel}${HEADING_CLASS[headingLevel]}${ed(ctx, `data-pc-field="heading" data-pc-section="${i}" data-placeholder="Add a heading"`)}>${esc(s.heading ?? '')}</h${headingLevel}>`;
    const headingHtml = !headingRemoved && (ctx.opts.editable || level !== null) ? fieldWrap(ctx, headingField, 'heading', i) : '';
    const bodyField = `<div class="pc-body${bodyCls}"${ed(ctx, `data-pc-field="body" data-pc-section="${i}" data-placeholder="Write your text here"`)}>${markdownToHtml(s.body)}</div>`;
    const bodyHtml = !bodyRemoved && (ctx.opts.editable || s.body.trim()) ? fieldWrap(ctx, bodyField, 'body', i) : '';
    // Both elements removed: the block is empty. In the preview it still renders,
    // with a note, so the person can click it and add one back. The built site
    // never reaches this block (blocksHtml leaves it out).
    const emptyHtml = ctx.opts.editable && headingRemoved && bodyRemoved
      ? `<div class="pc-empty-block" contenteditable="false">Empty block. Open Options to add a heading or body text back.</div>`
      : '';
    return `      <div class="${cls}"${ed(ctx, `data-pc-block="text" data-pc-section="${i}" tabindex="0"`)}>${widthControls(ctx, b)}
        <div class="pc-text">
          ${headingHtml}
          ${bodyHtml}
          ${emptyHtml}
        </div>
      </div>`;
  }
  return `      <div class="${cls}"${ed(ctx, `data-pc-block="image" data-pc-image="${b.imageIndex}" tabindex="0"`)}>${widthControls(ctx, b)}${figure(ctx, p, b.imageIndex, prefix)}</div>`;
}

/** Preview only: a hover target between rows that adds a block here. Never exported.
    Absolutely positioned over the row gap, so it adds no height to the page. Keyboard
    focusable; the two buttons inside are real buttons. `atEnd` puts it over the gap
    below the last row instead of above its row. */
function insertZone(ctx: Ctx, k: number, atEnd = false, breakBlock?: Block): string {
  if (!ctx.opts.editable) return '';
  const at = breakBlock ? (breakBlock.kind === 'text' ? ` data-pc-break-section="${breakBlock.sectionIndex}"` : ` data-pc-break-image="${breakBlock.imageIndex}"`) : '';
  const toggle = breakBlock
    ? `<button type="button" role="menuitem" data-pc-break-toggle="${breakBlock.breakBefore ? 'remove' : 'add'}"${at}>${breakBlock.breakBefore ? 'Remove row break' : 'Add row break here'}</button>`
    : '';
  return `    <div class="pc-insert${atEnd ? ' pc-insert-end' : ''}" data-pc-insert="${k}" contenteditable="false" tabindex="0" role="group" aria-label="Add a block here">` +
    `<button type="button" class="pc-insert-btn" data-pc-insert-btn aria-label="Add a block" aria-haspopup="menu" aria-expanded="false">+</button>` +
    `<div class="pc-insert-menu" role="menu" aria-label="Add a block"><button type="button" role="menuitem" data-pc-add="text">Add text block</button><button type="button" role="menuitem" data-pc-add="image">Add image</button>${toggle}</div></div>`;
}

/**
 * Text and image blocks in order, packed into Bootstrap rows (12 columns). Full = col-lg-12,
 * half = col-lg-6, third = col-lg-4; every column is col-12 on phones.
 * In the editable preview, each row sits in a wrapper that carries the row's margin, and an
 * insert zone sits inside that wrapper over the gap above the row (the last wrapper also
 * holds the zone for after the last row), carrying the section index a new block would go
 * before. A page with no blocks gets one zone in an empty area. The zones are absolutely
 * positioned, so the preview rows sit exactly where the built site puts them.
 */
function blocksHtml(ctx: Ctx, p: PortfolioPageV1, prefix: string): string {
  const visible = (im: ImageSlot, j: number) => !im.optional || imgSrc(ctx, p.slug, im, prefix) !== null;
  const levels = headingLevels(p.sections);
  // In the built site, a text block with neither a heading nor a body to show renders
  // nothing, so it takes no column. In the preview it stays, empty, so the person can
  // click it and add an element back. Images attached to the section are separate blocks
  // and stay either way.
  const blocks = ctx.opts.editable ? pageBlocks(p, visible) : pageBlocks(p, visible).filter((b) => b.kind !== 'text' || textVisible(p.sections[b.sectionIndex]));
  const rows = packRows(blocks);
  const rowHtml = (row: Block[]) => {
    const inner = row.map((b) => blockHtml(ctx, p, b, prefix, levels)).join('\n');
    return `    <div class="row g-4 pc-row">\n${inner}\n    </div>`;
  };
  if (!ctx.opts.editable) return rows.map(rowHtml).join('\n');
  if (!rows.length) return `    <div class="pc-insert-empty">${insertZone(ctx, 0)}</div>`;
  const parts: string[] = [];
  rows.forEach((row, ri) => {
    const first = row[0];
    // A new block goes before the section this row starts with: the text
    // block's own index, or the section the first image sits on.
    const k = first.kind === 'text' ? first.sectionIndex : p.images[first.imageIndex].sectionIndex;
    const trailing = ri === rows.length - 1 ? `\n${insertZone(ctx, p.sections.length, true)}` : '';
    const marker = first.breakBefore ? `${breakMarker(ctx, p, first)}\n` : '';
    parts.push(`    <div class="pc-rowwrap">\n${insertZone(ctx, k, false, ri > 0 ? first : undefined)}\n${marker}${rowHtml(row)}${trailing}\n    </div>`);
  });
  return parts.join('\n');
}

/** Preview only: a hover-only dotted line in the row gap where a break was added, with an icon button to remove it. Absolute overlay, zero flow height. Never exported. */
function breakMarker(ctx: Ctx, p: PortfolioPageV1, b: Block): string {
  if (!ctx.opts.editable) return '';
  const name = b.kind === 'text' ? (p.sections[b.sectionIndex].heading ?? 'text block') : `image ${p.images[b.imageIndex].id}`;
  const at = b.kind === 'text' ? `data-pc-break-section="${b.sectionIndex}"` : `data-pc-break-image="${b.imageIndex}"`;
  return `    <div class="pc-break" role="group" aria-label="Row break before ${esc(name)}" contenteditable="false" ${at}>` +
    `<button type="button" data-pc-break-remove aria-label="Remove row break before ${esc(name)}" title="Remove row break">\u00d7</button></div>`;
}

function heroImages(ctx: Ctx, p: PortfolioPageV1, prefix: string): string {
  return p.images.flatMap((im, i) => im.purpose === 'hero' ? [figure(ctx, p, i, prefix, 'pc-hero-figure', true)] : []).join('');
}

/** Preview only: a small remove button on any fact, AI-written or hand-added.
 *  Absolute overlay in edit CSS, so hovering never shifts the layout. Never exported. */
function factRemove(ctx: Ctx, _f: Fact, i: number): string {
  if (!ctx.opts.editable) return '';
  return `<button type="button" class="pc-fact-remove" data-pc-fact-remove="${i}" aria-label="Remove this fact" contenteditable="false">×</button>`;
}

/**
 * Top of the page. Home gets the big dark band; every other page gets a plain heading area under
 * the navbar. Either way the h1 is the headline alone, with details in a smaller line below it.
 */
function pageHead(ctx: Ctx, p: PortfolioPageV1, prefix: string): string {
  const dark = p.pageType === 'home';
  const { headline, subtitle } = heading(ctx, p);
  const lede = hasLede(p) ? p.sections[0].body : null;
  const muted = dark ? 'text-white-50' : 'text-body-secondary';
  const badge = p.pageType === 'caseStudy' ? '<p class="pc-kicker mb-2">Case study</p>' : '';
  const subPlaceholder = {
    home: 'Add a sentence about the value you provide',
    caseStudy: 'Add a short line: client, project type, year',
    about: 'Add a short line about who you are and what you do',
    contact: 'Add a short line about how to reach you',
  }[p.pageType];
  const subField = subtitle || ctx.opts.editable
    ? `<p class="pc-subtitle ${muted} mb-3"${ed(ctx, `data-pc-field="subtitle" data-placeholder="${subPlaceholder}"`)}>${esc(subtitle)}</p>`
    : '';
  const sub = releaseWrap(ctx, subField, draftOf(ctx, p), 'subtitle', 'line under the headline');
  // In edit mode the "+" sits in the next grid space after the last fact, so a second,
  // third, or further fact can be added. Edit CSS keeps it hidden until the facts row
  // (or a fact-less header) is hovered or holds focus. The built site shows only facts.
  const addFactCell = ctx.opts.editable
    ? `<div class="col-6 col-md-3 pc-add-fact-cell"><button type="button" class="pc-add-fact" data-pc-add-fact title="Add Fact" aria-label="Add Fact" contenteditable="false">+</button></div>`
    : '';
  const facts = p.facts.length || ctx.opts.editable
    ? `<dl class="row g-3 mt-2 pc-facts">${p.facts.map((f, i) =>
        `<div class="col-6 col-md-3 pc-fact">${releaseWrap(ctx, `<dt class="${muted} small text-uppercase mb-1"${ed(ctx, `data-pc-field="fact-label" data-pc-fact="${i}" data-placeholder="Label"`)}>${esc(f.label)}</dt>`, draftOf(ctx, p), `facts.${i}.label`, `fact ${i + 1} label`)}${releaseWrap(ctx, `<dd class="fw-semibold mb-0"${ed(ctx, `data-pc-field="fact-value" data-pc-fact="${i}" data-placeholder="Value"`)}>${esc(f.value)}</dd>`, draftOf(ctx, p), `facts.${i}.value`, `fact ${i + 1} value`)}${factRemove(ctx, f, i)}</div>`).join('')}${addFactCell}</dl>`
    : '';
  // The studio or site name lives in the header brand beside the owner
  // name, never as an eyebrow line over the headline. When the headline
  // itself is the site name, the headline is that editable field; otherwise
  // the headline is the page title, as it has always been.
  const headlineIsSiteName = dark && headline.trim().toLowerCase() === ctx.siteName.trim().toLowerCase();
  const headlineField = `<h1 class="${dark ? 'display-5' : 'display-6'} fw-bold mb-2 pc-headline"${ed(ctx, `data-pc-field="${headlineIsSiteName ? 'site-name' : 'title'}"`)}>${esc(headline)}</h1>`;
  const headlineHtml = headlineIsSiteName
    ? siteReleaseWrap(ctx, headlineField, 'siteName', 'studio or site name')
    : releaseWrap(ctx, headlineField, draftOf(ctx, p), 'title', 'headline');
  const ledeHtml = lede ? releaseWrap(ctx, `<div class="fs-5 ${muted} mb-2 pc-lede"${ed(ctx, 'data-pc-field="body" data-pc-section="0"')}>${markdownToHtml(lede)}</div>`, draftOf(ctx, p), 'sections.0.body', 'intro text') : '';
  const inner = `${badge}
            ${headlineHtml}
            ${sub}
            ${ledeHtml}
            ${facts}`;
  const top = dark
    ? `    <div class="container-fluid bg-dark text-white py-5 pc-hero">
      <div class="container">
        <div class="row py-3">
          <div class="col-lg-9">
            ${inner}
          </div>
        </div>
      </div>
    </div>`
    : `    <div class="container pc-content pc-head">
            ${inner}
    </div>`;
  return `${top}
    <div class="container${dark ? '' : ' pc-content'}">${heroImages(ctx, p, prefix)}</div>`;
}

/** Which image a case study shows on its home-page card: its hero, else its first image (-1 when none). */
export function cardImageIndex(p: Pick<PortfolioPageV1, 'images'>): number {
  const hero = p.images.findIndex((im) => im.purpose === 'hero');
  return hero >= 0 ? hero : p.images.length ? 0 : -1;
}

/**
 * Which photo a case study's home-page card shows, and how it is cropped.
 * A photo stored under "slug/card" is a separate image made for the card and wins over the
 * hero image; the crop settings live on the page's draft (hand-set, never from the AI).
 */
function cardPhoto(ctx: Ctx, p: PortfolioPageV1, prefix: string): { src: string; alt: string; fit: string; position: string } | null {
  const draft = ctx.project.pages.find((d) => d.content === p);
  const card = draft?.card;
  const fit = card?.fit === 'contain' ? 'contain' : 'cover';
  const position = card?.position?.trim() || 'center';
  const hero = p.images[cardImageIndex(p)];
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
      ? `<img src="${esc(photo.src)}" class="card-img-top${line}" alt="${esc(photo.alt)}" loading="lazy" style="object-fit:${photo.fit};object-position:${esc(photo.position)}">`
      : `<div class="card-img-top pc-card-ph${line}" aria-hidden="true">${esc(p.navLabel)}</div>`;
    return `<div class="col-md-6 col-lg-4"><a class="card h-100 pc-card text-decoration-none" href="${prefix}${pageDir(p)}"${ed(ctx, `data-pc-card="${p.slug}"`)}>${media}
          <div class="card-body">${releaseWrap(ctx, `<h3 class="h5 card-title"${ed(ctx, 'data-pc-field="card-title"')}>${esc(heading(ctx, p).headline)}</h3>`, draftOf(ctx, p), 'title', 'card title')}${releaseWrap(ctx, `<p class="card-text"${ed(ctx, 'data-pc-field="card-text"')}>${esc(p.metaDescription)}</p>`, draftOf(ctx, p), 'metaDescription', 'card text')}</div></a></div>`;
  }).join('\n        ');
  return `    <section class="container pc-section" id="work">
      ${siteReleaseWrap(ctx, `<h2${ed(ctx, 'data-pc-field="work-heading" data-placeholder="Work"')}>${esc(ctx.workHeading)}</h2>`, 'workHeading', 'work heading')}
      <div class="row g-4">
        ${cards}
      </div>
    </section>`;
}

function contactDetails(draft: PageDraft | undefined): string {
  if (!draft) return '';
  const a = draft.answers;
  const rows: string[] = [];
  const email = a.email?.trim();
  if (email) rows.push(`<p><a class="btn btn-primary btn-lg" href="mailto:${esc(email)}">Email ${esc(email)}</a></p>`);
  if (a.location?.trim()) rows.push(`<p class="mb-1"><strong>Location:</strong> ${esc(a.location.trim())}</p>`);
  const urls = (a.links ?? '').split(/[\s,]+/).filter((u) => /^https?:\/\//i.test(u));
  if (urls.length) rows.push(`<ul class="list-unstyled">${urls.map((u) => `<li><a href="${esc(u)}" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a></li>`).join('')}</ul>`);
  const resume = a.resume?.trim();
  if (resume && /^https?:\/\//i.test(resume)) rows.push(`<p><a class="btn btn-outline-secondary" href="${esc(resume)}" rel="noopener">Download capability sheet</a></p>`);
  return rows.length ? `    <section class="pc-section pc-contact">${rows.join('\n')}</section>` : '';
}

export function renderPage(project: SiteProject, page: PortfolioPageV1, images: ImageStore = {}, opts: RenderOptions = {}): string {
  const ctx = ctxFor(project, images, opts);
  const prefix = opts.imageUrl ? '' : rootPrefix(pageDir(page));
  let main = pageHead(ctx, page, prefix) + `\n    <div class="container pc-content">\n${blocksHtml(ctx, page, prefix)}\n`;
  if (page.pageType === 'contact') main += contactDetails(project.pages.find((p) => p.pageType === 'contact')) + '\n';
  main += '    </div>\n';
  if (page.pageType === 'home') main += workCards(ctx, prefix) + '\n';
  if (page.pageType === 'caseStudy') main += caseStudyPager(ctx, page, prefix);
  return layout(ctx, page, pageTitle(ctx, page), page.metaDescription, main);
}

function caseStudyPager(ctx: Ctx, page: PortfolioPageV1, prefix: string): string {
  const work = ctx.pages.filter((p) => p.pageType === 'caseStudy');
  const i = work.findIndex((p) => p.slug === page.slug);
  if (i < 0 || work.length < 2) return '';
  const prev = work[(i - 1 + work.length) % work.length];
  const next = work[(i + 1) % work.length];
  return `    <nav class="container d-flex justify-content-between pc-pager" aria-label="More work">
      <a class="btn btn-outline-secondary" href="${prefix}${pageDir(prev)}">&larr; ${esc(prev.navLabel)}</a>
      <a class="btn btn-outline-secondary" href="${prefix}${pageDir(next)}">${esc(next.navLabel)} &rarr;</a>
    </nav>\n`;
}

/** Minimal home used only when the Home page has not been written yet. */
function fallbackHome(ctx: Ctx): string {
  const main = `    <div class="container-fluid bg-dark text-white py-5 pc-hero"><div class="container">${siteReleaseWrap(ctx, `<h1 class="display-5 fw-bold"${ed(ctx, 'data-pc-field="site-name" data-placeholder="Site name"')}>${esc(ctx.siteName)}</h1>`, 'siteName', 'studio or site name')}</div></div>\n${workCards(ctx, '')}\n`;
  return layout(ctx, null, ctx.siteName, ctx.siteName, main);
}

function notFound(ctx: Ctx): string {
  // GitHub Pages serves 404.html at any depth, so links must be absolute-from-root.
  // We cannot know the repo sub-path here, so link to the site URL when we have it.
  const home = ctx.project.settings.siteUrl ? ctx.project.settings.siteUrl.replace(/\/+$/, '') + '/' : '/';
  const main = `    <div class="container py-5 pc-content"><h1>Page not found</h1><p>That page does not exist. <a href="${esc(home)}">Go to the home page</a>.</p></div>\n`;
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
  }
  if (!project.settings.siteUrl) warnings.push('Set the site address (for example https://yourname.github.io) so the sitemap has full links.');
  files.push({ path: '404.html', content: notFound(ctx) });
  files.push({ path: 'assets/site.css', content: siteCss(project.style) });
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
    files: [...files.map((f) => f.path), MANIFEST_PATH].sort(),
    project,
  };
  files.push({ path: MANIFEST_PATH, content: JSON.stringify(manifest, null, 2) + '\n' });
  return { files, warnings };
}
