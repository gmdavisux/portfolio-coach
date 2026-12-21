// The site-wide draft mode: how the person plans to draft text.
// See DraftMode in types.ts. The choice lives in settings, so it is the
// same on every page and survives reload with the rest of the project.
import { DRAFT_MODES, type DraftMode, type SiteProject } from './types.ts';

export function isDraftMode(v: unknown): v is DraftMode {
  return typeof v === 'string' && (DRAFT_MODES as readonly string[]).includes(v);
}

/** True once the site holds work: any answer typed, or any page copy. */
export function hasSiteWork(project: SiteProject): boolean {
  return project.pages.some(
    (d) => !!d.content || Object.values(d.answers).some((v) => (v ?? '').trim() !== ''),
  );
}

/**
 * The mode in effect, or undefined when the first-run choice is still owed.
 * A saved choice wins. A site saved before modes existed, with answers or
 * copy already in it, was plainly using copy and paste, so it resolves to
 * 'paste' and skips the gate. A fresh site with nothing in it owes the
 * choice, so the panel shows the gate and nothing below it.
 */
export function draftModeOf(project: SiteProject): DraftMode | undefined {
  if (isDraftMode(project.settings.draftMode)) return project.settings.draftMode;
  return hasSiteWork(project) ? 'paste' : undefined;
}
