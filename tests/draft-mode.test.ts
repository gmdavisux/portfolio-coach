import { describe, expect, it } from 'vitest';
import { draftModeOf, effectiveDraftMode, isDraftMode, isServedLocally, nerdUnavailable, pageNotStarted, selectedDraftMode } from '../src/core/draft-mode.ts';
import { migrateProject } from '../src/core/migrate.ts';
import type { SiteProject } from '../src/core/types.ts';

const project = (over: Partial<SiteProject> = {}): SiteProject => ({
  version: 1,
  settings: { siteUrl: '' },
  pages: [{ id: 'home-1', pageType: 'home', answers: {} }],
  ...over,
});

describe('draftModeOf', () => {
  it('offers Robot first on a fresh site, without selecting it', () => {
    expect(selectedDraftMode(project())).toBeUndefined();
    expect(draftModeOf(project())).toBe('api');
  });

  it('offers Robot first with blank answers too', () => {
    const p = project();
    p.pages[0].answers = { name: '  ', steering: '' };
    expect(selectedDraftMode(p)).toBeUndefined();
    expect(draftModeOf(p)).toBe('api');
  });

  it('migration gives an existing site with answers Copypasta', () => {
    const p = project();
    p.pages[0].answers = { name: 'Dana Reyes' };
    expect(migrateProject(p).settings.draftMode).toBe('paste');
  });

  it('migration gives an existing site with page copy Copypasta', () => {
    const p = project();
    p.pages[0].content = {
      schemaVersion: 1, pageType: 'home', slug: 'index', title: 'Hi',
      metaDescription: '', navLabel: 'Home', includeInNav: true,
      sections: [], images: [], openQuestions: [], assumptions: [], facts: [],
    };
    expect(migrateProject(p).settings.draftMode).toBe('paste');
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
  it('keeps a known mode; unknown stays unselected when unstarted', () => {
    const known = project();
    known.settings.draftMode = 'manual';
    expect(migrateProject(known).settings.draftMode).toBe('manual');

    const unknown = project();
    (unknown.settings as { draftMode?: string }).draftMode = 'smart';
    expect(migrateProject(unknown).settings.draftMode).toBeUndefined();
  });

  it('leaves an absent mode unselected on an unstarted site', () => {
    expect(migrateProject(project()).settings.draftMode).toBeUndefined();
  });

  it('defaults unknown or absent mode to Copypasta once work exists', () => {
    const p = project();
    p.settings.workType = 'UX design';
    expect(migrateProject(p).settings.draftMode).toBe('paste');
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
    expect(effectiveDraftMode(project(), false)).toBe('api');
  });
});

describe('empty state', () => {
  it('counts a page as not started only with no copy and no answers', () => {
    expect(pageNotStarted({ answers: {} })).toBe(true);
    expect(pageNotStarted({ answers: { name: '  ' } })).toBe(true);
    expect(pageNotStarted({ answers: { name: 'Dana' } })).toBe(false);
    expect(pageNotStarted({ content: {}, answers: {} })).toBe(false);
  });

});
