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
    expect(home).toContain('<span class="pc-brand-owner">Dana R.</span>');
    expect(home).toContain(`&copy; ${new Date().getFullYear()} Dana R.`);
    // Studio name sits beside the owner in the header brand, never as an
    // eyebrow line over the headline.
    expect(home).toContain('<span class="pc-brand-studio"><span aria-hidden="true">&middot;</span> <span>Reyes Studio</span></span>');
    expect(home).not.toContain('pc-site-name');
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

  it('shows no duplicate studio name when it matches the owner, ignoring case and spacing', () => {
    const p = filledExample();
    homeOf(p).answers.siteName = '  dana   REYES ';
    const same = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(same).not.toContain('class="pc-brand-studio"');
    expect(same).not.toContain('pc-site-name');
    expect(same).toContain('<span class="pc-brand-owner" data-pc-field="owner-name" data-placeholder="Your name">Dana Reyes</span>');
    // Headline is the site name: the headline itself is the site-name field,
    // and the brand still carries the studio name beside the owner.
    const q = filledExample();
    homeOf(q).content!.title = 'Reyes Product Studio';
    const edit = renderPage(q, homeOf(q).content!, {}, { inlineCss: true, editable: true });
    expect(edit).not.toContain('pc-site-name');
    expect(edit).toContain('class="pc-brand-studio"');
    expect(edit).toMatch(/<h1[^>]*data-pc-field="site-name"[^>]*>Reyes Product Studio<\/h1>/);
  });

  it('brand names are editable fields in the preview and plain spans when built', () => {
    const p = filledExample();
    const edit = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(edit).toContain('<span class="pc-brand-owner" data-pc-field="owner-name" data-placeholder="Your name">Dana Reyes</span>');
    expect(edit).toContain('<span data-pc-field="site-name" data-placeholder="Studio or site name">Reyes Product Studio</span>');
    const built = renderPage(p, homeOf(p).content!, {}, { inlineCss: true });
    expect(built).toContain('<span class="pc-brand-owner">Dana Reyes</span>');
    expect(built).not.toContain('data-pc-field="site-name"');
  });

  it('with no owner name yet, the studio name stands alone in the brand', () => {
    const p = filledExample();
    homeOf(p).answers.name = '   ';
    const html = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(html).toContain('<span class="pc-brand-owner" data-pc-field="site-name" data-placeholder="Studio or site name">Reyes Product Studio</span>');
    expect(html).not.toContain('class="pc-brand-studio"');
    expect(html).not.toContain('>Portfolio</span>');
    // No names at all: the Portfolio fallback stands alone, still editable.
    delete homeOf(p).answers.siteName;
    const blank = renderPage(p, homeOf(p).content!, {}, { inlineCss: true, editable: true });
    expect(blank).toContain('>Portfolio</span>');
    expect(blank).not.toContain('class="pc-brand-studio"');
  });

  it('long owner and studio names wrap inside the brand instead of overflowing', () => {
    const p = filledExample();
    homeOf(p).answers.name = 'Alexandria Featherstonehaugh-Willoughby';
    homeOf(p).answers.siteName = 'Featherstonehaugh Willoughby Industrial Design Studio';
    const html = renderPage(p, homeOf(p).content!, {}, { inlineCss: true });
    expect(html).toContain('Alexandria Featherstonehaugh-Willoughby');
    expect(html).toContain('Featherstonehaugh Willoughby Industrial Design Studio');
    expect(html).toContain('.pc-brand{display:flex;flex-wrap:wrap');
    expect(html).toContain('max-width:calc(100% - 3.5rem)');
    expect(html).toContain('.pc-brand-owner,.pc-brand-studio{overflow-wrap:anywhere}');
    expect(html).toContain('.pc-brand-studio{color:var(--pc-on-band-muted);');
  });

  it('the fallback home hero shows the site name, editable in the preview', () => {
    const p = filledExample();
    delete homeOf(p).content;
    p.settings.siteName = 'Reyes Studio';
    const built = text(buildSite(p).files, 'index.html');
    expect(built).toContain('<h1 class="pc-display-home">Reyes Studio</h1>');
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
