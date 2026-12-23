// Brings saved projects from older versions of the app up to date. Safe to run repeatedly.
import { hasLede, toCols } from './blocks.ts';
import { nextSectionId, syncTitleFollowers } from './edit.ts';
import { addEdited } from './merge.ts';
import { isDraftMode } from './draft-mode.ts';
import { presentAsOf } from './questions.ts';
import { LEGACY_DEFAULT_SITE_STYLE, resolveStyle } from './style.ts';
import { siteNameVariants } from './site-text.ts';
import { splitTitle } from './titles.ts';
import type { PageDraft, PortfolioPageV1, SiteProject } from './types.ts';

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
  for (const im of p.images) {
    const w = toCols(im.width);
    if (w === undefined) delete im.width; else im.width = w;
    if (im.purpose === 'hero') { im.width = 12; }
    if (im.outline !== false) delete im.outline;
    dropNewRow(im);
    if (im.breakBefore !== true || im.purpose === 'hero') delete im.breakBefore;
  }
  if (!p.subtitle) {
    const split = splitTitle(p.title, siteNames);
    if (split.headline !== p.title) {
      p.title = split.headline;
      if (split.extra.length) p.subtitle = split.extra.join(' · ');
    }
  }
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
  // Draft mode: keep a mode this build knows. Absent or unknown defaults
  // to Copypasta, the selection the closed mode card starts with.
  if (!isDraftMode(p.settings.draftMode)) p.settings.draftMode = 'paste';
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
  const siteNames = siteNameVariants(p);
  for (const d of p.pages) {
    migrateSteering(d);
    if (!d.content) continue;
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
