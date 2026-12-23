// The site-wide draft mode: how the person plans to draft text.
// See DraftMode in types.ts. The choice lives in settings, so it is the
// same on every page and survives reload with the rest of the project.
import { DRAFT_MODES, type DraftMode, type SiteProject } from './types.ts';

export function isDraftMode(v: unknown): v is DraftMode {
  return typeof v === 'string' && (DRAFT_MODES as readonly string[]).includes(v);
}

/**
 * The mode in effect. A saved choice wins. Anything else (a fresh site, a
 * save from before modes existed, an unknown value) defaults to Copypasta,
 * so the mode card starts closed with that selection and the empty-state
 * message can name it right away. Change opens the card to pick another.
 */
export function draftModeOf(project: SiteProject): DraftMode {
  return isDraftMode(project.settings.draftMode) ? project.settings.draftMode : 'paste';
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
  return !servedLocally && draftModeOf(project) === 'local';
}

/** True when a page has neither copy nor any answer started, so the
 *  empty-state message can point at the panel. Blank or whitespace
 *  answers do not count as started. */
export function pageNotStarted(d: { content?: unknown; answers: Record<string, string> }): boolean {
  return !d.content && Object.values(d.answers).every((v) => (v ?? '').trim() === '');
}

/** Empty-state message wording: a lead naming the current mode, plus
 *  the other ways to start. It names the mode, which is what lets the
 *  mode card stay collapsed in the sidebar. Animal mode makes no AI
 *  promise. */
export function emptyStateText(mode: DraftMode): { lead: string[]; also: string[] } {
  switch (mode) {
    case 'paste':
      return {
        lead: [
          'You are in Copypasta mode. Answer the questions in the panel on the left and use AI to write a draft of this page.',
          'Or you can also:',
        ],
        also: [
          'Choose Got it below, then write it myself in this preview pane',
          'Choose Change in the panel on the left to connect to Gemini with an API key, or to switch to Animal mode and write every page myself',
        ],
      };
    case 'api':
      return {
        lead: [
          'You are in Robot mode. Answer the questions in the panel on the left and Gemini will write a draft of this page here.',
          'Or you can also:',
        ],
        also: [
          'Choose Got it below, then write it myself in this preview pane',
          'Choose Change in the panel on the left to switch how you draft text',
        ],
      };
    case 'local':
      return {
        lead: [
          'You are in Nerd mode. Answer the questions in the panel on the left and a local model in Ollama will write a draft of this page here. Your answers stay on this computer.',
          'Or you can also:',
        ],
        also: [
          'Choose Got it below, then write it myself in this preview pane',
          'Choose Change in the panel on the left to switch how you draft text',
        ],
      };
    case 'manual':
      return {
        lead: [
          'You are in Animal mode. Choose Got it below, then write this page yourself in this preview pane.',
          'To use AI instead, choose Change in the panel on the left, then:',
        ],
        also: [
          'Answer the questions and use AI by copy and paste (Copypasta mode)',
          'Connect to Gemini with an API key (Robot mode)',
        ],
      };
  }
}
