import { describe, expect, it } from 'vitest';
import { buildPrompt } from '../src/core/prompt.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../src/core/example.ts';
import { extractHandback } from '../src/core/extract.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { DEFAULT_WORK_TYPE, missingRequired, QUESTIONS } from '../src/core/questions.ts';

describe('questions', () => {
  it('has the v0 question counts and required flags from the plan', () => {
    expect(QUESTIONS.home.length).toBe(7);
    expect(QUESTIONS.about.length).toBe(9);
    expect(QUESTIONS.caseStudy.length).toBe(16);
    expect(QUESTIONS.contact.length).toBe(6);
    expect(QUESTIONS.caseStudy.filter((q) => q.required).map((q) => q.id))
      .toEqual(['projectName', 'client', 'problem', 'role', 'outcome', 'imagesHave']);
  });
  it('ends every page type with the optional steering question', () => {
    for (const qs of Object.values(QUESTIONS)) {
      const last = qs[qs.length - 1];
      expect(last.id).toBe('steering');
      expect(last.required).toBe(false);
      expect(last.multiline).toBe(true);
      expect(last.text).toBe('Anything to emphasize, include, or avoid?');
    }
  });
  it('lists missing required answers', () => {
    expect(missingRequired('contact', {}).map((q) => q.id)).toEqual(['email']);
    expect(missingRequired('contact', { email: 'a@b.c' })).toEqual([]);
  });
});

describe('buildPrompt', () => {
  const project = exampleProject();
  const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;

  it('tells the AI a case-study title is exactly the project name', () => {
    const p = buildPrompt(cs, project);
    expect(p).toContain('"title" and "navLabel" must both be exactly the');
    expect(p).toContain('project name from the answers, with nothing added');
  });
  it('fills every placeholder', () => {
    const p = buildPrompt(cs, project);
    expect(p).not.toMatch(/\{\{\w+\}\}/);
    expect(p).toContain('You may ask up to 3 clarifying questions');
    expect(p).toContain('Page type: caseStudy');
    expect(p).toContain('Site name: Reyes Product Studio');
    expect(p).toContain('Name: Dana Reyes');
    expect(p).toContain(`this kind of work: ${DEFAULT_WORK_TYPE}`);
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

  it('carries the steering note as guidance, not page content', () => {
    const page = { ...cs, answers: { ...cs.answers, steering: 'Mention the return on investment.' } };
    const p = buildPrompt(page, project);
    expect(p).toContain('Guidance for the AI (emphasize, include, or avoid; do not publish) (optional): Mention the return on investment.');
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

describe('work type in the prompt', () => {
  it('uses the saved kind of work in the intro', () => {
    const project = exampleProject();
    project.settings.workType = 'wedding photography';
    const home = project.pages.find((p) => p.pageType === 'home')!;
    const p = buildPrompt(home, project);
    expect(p).toContain('You are writing website copy for this kind of work: wedding photography.');
    expect(p).not.toMatch(/industrial design consultant/i);
    expect(p).toContain("Use the person's own words");
    expect(p).toMatch(/the\s+person's name/);
  });

  it('falls back to the default when the kind of work is blank or missing', () => {
    const project = exampleProject();
    const home = project.pages.find((p) => p.pageType === 'home')!;
    project.settings.workType = '   ';
    expect(buildPrompt(home, project)).toContain(`You are writing website copy for this kind of work: ${DEFAULT_WORK_TYPE}.`);
    delete project.settings.workType;
    expect(buildPrompt(home, project)).toContain(`You are writing website copy for this kind of work: ${DEFAULT_WORK_TYPE}.`);
  });

  it('loads an older saved project with the default and no warning', () => {
    const raw = exampleProject();
    delete raw.settings.workType;
    const loaded = migrateProject(raw);
    expect(loaded.settings.workType).toBe(DEFAULT_WORK_TYPE);
    const home = loaded.pages.find((p) => p.pageType === 'home')!;
    const p = buildPrompt(home, loaded);
    expect(p).toContain(`this kind of work: ${DEFAULT_WORK_TYPE}`);
    expect(migrateProject(loaded)).toEqual(loaded); // safe to run again
  });
});
