import { describe, expect, it } from 'vitest';
import { buildPrompt } from '../src/core/prompt.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../src/core/example.ts';
import { extractHandback } from '../src/core/extract.ts';
import { missingRequired, QUESTIONS } from '../src/core/questions.ts';

describe('questions', () => {
  it('has the v0 question counts and required flags from the plan', () => {
    expect(QUESTIONS.home.length).toBe(6);
    expect(QUESTIONS.about.length).toBe(8);
    expect(QUESTIONS.caseStudy.length).toBe(15);
    expect(QUESTIONS.contact.length).toBe(5);
    expect(QUESTIONS.caseStudy.filter((q) => q.required).map((q) => q.id))
      .toEqual(['projectName', 'client', 'problem', 'role', 'outcome', 'imagesHave']);
  });
  it('lists missing required answers', () => {
    expect(missingRequired('contact', {}).map((q) => q.id)).toEqual(['email']);
    expect(missingRequired('contact', { email: 'a@b.c' })).toEqual([]);
  });
});

describe('buildPrompt', () => {
  const project = exampleProject();
  const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;

  it('fills every placeholder', () => {
    const p = buildPrompt(cs, project);
    expect(p).not.toMatch(/\{\{\w+\}\}/);
    expect(p).toContain('You may ask up to 3 clarifying questions');
    expect(p).toContain('Page type: caseStudy');
    expect(p).toContain('Site name: Reyes Product Studio');
    expect(p).toContain('Consultant name: Dana Reyes');
    expect(p).toContain('Project name (required): Pocket Loop');
    expect(p).toContain('Measurable results (optional): Not provided.');
    expect(p).toContain('Never invent names, clients, dates');
    expect(p).toContain('```portfolio-page');
    expect(p).toContain('purpose" must be exactly one of these three short');
    expect(p).toContain('"hero", "inline", or "gallery"');
    expect(p).toMatch(/Never put a\s+sentence or paragraph in "purpose"/);
    expect(p).toContain('"purpose": "hero"');
    expect(p).toContain('"description": "Wide shot of the finished caddy on a job site"');
  });

  it('lists pages already on the site', () => {
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy);
    if (!r.ok) throw new Error('example invalid');
    cs.content = r.page;
    const home = project.pages.find((p) => p.pageType === 'home')!;
    expect(buildPrompt(home, project)).toContain('- Case study: Pocket Loop: a retractable test-lead organizer (/work/pocket-loop/)');
    expect(buildPrompt(cs, project)).toContain('Nothing yet.');
  });
});
