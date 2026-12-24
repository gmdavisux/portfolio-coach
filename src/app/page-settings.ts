// The drawer's "Page settings" view: only what clicking and hovering in Preview cannot
// reach. Headings edit on the page, so this only adds a heading to a block that has none.
// A case study's search text is its card text on the home page, so it is edited there.
// Photos visible in the preview are edited in the image panel; this keeps only their
// suggested shot and the add, replace, and remove-photo controls. What stays: menu and web
// address, search text (home, about and contact only), photos the preview hides,
// suggested shots, removing a photo but keeping its spot, and adding a heading.
// Pure HTML so it can be tested without a browser. main.ts wires the data attributes.
import { escapeHtml as esc } from '../core/markdown.ts';
import { isLedeSection } from '../core/edit.ts';
import { pagePath } from '../core/paths.ts';
import { cardImageIndex } from '../core/render.ts';
import type { PageDraft, PortfolioPageV1 } from '../core/types.ts';

/** The fold-out sections of Page settings, in order. Search and Headings are only shown
    when they have something to do (a non-case-study page, or a block without a heading). */
export const SETTINGS_SECTIONS = ['menu', 'search', 'photos', 'headings'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface SettingsContext {
  draft: PageDraft;
  page: PortfolioPageV1;
  /** Every draft in the site, for the home-page card photos. */
  drafts: PageDraft[];
  /** True when a photo is stored under "draftId/imageId". */
  hasFile(key: string): boolean;
  /** A displayable URL for a stored photo. */
  fileUrl(key: string): string;
  /** Sections the user has open. */
  open: ReadonlySet<SettingsSection>;
}

/** The tracked field path for a settings key such as "section:2:heading" or "image:1:alt". */
export function keyPath(c: PortfolioPageV1, key: string): string {
  const [kind, a, b] = key.split(':');
  if (kind === 'page') return a;
  if (kind === 'section') return `sections.${a}.${b}`;
  return `images.${c.images[Number(a)]?.id}.${b}`;
}

/** An optional image without a photo is left out of the preview, so it can only be reached here. */
export const hiddenInPreview = (c: PortfolioPageV1, i: number, hasFile: boolean): boolean => !!c.images[i]?.optional && !hasFile;

/** Text blocks that can gain a heading here: every block except the intro under the
    headline, that does not already have one. A headed block edits its heading on the page. */
export const headingBlocks = (c: PortfolioPageV1): number[] => c.sections.flatMap((s, i) => (isLedeSection(c, i) || s.heading ? [] : [i]));

const excerpt = (s: string, n = 70) => {
  const t = s.replace(/[*_`#>[\]()-]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function pageSettingsHtml(ctx: SettingsContext): string {
  const { draft: d, page: c } = ctx;
  const edited = new Set(d.editedFields ?? []);
  const tag = (key: string) => edited.has(keyPath(c, key))
    ? ` <span class="edited-tag" title="The AI will leave this alone when you revise">Edited by you</span> <button type="button" class="ghost small edited-release" data-release-path="${esc(keyPath(c, key))}" data-testid="release-${key.replaceAll(':', '-')}" title="Un-edit: let AI revise this again">Un-edit</button>` : '';
  const testId = (key: string) => `edit-${key.replaceAll(':', '-')}`;
  const field = (key: string, label: string, value: string, opts: { multiline?: boolean; rows?: number; help?: string; prefix?: string } = {}) => `
    <label class="q"><span class="qtext">${esc(label)}${tag(key)}</span>
      ${opts.prefix ? '<span class="affix">' : ''}${opts.prefix ? `<span class="affix-text" aria-hidden="true">${esc(opts.prefix)}</span>` : ''}${opts.multiline
        ? `<textarea data-edit="${key}" rows="${opts.rows ?? 3}" data-testid="${testId(key)}">${esc(value)}</textarea>`
        : `<input data-edit="${key}" value="${esc(value)}" data-testid="${testId(key)}">`}${opts.prefix ? '</span>' : ''}
      ${opts.help ? `<span class="qhelp">${esc(opts.help)}</span>` : ''}
      <small class="field-error" data-err-for="${key}" role="alert"></small></label>`;
  const section = (id: SettingsSection, title: string, body: string, meta = '', warn = false) => `
    <details class="acc" data-sec="${id}" data-testid="settings-${id}"${ctx.open.has(id) ? ' open' : ''}>
      <summary><span class="acc-title">${title}</span>${meta ? `<span class="acc-meta${warn ? ' warn' : ''}">${meta}</span>` : ''}<span class="chev" aria-hidden="true"></span></summary>
      <div class="acc-body">${body}</div>
    </details>`;

  const path = pagePath(c);
  const slugPrefix = c.pageType === 'caseStudy' ? '/work/' : '/';
  const menu = `
    ${field('page:navLabel', 'Menu label', c.navLabel, { help: 'The short name for this page in the site menu.' })}
    <label class="check"><input type="checkbox" data-edit="page:includeInNav" data-testid="edit-page-includeInNav"${c.includeInNav ? ' checked' : ''}> Show in the site menu${tag('page:includeInNav')}</label>
    ${c.pageType === 'home'
      ? '<p class="qhelp">The home page is the front page of the site (/). Its address cannot change, and the site name in the top bar already links to it.</p>'
      : field('page:slug', 'Web address name (slug)', c.slug, { prefix: slugPrefix, help: `Lowercase words joined by hyphens. This page lives at ${path ? `/${path}` : '/'}.` })}`;

  // A case study's search text is its card text on the home page, edited on the card
  // itself, so there is no Search section for case studies.
  const search = c.pageType === 'caseStudy' ? '' : field('page:metaDescription', 'Search and link-preview description', c.metaDescription, {
    multiline: true,
    rows: 3,
    help: 'Search engines show this, and so do link previews when someone shares the page.',
  });

  const cardIdx = c.pageType === 'caseStudy' ? cardImageIndex(c) : -1;
  let hidden = 0;
  const photos = c.images.length ? c.images.map((im, i) => {
    const key = `${d.id}/${im.id}`;
    const has = ctx.hasFile(key);
    const isHidden = hiddenInPreview(c, i, has);
    if (isHidden) hidden++;
    const notes = [im.purpose, im.optional ? 'optional' : '', isHidden ? '<strong class="warn-text">hidden in Preview until it has a photo</strong>' : '']
      .filter(Boolean).join(' · ');
    // A photo the preview shows is edited in the image panel (caption, alt, outline,
    // notes), so this keeps only what the panel has no field for. A hidden photo cannot
    // be reached in the preview, so it keeps the full set of fields here.
    const detailFields = isHidden
      ? `<details class="more"><summary><span>Caption, alt text, notes and outline</span><span class="chev" aria-hidden="true"></span></summary>
          ${field(`image:${i}:caption`, 'Caption (shown under the image; optional)', im.caption ?? '')}
          ${field(`image:${i}:alt`, 'Alt text', im.alt)}
          ${field(`image:${i}:description`, 'Notes (not shown on the page)', im.description ?? '', { multiline: true, rows: 2 })}
          <label class="check"><input type="checkbox" data-edit-outline="${i}" data-testid="outline-${im.id}"${im.outline === false ? '' : ' checked'}> Thin gray outline${tag(`image:${i}:outline`)}</label>
        </details>`
      : '<p class="qhelp">Caption, alt text, notes and outline are in the image panel. Click the image in the preview.</p>';
    return `<div class="slot" data-slot-card="${i}" data-testid="slot-${im.id}" tabindex="-1">
      <div class="thumb">${has ? `<img alt="" src="${esc(ctx.fileUrl(key))}">` : `<span>No photo${im.optional ? '<br>optional' : ''}</span>`}</div>
      <div class="slot-body">
        <h4>${esc(im.id)} <small>${notes}</small></h4>
        ${i === cardIdx ? (ctx.hasFile(`${d.id}/card`)
          ? '<p class="qhelp">The home-page card uses its own photo (click the card in the preview to change it).</p>'
          : '<p class="qhelp">Also the photo on this case study\'s card on the home page.</p>') : ''}
        <div class="row">
          <label class="file-btn"><input type="file" accept="image/*" data-img="${key}" data-testid="img-${im.id}" aria-label="${has ? 'Replace' : 'Add'} the photo for ${esc(im.id)}"><span aria-hidden="true">${has ? 'Replace photo' : 'Add a photo'}</span></label>
          ${has ? `<button type="button" class="ghost small" data-rmimg="${key}" data-testid="rmimg-${im.id}">Remove photo, keep the spot</button>` : ''}
        </div>
        ${field(`image:${i}:suggestedShot`, 'Suggested shot (shown on the placeholder)', im.suggestedShot)}
        ${detailFields}
      </div></div>`;
  }).join('') : '<p class="qhelp">This page has no image spots.</p>';

  // Only blocks without a heading are listed, each with a field to add one. Headed blocks
  // edit their heading on the page. When every block has a heading, there is no section.
  const blocks = headingBlocks(c);
  const headings = blocks.length ? `<p class="qhelp">A block with no heading gets one here. Change a heading on the page itself.</p>` + blocks.map((i) => {
    const s = c.sections[i];
    return `<div class="heading-row none" data-heading-card="${i}" tabindex="-1">
      ${field(`section:${i}:heading`, `Section ${i + 1}: no heading yet, type one to add it`, s.heading ?? '')}
      <p class="excerpt">“${esc(excerpt(s.body))}”</p></div>`;
  }).join('') : '';

  return [
    section('menu', 'Menu and web address', menu),
    ...(c.pageType === 'caseStudy' ? [] : [section('search', 'Search description', search)]),
    section('photos', 'Photos', photos, hidden ? `${hidden} hidden in Preview` : '', hidden > 0),
    ...(blocks.length ? [section('headings', 'Headings', headings, `${blocks.length} without a heading`)] : []),
  ].join('');
}
