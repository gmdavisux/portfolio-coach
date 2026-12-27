import { describe, expect, it } from 'vitest';
import { fromSource, pageFromSource } from '../src/core/source.ts';
import { buildPrompt } from '../src/core/prompt.ts';
import { extractHandback } from '../src/core/extract.ts';
import type { PageDraft, SiteProject } from '../src/core/types.ts';

const draft = (over: Partial<PageDraft> = {}): PageDraft => ({
  id: 'cs1', pageType: 'caseStudy', answers: {}, startPath: 'paste',
  sourceText: 'Pocket Loop\n\nElectricians carried test leads in a loose pouch.\n\nOutcome\nLeads stopped knotting. Crews saved ten minutes a day.',
  ...over,
});

describe('paste my writing', () => {
  it('splits pasted writing into a page, words unchanged', () => {
    const page = pageFromSource(draft());
    expect(page.title).toBe('Pocket Loop');
    expect(page.slug).toBe('pocket-loop');
    expect(page.sections[0].body).toContain('loose pouch');
    expect(page.sections[1].heading).toBe('Outcome');
    expect(page.sections[1].body).toContain('ten minutes');
  });

  it('fromSource needs the paste path and text', () => {
    expect(fromSource(draft())).toBe(true);
    expect(fromSource(draft({ startPath: 'questions' }))).toBe(false);
    expect(fromSource(draft({ sourceText: '  ' }))).toBe(false);
  });

  it('prompt carries the writing, keep instruction, and mined-answer keys', () => {
    const project = { settings: { siteUrl: '', workType: 'industrial design' }, pages: [draft()] } as unknown as SiteProject;
    const prompt = buildPrompt(draft(), project);
    expect(prompt).toContain('loose pouch');
    expect(prompt).toContain('Keep their words');
    expect(prompt).toContain('"answers" object');
    const improve = buildPrompt(draft({ sourceChoice: 'improve' }), project);
    expect(improve).toContain('Improve their words');
  });

  it('extract returns mined answers and ignores junk', () => {
    const reply = '```portfolio-page\n' + JSON.stringify({
      schemaVersion: 1, pageType: 'caseStudy', slug: 'pocket-loop', title: 'Pocket Loop',
      metaDescription: 'A loop', navLabel: 'Pocket Loop', includeInNav: true,
      sections: [{ heading: null, body: 'Intro.' }], images: [], openQuestions: [], assumptions: [],
      answers: { problem: 'Loose leads', bogus: 42, empty: ' ' },
    }) + '\n```';
    const r = extractHandback(reply, { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.answers).toEqual({ problem: 'Loose leads' });
  });
});
