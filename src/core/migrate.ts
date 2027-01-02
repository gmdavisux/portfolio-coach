// Brings saved projects from older versions of the app up to date. Safe to run repeatedly.
import { validCrop } from './crop.ts';
import { factInsertAt, factSections, hasLede, headerItems, toCols } from './blocks.ts';
import { nextSectionId, syncTitleFollowers } from './edit.ts';
import { addEdited } from './merge.ts';
import { isDraftMode, projectNotStarted } from './draft-mode.ts';
import { presentAsOf } from './questions.ts';
import { LEGACY_DEFAULT_SITE_STYLE, resolveStyle } from './style.ts';
import { ensureDesignState } from './design.ts';
import { siteNameVariants } from './site-text.ts';
import { splitTitle } from './titles.ts';
import type { FileBlock, PageDraft, PortfolioPageV1, SiteProject, VideoBlock } from './types.ts';
import { extOf, validCoverIdentity, validStoredVideo } from './file-video.ts';
import { syncPageLayout } from './layout.ts';

const dropNewRow = (o: object) => { delete (o as { newRow?: unknown }).newRow; };
const isNewRowPath = (path: string) => path.endsWith('.newRow');

export function migratePage(c: PortfolioPageV1, siteNames: string[]): PortfolioPageV1 {
  const p = structuredClone(c);
  const seenIds = new Set<string>();
  for (const s of p.sections) {
    // Sections need a stable id so a hand-made order survives an AI revise.
    // Fill in a missing id, and replace a duplicated one.
    if (!s.id || typeof s.id !== 'string' || seenIds.has(s.id)) s.id = nextSectionId(p);
    seenIds.add(s.id);
    const w = toCols(s.width);
    if (w === undefined) delete s.width; else s.width = w;
    dropNewRow(s);
    if (s.breakBefore !== true) delete s.breakBefore;
  }
  if (hasLede(p)) delete p.sections[0].breakBefore;
  for (const s of p.sections) if ((s.headingLevel as number) === 6) s.headingLevel = 5;
  // Key facts become quarter-width text blocks after the intro, on case
  // studies only. Facts on other pages are dropped.
  if (p.pageType === 'caseStudy' && p.facts.length) {
    const insertAt = factInsertAt(p.sections);
    const blocks = factSections(p.facts, new Set(p.sections.map((x) => x.id).filter(Boolean) as string[]));
    p.sections.splice(insertAt, 0, ...blocks);
    for (const im of p.images) if (im.sectionIndex >= insertAt) im.sectionIndex += blocks.length;
    for (const b of [...(p.files ?? []), ...(p.videos ?? [])])
      if (b.sectionIndex >= insertAt) b.sectionIndex += blocks.length;
  }
  p.facts = [];
  for (const im of p.images) {
    const w = toCols(im.width);
    if (w === undefined) delete im.width; else im.width = w;
    if ((im.purpose as string) === 'hero') { im.purpose = 'inline'; im.width = 12; im.sectionIndex = 0; }
    if (im.outline !== false) delete im.outline;
    const crop = validCrop(im.crop);
    if (crop) im.crop = crop; else delete im.crop;
    dropNewRow(im);
    if (im.breakBefore !== true) delete im.breakBefore;
  }
  // File downloads and videos, added by hand. Keep only well-formed
  // blocks: a usable id that collides with nothing (ids key stored bytes),
  // a section that exists, a sane width. Anything else drops rather than
  // rendering a guess. Absent lists stay absent, so older saves and
  // projects without them are unchanged.
  const mediaIds = new Set<string>();
  for (const im of p.images) { mediaIds.add(im.id); mediaIds.add(`${im.id}-cover`); }
  const cleanMedia = <T extends FileBlock | VideoBlock>(list: T[] | undefined, ok: (b: T) => boolean): T[] | undefined => {
    if (!Array.isArray(list)) return undefined;
    const out: T[] = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const b = raw as T;
      if (typeof b.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.id)) continue;
      if (mediaIds.has(b.id) || mediaIds.has(`${b.id}-cover`)) continue;
      if (!ok(b)) continue;
      mediaIds.add(b.id); mediaIds.add(`${b.id}-cover`);
      b.sectionIndex = Math.max(0, Math.min(
        Number.isInteger(b.sectionIndex) ? b.sectionIndex : 0, Math.max(0, p.sections.length - 1)));
      const w = toCols(b.width);
      if (w === undefined) delete b.width; else b.width = w;
      if (b.breakBefore !== true) delete b.breakBefore;
      if (b.beforeSection !== true) delete b.beforeSection;
      if (typeof b.seq !== 'number' || !Number.isFinite(b.seq)) delete b.seq;
      if (typeof b.caption !== 'string' || !b.caption.trim()) delete b.caption;
      else b.caption = b.caption.trim();
      b.handAdded = true; // hand-only blocks; a revise must put them back
      out.push(b);
    }
    return out.length ? out : undefined;
  };
  p.files = cleanMedia(p.files, (b) => {
    if (typeof b.name !== 'string') return false;
    b.name = b.name.replace(/\s+/g, ' ').trim();
    b.ext = typeof b.ext === 'string' && b.ext ? b.ext.toLowerCase().replace(/^\./, '') : extOf(b.name);
    b.size = typeof b.size === 'number' && Number.isFinite(b.size) && b.size >= 0 ? Math.round(b.size) : 0;
    return true;
  });
  if (!p.files) delete p.files;
  p.videos = cleanMedia(p.videos, (b) => {
    if (typeof b.url !== 'string') b.url = '';
    // Cover origin: keep only a known source, with the video it belongs
    // to where the refetch rules need it. Anything else drops back to
    // absent, which reads as the person's own cover when bytes exist.
    if (b.coverSource === 'custom') delete b.coverFor;
    else if (b.coverSource === 'provider' || b.coverSource === 'none') {
      if (!validCoverIdentity(b.coverFor)) { delete b.coverSource; delete b.coverFor; }
    } else { delete b.coverSource; delete b.coverFor; }
    if (!b.videoId && !b.url) return true; // an empty frame waiting for an address
    return validStoredVideo(b);
  });
  if (!p.videos) delete p.videos;
  for (const im of p.images) if (typeof im.seq !== 'number' || !Number.isFinite(im.seq)) delete im.seq;
  // Header layout: keep only items that point at real blocks, sane field
  // widths. A layout that is just the designed order with no widths is
  // dropped back to absent, so untouched pages stay untouched.
  if (p.header) {
    const items = headerItems(p);
    const widths: NonNullable<PortfolioPageV1['header']>['widths'] = {};
    for (const field of ['headline', 'subtitle', 'lede'] as const) {
      const w = toCols(p.header.widths?.[field]);
      if (w !== undefined) widths[field] = w;
    }
    const designed = items.every((item, i) => item.kind === 'field'
      && item.field === (['headline', 'subtitle', 'lede'] as const)[i]);
    if (designed && !Object.keys(widths).length) delete p.header;
    else p.header = { items, ...(Object.keys(widths).length ? { widths } : {}) };
  }
  if (!p.subtitle) {
    const split = splitTitle(p.title, siteNames);
    if (split.headline !== p.title) {
      p.title = split.headline;
      if (split.extra.length) p.subtitle = split.extra.join(' · ');
    }
  }
  // Body layout: derive rows/columns from legacy packing when absent,
  // reconcile a stored layout with the flat data when present. Runs
  // last, after ids, widths, facts, and header cleanup, and is
  // idempotent: migrating a migrated page changes nothing.
  syncPageLayout(p);
  return p;
}

