import { describe, expect, it } from 'vitest';
import { migrateProject } from '../src/core/migrate.ts';
import { filledExample } from './helpers.ts';

const caseStudy = (p: ReturnType<typeof filledExample>) =>
  p.pages.find((d) => d.pageType === 'caseStudy')!;

describe('migrateProject footer credit', () => {
  it('defaults missing or bogus showCredit to true and keeps false', () => {
    expect(migrateProject(filledExample()).settings.showCredit).toBe(true);
    const off = filledExample(); off.settings.showCredit = false;
    expect(migrateProject(off).settings.showCredit).toBe(false);
    const bogus = filledExample(); (bogus.settings as unknown as Record<string, unknown>)['showCredit'] = 'no';
    expect(migrateProject(bogus).settings.showCredit).toBe(true);
  });
});

describe('migrateProject syncs a case-study title to its project name', () => {
  it('shortens a verbose title to the project name and protects it', () => {
    const m = migrateProject(filledExample());
    const cs = caseStudy(m);
    expect(cs.content!.title).toBe('Pocket Loop');
    expect(cs.content!.subtitle).toBe('Helion Tools · Product design · 2024');
    expect(cs.editedFields).toContain('title');
  });
  it('leaves a hand-edited title alone, even when it starts with the project name', () => {
    const p = filledExample();
    const cs = caseStudy(p);
    cs.content!.title = 'Pocket Loop: edited in place';
    cs.editedFields = ['title'];
    const m = migrateProject(p);
    expect(caseStudy(m).content!.title).toBe('Pocket Loop: edited in place');
  });
  it('leaves a title that already is the project name alone', () => {
    const p = filledExample();
    caseStudy(p).content!.title = 'Pocket Loop';
    const m = migrateProject(p);
    expect(caseStudy(m).content!.title).toBe('Pocket Loop');
    expect(caseStudy(m).editedFields ?? []).not.toContain('title');
  });
  it('replaces a title that does not start with the project name', () => {
    const p = filledExample();
    caseStudy(p).content!.title = 'Turning Cloud Monitoring Into Flexible Billing';
    const m = migrateProject(p);
    expect(caseStudy(m).content!.title).toBe('Pocket Loop');
    expect(caseStudy(m).editedFields).toContain('title');
  });
  it('replaces a title that merely resembles the project name', () => {
    const p = filledExample();
    caseStudy(p).content!.title = 'Pocket Loop2: a sequel';
    const m = migrateProject(p);
    expect(caseStudy(m).content!.title).toBe('Pocket Loop');
  });
  it('leaves the title alone when there is no project name answer', () => {
    const p = filledExample();
    caseStudy(p).answers = {};
    const m = migrateProject(p);
    expect(caseStudy(m).content!.title).toBe('Pocket Loop: a retractable test-lead organizer');
  });
});

describe('migrateProject moves reviseNotes into the steering answer', () => {
  it('moves a saved note into answers.steering and clears reviseNotes', () => {
    const p = filledExample();
    const cs = caseStudy(p);
    cs.reviseNotes = 'Mention the two colors.';
    cs.acceptedAnswers = { ...cs.answers };
    const m = migrateProject(p);
    const out = caseStudy(m);
    expect(out.answers.steering).toBe('Mention the two colors.');
    expect(out.reviseNotes).toBeUndefined();
    // Pending guidance, not a changed answer: no out-of-date notice on load.
    expect(out.acceptedAnswers!.steering).toBe('Mention the two colors.');
  });
  it('keeps an existing steering answer and appends the note', () => {
    const p = filledExample();
    const cs = caseStudy(p);
    cs.answers = { ...cs.answers, steering: 'Plain language.' };
    cs.reviseNotes = 'Mention the two colors.';
    const out = caseStudy(migrateProject(p));
    expect(out.answers.steering).toBe('Plain language.\nMention the two colors.');
    expect(out.reviseNotes).toBeUndefined();
  });
  it('is a no-op without a note, and safe to run twice', () => {
    const p = filledExample();
    caseStudy(p).reviseNotes = 'Mention the two colors.';
    const once = migrateProject(p);
    const twice = migrateProject(once);
    expect(caseStudy(twice).answers.steering).toBe('Mention the two colors.');
    const plain = migrateProject(filledExample());
    expect(caseStudy(plain).answers.steering).toBeUndefined();
  });
});

describe('AI notes reviewed flag', () => {
  it('survives save, reload, and migration once reviewed', () => {
    const p = filledExample();
    caseStudy(p).notesReviewed = true;
    const back = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(caseStudy(back).notesReviewed).toBe(true);
  });
  it('is absent on older saves, which reads as not reviewed yet', () => {
    const back = migrateProject(JSON.parse(JSON.stringify(filledExample())));
    expect(caseStudy(back).notesReviewed).toBeUndefined();
  });
});
