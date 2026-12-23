import { describe, expect, it } from 'vitest';
import { buildPrompt, buildRevisePrompt, changedAnswers, siteIdentity } from '../src/core/prompt.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../src/core/example.ts';
import { extractHandback } from '../src/core/extract.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { missingRequired, presentAsOf, questionsFor, QUESTIONS, WORK_TYPE_QUESTION } from '../src/core/questions.ts';

describe('questions', () => {
  it('has the v0 question counts and required flags from the plan', () => {
    expect(QUESTIONS.home.length).toBe(7);
    expect(QUESTIONS.about.length).toBe(9);
    expect(QUESTIONS.caseStudy.length).toBe(17);
    expect(QUESTIONS.contact.length).toBe(6);
    expect(QUESTIONS.home.filter((q) => q.required).map((q) => q.id))
      .toEqual(['name', 'whatWho']);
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
    expect(missingRequired('home', { name: 'Dana Reyes', whatWho: 'I design products.' })).toEqual([]);
  });
  it('makes site name optional and explains where it appears', () => {
    const siteName = QUESTIONS.home.find((q) => q.id === 'siteName')!;
    expect(siteName.label).toBe('Studio or site name');
    expect(siteName.text).toBe('Studio or site name');
    expect(siteName.required).toBe(false);
    expect(siteName.placeholder).toBe('Your name, unless you use a studio name');
    expect(siteName.help).toBe('Shown in the browser tab, and next to your name in the header if it differs from your name. Leave blank to use your name.');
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
    expect(p).toContain('this kind of work: Industrial design consulting');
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

  it('uses the person name as the site name when site name is blank', () => {
    const blankSite = structuredClone(project);
    blankSite.pages.find((p) => p.pageType === 'home')!.answers.siteName = '';
    expect(siteIdentity(blankSite)).toEqual({ siteName: 'Dana Reyes', consultantName: 'Dana Reyes' });
    expect(buildPrompt(cs, blankSite)).toContain('Site name: Dana Reyes');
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

  it('tells the AI not to list case studies on Home, since the site adds that list', () => {
    const home = project.pages.find((p) => p.pageType === 'home')!;
    const p = buildPrompt(home, project);
    expect(p).not.toContain('list these as existing case studies');
    expect(p).toContain('do not list these case');
    expect(p).toContain('adds the work list automatically');
    expect(p).toContain('would show every case study twice');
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

  it('never prefills the kind of work: blank stays blank, placeholder only', () => {
    expect(WORK_TYPE_QUESTION.placeholder).toBe('designer');
    const project = exampleProject();
    const home = project.pages.find((p) => p.pageType === 'home')!;
    project.settings.workType = '   ';
    const blank = buildPrompt(home, project);
    expect(blank).toContain('You are writing website copy for a portfolio site.');
    expect(blank).not.toContain('this kind of work:');
    delete project.settings.workType;
    expect(buildPrompt(home, project)).toContain('You are writing website copy for a portfolio site.');
  });

  it('loads an older saved project without inventing a kind of work', () => {
    const raw = exampleProject();
    delete raw.settings.workType;
    const loaded = migrateProject(raw);
    expect(loaded.settings.workType).toBeUndefined();
    expect(migrateProject(loaded)).toEqual(loaded); // safe to run again
  });
});

describe('present as', () => {
  it('defaults older saves to consultant and rewords questions per audience', () => {
    const project = exampleProject();
    expect(presentAsOf(project)).toBe('consultant');
    const text = (pt: 'home'|'about'|'caseStudy'|'contact', id: string, as: 'employee'|'consultant'|'either') =>
      questionsFor(pt, as).find((q) => q.id === id)!.text;
    expect(text('home', 'wantedClients', 'consultant')).toBe('Clients wanted');
    expect(text('home', 'wantedClients', 'employee')).toBe('Roles you want');
    expect(text('home', 'wantedClients', 'either')).toBe('Who you want to work with');
    expect(text('about', 'services', 'employee')).toBe('What you bring');
    expect(text('about', 'services', 'either')).toBe('What you do best');
    expect(text('contact', 'howStart', 'employee')).toBe('What you are looking for next');
    expect(text('caseStudy', 'client', 'either')).toBe('Organization and industry');
    // Same ids in every audience, so answers survive a switch.
    for (const as of ['employee', 'either'] as const)
      expect(questionsFor('caseStudy', as).map((q) => q.id)).toEqual(QUESTIONS.caseStudy.map((q) => q.id));
  });

  it('puts reframe after the stated problem and results right after outcome', () => {
    const ids = QUESTIONS.caseStudy.map((q) => q.id);
    expect(ids.indexOf('reframe')).toBe(ids.indexOf('problem') + 1);
    expect(ids.indexOf('results')).toBe(ids.indexOf('outcome') + 1);
    expect(QUESTIONS.caseStudy.find((q) => q.id === 'reframe')!.required).toBe(false);
  });

  it('writes the audience paragraph and story rules into the prompt', () => {
    const project = exampleProject();
    const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;
    expect(buildPrompt(cs, project)).toContain('The audience is prospective clients');
    project.settings.presentAs = 'employee';
    expect(buildPrompt(cs, project)).toContain('The audience is hiring managers');
    project.settings.presentAs = 'either';
    const p = buildPrompt(cs, project);
    expect(p).toContain('open to employment or consulting');
    expect(p).toContain('neutrality');
    expect(p).toContain('need behind the need');
    expect(p).toContain('turning point of the story');
    expect(p).toContain('Feature measurable results early');
    expect(p).toContain('What you discovered the real problem was (optional):');
    expect(p).not.toContain('\u2014');
  });

  it('counts an audience switch as a changed answer on built pages', () => {
    const project = migrateProject(exampleProject());
    const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy);
    if (!r.ok) throw new Error('example invalid');
    cs.content = r.page;
    cs.acceptedAnswers = { ...cs.answers };
    cs.acceptedPresentAs = 'consultant';
    expect(changedAnswers(cs, project)).toEqual([]);
    project.settings.presentAs = 'either';
    expect(changedAnswers(cs, project)).toEqual([['Present as', 'Consultant', 'Open to either']]);
    expect(buildRevisePrompt(cs, project)).toContain('Present as');
  });

  it('migration keeps problem answers, drops a bogus presentAs, and records accepted audience', () => {
    const raw = exampleProject();
    const cs = raw.pages.find((p) => p.pageType === 'caseStudy')!;
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy);
    if (!r.ok) throw new Error('example invalid');
    cs.content = r.page;
    (raw.settings as unknown as Record<string, unknown>).presentAs = 'rockstar';
    const loaded = migrateProject(raw);
    expect(loaded.settings.presentAs).toBeUndefined();
    const lcs = loaded.pages.find((p) => p.pageType === 'caseStudy')!;
    expect(lcs.answers.problem).toBe(cs.answers.problem);
    expect(lcs.acceptedPresentAs).toBe('consultant');
    expect(migrateProject(loaded)).toEqual(loaded);
  });
});
