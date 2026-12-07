// Brings saved projects from older versions of the app up to date. Safe to run repeatedly.
import { hasLede, toCols } from './blocks.ts';
import { DEFAULT_WORK_TYPE } from './questions.ts';
import { isDefaultStyle, resolveStyle } from './style.ts';
import { splitTitle } from './titles.ts';
import type { PageDraft, PortfolioPageV1, SiteProject } from './types.ts';

const dropNewRow = (o: object) => { delete (o as { newRow?: unknown }).newRow; };
const isNewRowPath = (path: string) => path.endsWith('.newRow');

export function migratePage(c: PortfolioPageV1, siteNames: string[]): PortfolioPageV1 {
  const p = structuredClone(c);
  for (const s of p.sections) {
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

export function migrateProject(project: SiteProject): SiteProject {
  const p = structuredClone(project);
  if (!(p.settings.workType ?? '').trim()) p.settings.workType = DEFAULT_WORK_TYPE;
  if (p.style) {
    const resolved = resolveStyle(p.style);
    if (isDefaultStyle(resolved)) delete p.style;
    else p.style = resolved;
  }
  const home = p.pages.find((d) => d.pageType === 'home');
  const siteNames = [home?.answers.siteName ?? '', home?.answers.name ?? ''].filter((s) => s.trim());
  for (const d of p.pages) {
    if (!d.content) continue;
    d.content = migratePage(d.content, siteNames);
    migrateDraft(d);
    if (!d.acceptedAnswers) d.acceptedAnswers = { ...d.answers };
  }
  return p;
}