function migrateDraft(d: PageDraft): void {
  if (d.editedFields) d.editedFields = d.editedFields.filter((path) => !isNewRowPath(path));
  if (d.conflicts) d.conflicts = d.conflicts.filter((c) => !isNewRowPath(c.path));
}

/**
 * The steering note used to live in the Revise step as reviseNotes. It is now
 * the last question in the answers. Move any saved note there so it guides the
 * next build or revise, and record it as accepted too: it was pending guidance,
 * not a changed answer, so it should not raise the out-of-date notice on load.
 */
function migrateSteering(d: PageDraft): void {
  const note = (d.reviseNotes ?? '').trim();
  delete d.reviseNotes;
  if (!note) return;
  const current = (d.answers.steering ?? '').trim();
  const merged = !current ? note : current.includes(note) ? current : `${current}\n${note}`;
  d.answers.steering = merged;
  if (d.acceptedAnswers) d.acceptedAnswers.steering = merged;
}

/**
 * A case study's title is its project name. Older AI replies wrote a
 * verbose headline ("Pocket Loop: a retractable test-lead organizer",
 * "Turning Cloud Monitoring Into Flexible Billing"), which showed up
 * verbatim in the menu, the cards, the page title and the browser tab.
 * Any title the AI wrote becomes the project name from the answers,
 * whether or not it starts with that name; the descriptive part already
 * lives in the body and search description. Recorded as a hand edit so
 * a later AI revise keeps the short title. A title the person edited by
 * hand stays as they left it.
 */
