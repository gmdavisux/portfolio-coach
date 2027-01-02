// The site-wide draft mode: how the person plans to draft text.
// See DraftMode in types.ts. The choice lives in settings, so it is the
// same on every page and survives reload with the rest of the project.
import { DRAFT_MODES, type DraftMode, type SiteProject } from './types.ts';

export function isDraftMode(v: unknown): v is DraftMode {
  return typeof v === 'string' && (DRAFT_MODES as readonly string[]).includes(v);
}

/** The mode the person actually selected, if any. Absent means the method
 *  selection still has to be made; Robot is the offered default there. */
export function selectedDraftMode(project: SiteProject): DraftMode | undefined {
  return isDraftMode(project.settings.draftMode) ? project.settings.draftMode : undefined;
}

/**
 * The mode to offer/use as the current default. A saved choice wins. A
 * fresh site defaults to Robot, expanded for its API key but not selected
 * until connected. Migration gives older started projects Copypasta, so
 * this default never pulls work already under way behind a key prompt.
 */
export function draftModeOf(project: SiteProject): DraftMode {
  return selectedDraftMode(project) ?? 'api';
}

/** True when no page has answers, pasted writing, copy, or site words.
 *  Kept here (rather than importing sample-site) for migration decisions. */
export function projectNotStarted(project: SiteProject): boolean {
  const s = project.settings;
  if ([s.workType, s.ownerName, s.siteName, s.workHeading].some((v) => (v ?? '').trim())) return false;
  return project.pages.every((d) =>
    !d.content && !(d.sourceText ?? '').trim()
    && Object.values(d.answers ?? {}).every((v) => !(v ?? '').trim()));
}

/**
 * True when the app itself is served from this computer: a loopback host,
 * or opened as a local file. Only then can the browser reach a local
 * Ollama. On a hosted page, localhost would mean the visitor's machine
 * from the server's side of the glass, and browsers block the call
 * anyway, so Nerd mode is hidden rather than offered and failing.
 */
export function isServedLocally(protocol: string, hostname: string): boolean {
  if (protocol === 'file:') return true;
  const host = hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

/**
 * The mode actually in effect where the app is served. A saved Nerd
 * ('local') choice on a hosted page falls back to Copypasta for
 * drafting. The saved choice itself is left alone, so returning to a
 * locally served copy restores Nerd mode with its Ollama model intact.
 */
export function effectiveDraftMode(project: SiteProject, servedLocally: boolean): DraftMode {
  const chosen = draftModeOf(project);
  if (chosen === 'local' && !servedLocally) return 'paste';
  return chosen;
}

/** True when a saved Nerd choice is being held back by a hosted page. */
export function nerdUnavailable(project: SiteProject, servedLocally: boolean): boolean {
  return !servedLocally && selectedDraftMode(project) === 'local';
}

/** True when a page has neither copy nor any answer started, so the
 *  theme gallery can show. Blank or whitespace
 *  answers do not count as started. */
export function pageNotStarted(d: { content?: unknown; answers: Record<string, string> }): boolean {
  return !d.content && Object.values(d.answers).every((v) => (v ?? '').trim() === '');
}
