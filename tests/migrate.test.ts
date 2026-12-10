import { describe, expect, it } from 'vitest';
import { migrateProject } from '../src/core/migrate.ts';
import { filledExample } from './helpers.ts';

const caseStudy = (p: ReturnType<typeof filledExample>) =>
  p.pages.find((d) => d.pageType === 'caseStudy')!;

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
