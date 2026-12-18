// Site-wide words shown in the header, hero, footer, and work section.
// A settings override wins; empty or absent means derive from the Home
// answers (or the built-in word), so older saves render as they always did.
import type { SiteProject } from './types.ts';

export interface SiteText {
  ownerName: string;
  siteName: string;
  workHeading: string;
}

const clean = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** The words as derived, ignoring overrides. Owner falls back to "Portfolio". */
export function derivedSiteText(project: SiteProject): SiteText {
  const home = project.pages.find((p) => p.pageType === 'home');
  const ownerName = clean(home?.answers.name) || 'Portfolio';
  const siteName = clean(home?.answers.siteName) || ownerName;
  return { ownerName, siteName, workHeading: 'Work' };
}

/** The words the site actually shows: a non-empty override replaces the derived word. */
export function resolveSiteText(project: SiteProject): SiteText {
  const derived = derivedSiteText(project);
  const s = project.settings;
  const ownerName = clean(s.ownerName) || derived.ownerName;
  // With no site-name answer and no override, the site name follows the owner,
  // including an owner override, as it did before overrides existed.
  const home = project.pages.find((p) => p.pageType === 'home');
  const siteName = clean(s.siteName) || clean(home?.answers.siteName) || ownerName;
  const workHeading = clean(s.workHeading) || derived.workHeading;
  return { ownerName, siteName, workHeading };
}

/** Every name a page title might carry, for splitting "Headline | Site name". */
export function siteNameVariants(project: SiteProject): string[] {
  const resolved = resolveSiteText(project);
  const derived = derivedSiteText(project);
  return [...new Set([resolved.siteName, resolved.ownerName, derived.siteName, derived.ownerName])].filter((s) => s.trim());
}
