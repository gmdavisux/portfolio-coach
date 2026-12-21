import { describe, expect, it } from 'vitest';
import { draftModeOf, hasSiteWork, isDraftMode } from '../src/core/draft-mode.ts';
import { migrateProject } from '../src/core/migrate.ts';
import type { SiteProject } from '../src/core/types.ts';

const project = (over: Partial<SiteProject> = {}): SiteProject => ({
  version: 1,
  settings: { siteUrl: '' },
  pages: [{ id: 'home-1', pageType: 'home', answers: {} }],
  ...over,
});

describe('draftModeOf', () => {
  it('owes the first-run choice on a fresh site', () => {
    expect(draftModeOf(project())).toBeUndefined();
    expect(hasSiteWork(project())).toBe(false);
  });

  it('treats blank answers as no work yet', () => {
    const p = project();
    p.pages[0].answers = { name: '  ', steering: '' };
    expect(draftModeOf(p)).toBeUndefined();
  });

  it('defaults an existing site with answers to paste, skipping the gate', () => {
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
  it('keeps a known mode and drops an unknown one', () => {
    const known = project();
    known.settings.draftMode = 'manual';
    expect(migrateProject(known).settings.draftMode).toBe('manual');

    const unknown = project();
    (unknown.settings as { draftMode?: string }).draftMode = 'smart';
    expect(migrateProject(unknown).settings.draftMode).toBeUndefined();
  });

  it('leaves an absent mode absent so the gate logic decides', () => {
    expect(migrateProject(project()).settings.draftMode).toBeUndefined();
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
