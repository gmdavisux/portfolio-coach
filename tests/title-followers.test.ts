// A title sets the name of the page, so the menu label and the web address
// follow it while they are still at their placeholder/default state. Once
// the person sets a menu label or a web address of their own, it stops
// following, so a published link never breaks.
import { describe, expect, it } from 'vitest';
import { blankPage, setPageField } from '../src/core/edit.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { filledExample } from './helpers.ts';

describe('setting a title', () => {
  it('updates the menu label while it still matches the old title', () => {
    const p = setPageField(blankPage('caseStudy', [], 'Acme'), 'title', 'Beta Redesign').page;
    expect(p.title).toBe('Beta Redesign');
    expect(p.navLabel).toBe('Beta Redesign');
  });

  it('leaves a menu label the person set on purpose alone', () => {
    const labelled = setPageField(blankPage('caseStudy', [], 'Acme'), 'navLabel', 'Acme Work').page;
    const p = setPageField(labelled, 'title', 'Beta Redesign').page;
    expect(p.navLabel).toBe('Acme Work');
  });

  it('updates a placeholder web address to the kebab-case title', () => {
    const p = setPageField(blankPage('caseStudy', [], 'Acme'), 'title', 'Beta Redesign').page;
    expect(p.slug).toBe('beta-redesign');
  });

  it('leaves a real web address alone', () => {
    const addressed = setPageField(blankPage('caseStudy', [], 'Acme'), 'slug', 'acme').page;
    const p = setPageField(addressed, 'title', 'Beta Redesign').page;
    expect(p.slug).toBe('acme');
    expect(p.navLabel).toBe('Beta Redesign');
  });

  it('appends -2, then -3, when the address is already taken', () => {
    const page = blankPage('caseStudy', [], 'Acme');
    expect(setPageField(page, 'title', 'Beta Redesign', { takenSlugs: ['beta-redesign'] }).page.slug).toBe('beta-redesign-2');
    expect(setPageField(page, 'title', 'Beta Redesign', { takenSlugs: ['beta-redesign', 'beta-redesign-2'] }).page.slug).toBe('beta-redesign-3');
  });

  it('leaves the address alone when the title makes no valid address', () => {
    const p = setPageField(blankPage('caseStudy', [], 'Acme'), 'title', '!!!').page;
    expect(p.slug).toBe('untitled');
    expect(p.navLabel).toBe('!!!');
  });

  it('never makes the address "index" for a page that is not Home', () => {
    const p = setPageField(blankPage('caseStudy', [], 'Acme'), 'title', 'Index').page;
    expect(p.slug).toBe('untitled');
  });

  it('never changes the Home page address, which stays "index"', () => {
    const home = setPageField(blankPage('home', [], 'Home'), 'slug', 'index').page;
    const p = setPageField(home, 'title', 'Our Studio').page;
    expect(p.slug).toBe('index');
    expect(p.navLabel).toBe('Our Studio');
  });

  it('does not change the address when the title is "Untitled" on a placeholder page', () => {
    const p = setPageField(blankPage('caseStudy', [], 'Acme'), 'title', 'Untitled').page;
    expect(p.slug).toBe('untitled');
    expect(p.navLabel).toBe('Untitled');
  });
});

describe('the load-time title sync follows the same rules', () => {
  it('syncs the menu label and placeholder address when the title becomes the project name', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    cs.content!.title = 'Turning Cloud Monitoring Into Flexible Billing';
    cs.content!.navLabel = 'Turning Cloud Monitoring Into Flexible Billing';
    cs.content!.slug = 'untitled';
    const m = migrateProject(p);
    const synced = m.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    expect(synced.title).toBe('Pocket Loop');
    expect(synced.navLabel).toBe('Pocket Loop');
    expect(synced.slug).toBe('pocket-loop');
  });

  it('leaves a menu label and address that are already set alone when the title syncs', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    cs.content!.title = 'Turning Cloud Monitoring Into Flexible Billing';
    const m = migrateProject(p);
    const synced = m.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    expect(synced.title).toBe('Pocket Loop');
    expect(synced.navLabel).toBe('Pocket Loop');
    expect(synced.slug).toBe('pocket-loop');
  });
});
