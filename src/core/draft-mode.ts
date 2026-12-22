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
export function effectiveDraftMode(project: SiteProject, servedLocally: boolean): DraftMode | undefined {
  const chosen = draftModeOf(project);
  if (chosen === 'local' && !servedLocally) return 'paste';
  return chosen;
}

/** True when a saved Nerd choice is being held back by a hosted page. */
export function nerdUnavailable(project: SiteProject, servedLocally: boolean): boolean {
  return !servedLocally && draftModeOf(project) === 'local';
}
