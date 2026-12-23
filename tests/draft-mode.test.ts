import { describe, expect, it } from 'vitest';
import { draftModeOf, effectiveDraftMode, emptyStateText, isDraftMode, isServedLocally, nerdUnavailable, pageNotStarted } from '../src/core/draft-mode.ts';
import { migrateProject } from '../src/core/migrate.ts';
import type { SiteProject } from '../src/core/types.ts';

const project = (over: Partial<SiteProject> = {}): SiteProject => ({
  version: 1,
  settings: { siteUrl: '' },
  pages: [{ id: 'home-1', pageType: 'home', answers: {} }],
  ...over,
});

describe('draftModeOf', () => {
  it('defaults a fresh site to Copypasta, so the card starts closed', () => {
    expect(draftModeOf(project())).toBe('paste');
  });

  it('defaults blank answers to Copypasta too', () => {
    const p = project();
    p.pages[0].answers = { name: '  ', steering: '' };
    expect(draftModeOf(p)).toBe('paste');
  });

  it('defaults an existing site with answers to paste', () => {
    const p = project();
    p.pages[0].answers = { name: 'Dana Reyes' };
    expect(draftModeOf(p)).toBe('paste');
  });

  it('defaults an existing site with page copy to paste', () => {
    const p = project();
    p.pages[0].content = {
      schemaVersion: 1, pageType: 'home', slug: 'index', title: 'Hi',
      metaDescription: '', navLabel: 'Home', includeInNav: true,
      sections: [], images: [], openQuestions: [], assumptions: [], facts: [],
    };
    expect(draftModeOf(p)).toBe('paste');
  });

  it('keeps a saved choice even with no work yet', () => {
    const p = project();
    p.settings.draftMode = 'manual';
    expect(draftModeOf(p)).toBe('manual');
  });

  it('keeps a saved choice over the existing-work default', () => {
    const p = project();
    p.settings.draftMode = 'manual';
    p.pages[0].answers = { name: 'Dana Reyes' };
    expect(draftModeOf(p)).toBe('manual');
  });
});

describe('draft mode migration', () => {
  it('keeps a known mode and defaults an unknown one to Copypasta', () => {
    const known = project();
    known.settings.draftMode = 'manual';
    expect(migrateProject(known).settings.draftMode).toBe('manual');

    const unknown = project();
    (unknown.settings as { draftMode?: string }).draftMode = 'smart';
    expect(migrateProject(unknown).settings.draftMode).toBe('paste');
  });

  it('defaults an absent mode to Copypasta', () => {
    expect(migrateProject(project()).settings.draftMode).toBe('paste');
  });

  it('isDraftMode knows the four modes that work today', () => {
    expect(isDraftMode('paste')).toBe(true);
    expect(isDraftMode('api')).toBe(true);
    expect(isDraftMode('local')).toBe(true);
    expect(isDraftMode('manual')).toBe(true);
    expect(isDraftMode('smart')).toBe(false);
    expect(isDraftMode(undefined)).toBe(false);
  });

  it('keeps saved api and local choices through migration', () => {
    for (const mode of ['api', 'local'] as const) {
      const p = project();
      p.settings.draftMode = mode;
      expect(migrateProject(p).settings.draftMode).toBe(mode);
      expect(draftModeOf(p)).toBe(mode);
    }
  });
});


describe('isServedLocally', () => {
  it('counts loopback hosts and local files as local', () => {
    expect(isServedLocally('http:', 'localhost')).toBe(true);
    expect(isServedLocally('http:', 'LOCALHOST')).toBe(true);
    expect(isServedLocally('http:', '127.0.0.1')).toBe(true);
    expect(isServedLocally('http:', '[::1]')).toBe(true);
    expect(isServedLocally('http:', '::1')).toBe(true);
    expect(isServedLocally('file:', '')).toBe(true);
  });

  it('counts hosted pages and LAN addresses as remote', () => {
    expect(isServedLocally('https:', 'gmdavisux.github.io')).toBe(false);
    expect(isServedLocally('https:', 'example.com')).toBe(false);
    expect(isServedLocally('http:', '192.168.1.20')).toBe(false);
    expect(isServedLocally('http:', 'my-mac.local')).toBe(false);
    expect(isServedLocally('https:', '')).toBe(false);
  });
});

describe('effectiveDraftMode', () => {
  it('falls back to Copypasta when a saved Nerd choice meets a hosted page', () => {
    const p = project();
    p.settings.draftMode = 'local';
    expect(effectiveDraftMode(p, false)).toBe('paste');
    expect(nerdUnavailable(p, false)).toBe(true);
    // The saved choice is untouched, so a local copy restores it.
    expect(p.settings.draftMode).toBe('local');
    expect(effectiveDraftMode(p, true)).toBe('local');
    expect(nerdUnavailable(p, true)).toBe(false);
  });

  it('leaves every other mode alone, local or hosted', () => {
    for (const mode of ['paste', 'api', 'manual'] as const) {
      const p = project();
      p.settings.draftMode = mode;
      expect(effectiveDraftMode(p, false)).toBe(mode);
      expect(effectiveDraftMode(p, true)).toBe(mode);
      expect(nerdUnavailable(p, false)).toBe(false);
    }
    expect(effectiveDraftMode(project(), false)).toBe('paste');
  });
});

describe('empty state', () => {
  it('counts a page as not started only with no copy and no answers', () => {
    expect(pageNotStarted({ answers: {} })).toBe(true);
    expect(pageNotStarted({ answers: { name: '  ' } })).toBe(true);
    expect(pageNotStarted({ answers: { name: 'Dana' } })).toBe(false);
    expect(pageNotStarted({ content: {}, answers: {} })).toBe(false);
  });

  it('names the current mode and the other ways to start', () => {
    expect(emptyStateText('paste').lead).toEqual([
      'You are in Copypasta mode. Answer the questions in the panel on the left and use AI to write a draft of this page.',
      'Or you can also:',
    ]);
    expect(emptyStateText('paste').also).toEqual([
      'Choose Got it below, then write it myself in this preview pane',
      'Choose Change in the panel on the left to connect to Gemini with an API key, or to switch to Animal mode and write every page myself',
    ]);
    expect(emptyStateText('api').lead.join(' ')).toContain('Robot mode');
    expect(emptyStateText('api').lead.join(' ')).toContain('panel on the left');
    expect(emptyStateText('api').lead.join(' ')).toContain('Gemini will write a draft');
    expect(emptyStateText('api').also).toContain('Choose Change in the panel on the left to switch how you draft text');
    expect(emptyStateText('local').lead.join(' ')).toContain('Nerd mode');
    expect(emptyStateText('local').lead.join(' ')).toContain('panel on the left');
    expect(emptyStateText('local').lead.join(' ')).toContain('answers stay on this computer');
    expect(emptyStateText('local').also).toContain('Choose Change in the panel on the left to switch how you draft text');
    expect(emptyStateText('manual').lead.join(' ')).toContain('Animal mode');
    expect(emptyStateText('manual').lead.join(' ')).toContain('choose Change in the panel on the left');
    expect(emptyStateText('manual').also).toEqual([
      'Answer the questions and use AI by copy and paste (Copypasta mode)',
      'Connect to Gemini with an API key (Robot mode)',
    ]);
    for (const mode of ['paste', 'api', 'local', 'manual'] as const) {
      expect(emptyStateText(mode).also.length).toBeGreaterThan(0);
    }
  });
});
