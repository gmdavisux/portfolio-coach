// The drawer's "Page settings" view: everything about a page that clicking and hovering in Preview
// cannot reach (menu, web address, search text, photos the preview hides, home-page card photos,
// suggested shots, removing a photo but keeping its spot, and adding a heading to a block).
// Pure HTML so it can be tested without a browser. main.ts wires the data attributes.
import { escapeHtml as esc } from '../core/markdown.ts';
import { isLedeSection } from '../core/edit.ts';
import { pagePath } from '../core/paths.ts';
import { cardImageIndex } from '../core/render.ts';
import type { PageDraft, PortfolioPageV1 } from '../core/types.ts';

/** The fold-out sections of Page settings, in order. */
export const SETTINGS_SECTIONS = ['menu', 'search', 'photos', 'cards', 'headings'] as const;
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

/** Text blocks that can carry a heading: every block except the intro under the headline. */
export const headingBlocks = (c: PortfolioPageV1): number[] => c.sections.flatMap((_, i) => (isLedeSection(c, i) ? [] : [i]));

const excerpt = (s: string, n = 70) => {
  const t = s.replace(/[*_`#>[\]()-]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function pageSettingsHtml(ctx: SettingsContext): string {
  const { draft: d, page: c } = ctx;
  const edited = new Set(d.editedFields ?? []);
  const tag = (key: string) => edited.has(keyPath(c, key))
    ? ' <span class="edited-tag" title="The AI will leave this alone when you revise">Edited by you</span>' : '';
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
      <summary><span class="acc-title">${title}</span>${meta ? `<span class="acc-meta${warn ? ' warn' : ''}">${meta}</span>` : ''}</summary>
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

  const search = field('page:metaDescription', 'Search and link-preview description', c.metaDescription, {
    multiline: true,
    rows: 3,
    help: c.pageType === 'caseStudy'
      ? "Search engines and link previews show this. It is also the paragraph on this case study's card on the home page."
      : 'Search engines show this, and so do link previews when someone shares the page.',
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
    return `<div class="slot" data-slot-card="${i}" data-testid="slot-${im.id}" tabindex="-1">
      <div class="thumb">${has ? `<img alt="" src="${esc(ctx.fileUrl(key))}">` : `<span>No photo${im.optional ? '<br>optional' : ''}</span>`}</div>
      <div class="slot-body">
        <h4>${esc(im.id)} <small>${notes}</small></h4>
        ${i === cardIdx ? '<p class="qhelp">Also the photo on this case study\'s card on the home page.</p>' : ''}
        <div class="row">
          <label class="file-btn"><input type="file" accept="image/*" data-img="${key}" data-testid="img-${im.id}" aria-label="${has ? 'Replace' : 'Add'} the photo for ${esc(im.id)}"><span aria-hidden="true">${has ? 'Replace photo' : 'Add a photo'}</span></label>
          ${has ? `<button type="button" class="ghost small" data-rmimg="${key}" data-testid="rmimg-${im.id}">Remove photo, keep the spot</button>` : ''}
        </div>
        ${field(`image:${i}:suggestedShot`, 'Suggested shot (shown on the placeholder)', im.suggestedShot)}
        <details class="more"><summary>Caption, alt text, notes and outline</summary>
          ${field(`image:${i}:caption`, 'Caption (shown under the image; optional)', im.caption ?? '')}
          ${field(`image:${i}:alt`, 'Alt text', im.alt)}
          ${field(`image:${i}:description`, 'Notes (not shown on the page)', im.description ?? '', { multiline: true, rows: 2 })}
          <label class="check"><input type="checkbox" data-edit-outline="${i}" data-testid="outline-${im.id}"${im.outline === false ? '' : ' checked'}> Thin gray outline${tag(`image:${i}:outline`)}</label>
        </details>
      </div></div>`;
  }).join('') : '<p class="qhelp">This page has no image spots.</p>';

  const cases = ctx.drafts.filter((p) => p.pageType === 'caseStudy');
  const cards = cases.map((p) => {
    const name = esc(p.content?.navLabel || p.answers.projectName?.trim() || 'New case study');
    const pc = p.content;
    const idx = pc ? cardImageIndex(pc) : -1;
    if (!pc || idx < 0) {
      return `<div class="slot card-slot"><div class="thumb"><span>No photo</span></div><div class="slot-body"><h4>${name}</h4>
        <p class="qhelp">${pc ? 'This case study has no image spot for its card.' : 'Build this case study first; its card appears when it has copy.'}</p></div></div>`;
    }
    const im = pc.images[idx];
    const key = `${p.id}/${im.id}`;
    const has = ctx.hasFile(key);
    return `<div class="slot card-slot" data-testid="card-${esc(pc.slug)}">
      <div class="thumb">${has ? `<img alt="" src="${esc(ctx.fileUrl(key))}">` : '<span>No photo</span>'}</div>
      <div class="slot-body"><h4>${name} <small>card photo (its ${esc(im.id)} image)</small></h4>
        <div class="row">
          <label class="file-btn"><input type="file" accept="image/*" data-img="${key}" data-testid="card-img-${esc(pc.slug)}" aria-label="${has ? 'Replace' : 'Add'} the card photo for ${name}"><span aria-hidden="true">${has ? 'Replace card photo' : 'Add a card photo'}</span></label>
          ${has ? `<button type="button" class="ghost small" data-rmimg="${key}" data-testid="card-rmimg-${esc(pc.slug)}">Remove photo, keep the spot</button>` : ''}
        </div>
        <p class="qhelp"><strong>Card text:</strong> ${esc(pc.metaDescription)}</p>
        <button type="button" class="ghost small" data-go="${p.id}" data-go-mode="settings">Change it in ${name}'s Page settings</button>
      </div></div>`;
  }).join('') || '<p class="qhelp">No case studies yet. Add one with <em>+ Add a case study</em> above.</p>';

  const blocks = headingBlocks(c);
  const missing = blocks.filter((i) => !c.sections[i].heading).length;
  const headings = blocks.length ? `<p class="qhelp">Change a heading here or right on the page. A block with no heading can get one here.</p>` + blocks.map((i) => {
    const s = c.sections[i];
    return `<div class="heading-row${s.heading ? '' : ' none'}" data-heading-card="${i}" tabindex="-1">
      ${field(`section:${i}:heading`, `Section ${i + 1}${s.heading ? '' : ': no heading yet, type one to add it'}`, s.heading ?? '')}
      <p class="excerpt">“${esc(excerpt(s.body))}”</p></div>`;
  }).join('') : '<p class="qhelp">This page has only its intro, which never has a heading.</p>';

  return [
    section('menu', 'Menu and web address', menu),
    section('search', c.pageType === 'caseStudy' ? 'Search and home-card text' : 'Search description', search),
    section('photos', 'Photos', photos, hidden ? `${hidden} hidden in Preview` : '', hidden > 0),
    c.pageType === 'home' ? section('cards', 'Home-page cards (your case studies)', cards, cases.length ? `${cases.length}` : '') : '',
    section('headings', 'Headings', headings, missing ? `${missing} without a heading` : ''),
  ].join('');
}