function syncCaseStudyTitle(d: PageDraft, takenSlugs: string[]): void {
  if (d.pageType !== 'caseStudy' || !d.content) return;
  // A title the person edited by hand stays as they left it, even when
  // it differs from the project name ("Pocket Loop: edited in place" is
  // their wording, not a verbose AI headline).
  if ((d.editedFields ?? []).includes('title')) return;
  const name = (d.answers.projectName ?? '').trim();
  if (!name) return;
  const title = d.content.title.trim();
  if (title === name) return;
  const oldTitle = d.content.title;
  d.content.title = name;
  // The menu label and the web address follow the new title the same way
  // they do when the person types a title (see syncTitleFollowers).
  d.content = syncTitleFollowers(d.content, oldTitle, { takenSlugs });
  d.editedFields = addEdited(d.editedFields, ['title']);
}

export function migrateProject(project: SiteProject): SiteProject {
  const p = structuredClone(project);
  // Kind of work: never prefill. Blank or missing stays blank, and the
  // prompt flow asks for it as a required question.
  // Present as: keep a real value, drop anything else. Absent stays absent
  // on older saves; presentAsOf reads it as consultant, the old assumption.
  if (p.settings.presentAs !== 'employee' && p.settings.presentAs !== 'consultant' && p.settings.presentAs !== 'either')
    delete p.settings.presentAs;
  // Draft mode: keep a mode this build knows. Absent/unknown on a site
  // with work under way becomes Copypasta, the behavior those projects
  // already had. A wholly unstarted site stays unselected, so first run
  // can offer Robot expanded without pretending it is connected.
  if (!isDraftMode(p.settings.draftMode)) {
    if (projectNotStarted(p)) delete p.settings.draftMode;
    else p.settings.draftMode = 'paste';
  }
  // Footer credit: keep a real boolean. Absent or anything else
  // defaults to true, so older saves keep the credit they had.
  if (typeof p.settings.showCredit !== 'boolean') p.settings.showCredit = true;
  // Site-word overrides: keep a trimmed non-empty string, drop anything else
  // so the derived word shows. Absent stays absent on older saves.
  for (const key of ['ownerName', 'siteName', 'workHeading'] as const) {
    const v = p.settings[key];
    if (typeof v === 'string' && v.trim()) p.settings[key] = v.replace(/\s+/g, ' ').trim();
    else delete p.settings[key];
  }
  // No stored style meant the old orange default when the project was saved.
  // Pin that look explicitly so the new blue default only reaches new
  // projects; a stored style is resolved and kept as it was.
  p.style = p.style ? resolveStyle(p.style) : { ...LEGACY_DEFAULT_SITE_STYLE };
  // Design state: older saves become Classic with the site style above
  // folded into its stash, so the upgrade changes nothing visually.
  ensureDesignState(p);
  const siteNames = siteNameVariants(p);
  for (const d of p.pages) {
    migrateSteering(d);
    if (!d.content) continue;
    // Hand-edit paths for facts move to the text blocks they become.
    if (d.content.pageType === 'caseStudy' && d.content.facts.length) {
      const insertAt = factInsertAt(d.content.sections);
      const count = d.content.facts.length;
      const remap = (path: string): string => {
        const fact = /^facts\.(\d+)\.(label|value)$/.exec(path);
        if (fact) return `sections.${insertAt + Number(fact[1])}.${fact[2] === 'label' ? 'heading' : 'body'}`;
        const sec = /^sections\.(\d+)\.(.+)$/.exec(path);
        if (sec && Number(sec[1]) >= insertAt) return `sections.${Number(sec[1]) + count}.${sec[2]}`;
        return path;
      };
      if (d.editedFields) d.editedFields = d.editedFields.map(remap);
      if (d.conflicts) d.conflicts = d.conflicts.map((c) => ({ ...c, path: remap(c.path) }));
    } else if (d.editedFields) {
      d.editedFields = d.editedFields.filter((path) => !path.startsWith('facts.'));
    }
    d.content = migratePage(d.content, siteNames);
    const taken = p.pages.filter((x) => x.id !== d.id && x.content).map((x) => x.content!.slug);
    syncCaseStudyTitle(d, taken);
    migrateDraft(d);
    if (!d.acceptedAnswers) d.acceptedAnswers = { ...d.answers };
    // Copy accepted before Present as existed was written for prospective
    // clients, so record that audience instead of flagging a change on load.
    if (!d.acceptedPresentAs) d.acceptedPresentAs = presentAsOf(p);
  }
  return p;
}
