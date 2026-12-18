import { describe, expect, it } from 'vitest';
import { buildSite, renderPage } from '../src/core/render.ts';
import { derivedSiteText, resolveSiteText } from '../src/core/site-text.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { setPageField } from '../src/core/edit.ts';
import { changedPaths, mergeRevision } from '../src/core/merge.ts';
import { siteIdentity } from '../src/core/prompt.ts';
import { filledExample } from './helpers.ts';
import type { OutFile } from '../src/core/types.ts';

const text = (files: OutFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f || typeof f.content !== 'string') throw new Error(`missing ${path}`);
  return f.content;
};
const homeOf = (p = filledExample()) => p.pages.find((d) => d.pageType === 'home')!;

describe('site-word overrides', () => {
  it('derives from the Home answers when no override is set', () => {
    const p = filledExample();
    expect(derivedSiteText(p)).toEqual({ ownerName: 'Dana Reyes', siteName: 'Reyes Product Studio', workHeading: 'Work' });
    expect(resolveSiteText(p)).toEqual(derivedSiteText(p));
  });

  it('an override wins, blank falls back, and the site name follows an owner override', () => {
    const p = filledExample();
    p.settings.ownerName = '  Dana   R. ';
    p.settings.workHeading = 'Selected work';
    expect(resolveSiteText(p).ownerName).toBe('Dana R.');
    expect(resolveSiteText(p).workHeading).toBe('Selected work');
    // The site-name answer still wins over the owner override.
    expect(resolveSiteText(p).siteName).toBe('Reyes Product Studio');
    delete homeOf(p).answers.siteName;
    expect(resolveSiteText(p).siteName).toBe('Dana R.');
    p.settings.siteName = '   ';
    expect(resolveSiteText(p).siteName).toBe('Dana R.');
    p.settings.siteName = 'Reyes Studio';
    expect(resolveSiteText(p).siteName).toBe('Reyes Studio');
    expect(siteIdentity(p)).toEqual({ siteName: 'Reyes Studio', consultantName: 'Dana R.' });
  });

  it('migration trims overrides, drops blanks, and leaves older saves alone', () => {
    const p = filledExample();
    p.settings.ownerName = '  Dana   R. ';
    p.settings.siteName = '  ';
    const m = migrateProject(p);
    expect(m.settings.ownerName).toBe('Dana R.');
    expect(m.settings.siteName).toBeUndefined();
    expect(m.settings.workHeading).toBeUndefined();
    expect(migrateProject(m).settings).toEqual(m.settings);
  });

  it('renders overrides in the published site with no edit attributes', () => {
    const p = filledExample();
    p.settings.ownerName = 'Dana R.';
    p.settings.siteName = 'Reyes Studio';
    p.settings.workHeading = 'Selected work';
    const home = text(buildSite(p).files, 'index.html');
    expect(home).toContain('>Dana R.</a>');
    expect(home).toContain('&copy; Dana R.');
    expect(home).toContain('<p class="pc-site-name text-white-50 mb-2">Reyes Studio</p>');
    expect(home).toContain('<h2>Selected work</h2>');
    expect(home).toContain('>Selected work</a>'); // the Work dropdown follows the heading
    expect(home).toContain('<title>Product ideas, made ready for people and for the factory | Reyes Studio</title>');
    expect(home).not.toContain('data-pc-');
    // Answers are untouched, so no revise notice can follow.
    expect(homeOf(p).answers.name).toBe('Dana Reyes');
    expect(homeOf(p).answers.siteName).toBe('Reyes Product Studio');
  });

  it('marks brand, site name, and work heading editable in the preview only', () => {
    const p = filledExample();
    const edit = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(edit).toContain('data-pc-field="owner-name"');
    expect(edit).toContain('data-pc-field="site-name"');
    expect(edit).toContain('data-pc-field="work-heading"');
    expect(edit).toContain('data-pc-field="nav-label"');
    const built = renderPage(p, homeOf(p).content!, {}, { inlineCss: true });
    expect(built).not.toContain('data-pc-field="owner-name"');
    expect(built).not.toContain('data-pc-field="site-name"');
    expect(built).not.toContain('data-pc-field="work-heading"');
    expect(built).not.toContain('data-pc-field="nav-label"');
  });

  it('shows no duplicate site-name line when it matches the owner or the headline', () => {
    const p = filledExample();
    homeOf(p).answers.siteName = 'Dana Reyes';
    const same = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(same).not.toContain('class="pc-site-name');
    // Headline is the site name: the headline itself is the site-name field.
    const q = filledExample();
    homeOf(q).content!.title = 'Reyes Product Studio';
    const edit = renderPage(q, homeOf(q).content!, {}, { inlineCss: true, editable: true });
    expect(edit).not.toContain('class="pc-site-name');
    expect(edit).toMatch(/<h1[^>]*data-pc-field="site-name"[^>]*>Reyes Product Studio<\/h1>/);
  });

  it('the fallback home hero shows the site name, editable in the preview', () => {
    const p = filledExample();
    delete homeOf(p).content;
    p.settings.siteName = 'Reyes Studio';
    const built = text(buildSite(p).files, 'index.html');
    expect(built).toContain('<h1 class="display-5 fw-bold">Reyes Studio</h1>');
    expect(built).not.toContain('data-pc-');
  });
});

describe('nav labels edited in the preview', () => {
  it('a hand-set label is tracked, survives a revise, and stops following the title', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const labelled = setPageField(cs, 'navLabel', 'Pocket Loop case').page;
    expect(changedPaths(cs, labelled)).toEqual(['navLabel']);
    const ai = structuredClone(cs);
    ai.navLabel = 'AI label';
    const merged = mergeRevision(labelled, ai, ['navLabel']);
    expect(merged.page.navLabel).toBe('Pocket Loop case');
    // Title changes no longer overwrite a label the person set.
    const retitled = setPageField(labelled, 'title', 'A New Title').page;
    expect(retitled.navLabel).toBe('Pocket Loop case');
    // An empty label is refused, so the preview reverts to the stored one.
    expect(setPageField(cs, 'navLabel', '   ').error).toBeTruthy();
  });
});

describe('captions edited in place', () => {
  it('an image with no caption gets a hover-only add line in the preview, nothing published', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    const edit = renderPage(p, cs, {}, { inlineCss: true, editable: true });
    expect(edit).toContain('pc-caption pc-caption-empty');
    expect(edit).toContain('data-pc-field="caption"');
    expect(edit).toContain('[data-pc-figure]:hover .pc-caption-empty');
    const built = renderPage(p, cs, {}, { inlineCss: true });
    expect(built).not.toContain('pc-caption-empty');
    expect(built).not.toContain('data-pc-field="caption"');
  });

  it('an existing caption is editable in place and plain in the built site', () => {
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    cs.images[1].caption = 'Inside a real van';
    const edit = renderPage(p, cs, {}, { inlineCss: true, editable: true });
    expect(edit).toMatch(/<figcaption class="pc-caption" data-pc-field="caption" data-pc-image="1"[^>]*>Inside a real van<\/figcaption>/);
    const built = renderPage(p, cs, {}, { inlineCss: true });
    expect(built).toContain('<figcaption class="pc-caption">Inside a real van</figcaption>');
  });
});
