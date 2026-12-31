import { describe, expect, it } from 'vitest';
import { PRESETS, applyDesignChoice } from '../src/core/design.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { buildSite, renderPage } from '../src/core/render.ts';
import { sampleImageUrl, sampleImages, sampleProject, siteNotStarted } from '../src/core/sample-site.ts';
import { DEFAULT_SITE_STYLE } from '../src/core/style.ts';
import type { SiteProject } from '../src/core/types.ts';

const blank = (): SiteProject => migrateProject({
  version: 1,
  settings: { siteUrl: '', workType: '', draftMode: 'paste', showCredit: true },
  style: { ...DEFAULT_SITE_STYLE },
  pages: (['home', 'about', 'caseStudy', 'contact'] as const).map((t) => ({ id: `${t}-1`, pageType: t, answers: {} })),
});

describe('theme gallery empty state', () => {
  it('every design carries a short plain description for its gallery card', () => {
    const seen = new Set<string>();
    for (const preset of PRESETS) {
      expect(preset.description.length, preset.id).toBeGreaterThan(30);
      expect(preset.description.length, preset.id).toBeLessThan(140);
      expect(seen.has(preset.description), preset.id).toBe(false);
      seen.add(preset.description);
    }
  });

  it('shows only while the site has not started', () => {
    const p = blank();
    expect(siteNotStarted(p)).toBe(true);
    // Choosing a design or a draft mode is not starting.
    applyDesignChoice(p, { id: 'idesign' });
    p.settings.draftMode = 'manual';
    expect(siteNotStarted(p)).toBe(true);
    // First answer starts it.
    p.pages[0].answers.name = 'Dana';
    expect(siteNotStarted(p)).toBe(false);
  });

  it('kind of work, pasted writing, copy, or site words each start the site', () => {
    const byWork = blank(); byWork.settings.workType = 'UX design';
    expect(siteNotStarted(byWork)).toBe(false);
    const bySource = blank(); bySource.pages[0].sourceText = 'My writing';
    expect(siteNotStarted(bySource)).toBe(false);
    const byCopy = blank();
    byCopy.pages[0].content = sampleProject(byCopy).pages[0].content;
    expect(siteNotStarted(byCopy)).toBe(false);
    const byName = blank(); byName.settings.ownerName = 'Dana Reyes';
    expect(siteNotStarted(byName)).toBe(false);
    // Whitespace does not start anything.
    const blankish = blank(); blankish.pages[0].answers.name = '  '; blankish.settings.workType = ' ';
    expect(siteNotStarted(blankish)).toBe(true);
  });

  it('sample home renders in all six designs, not editable, with abstract art', () => {
    const real = blank();
    const sample = sampleProject(real);
    const home = sample.pages.find((d) => d.pageType === 'home')!.content!;
    expect(sample.pages.filter((d) => d.pageType === 'caseStudy')).toHaveLength(3);
    for (const preset of PRESETS) {
      const html = renderPage(sample, home, sampleImages(), { inlineCss: true, design: { id: preset.id }, imageUrl: sampleImageUrl });
      expect(html, preset.id).toContain(`pc-design-${preset.id}`);
      expect(html, preset.id).toContain('Maya Chen');
      expect(html, preset.id).toContain('Routeboard');
      expect(html, preset.id).toContain('data:image/svg+xml');
      // No editing hooks: the sample can never be edited as if real.
      expect(html, preset.id).not.toContain('data-pc-field');
      expect(html, preset.id).not.toContain('data-pc-insert');
    }
  });

  it('sample content never lands in the real project or its built site', () => {
    const real = blank();
    applyDesignChoice(real, { id: 'gallery' });
    const before = structuredClone(real);
    sampleProject(real);
    expect(real).toEqual(before);
    const built = buildSite(real).files.map((f) => String(f.content)).join('\n');
    expect(built).not.toContain('Maya Chen');
    expect(built).not.toContain('Routeboard');
  });

  it('sample copies the design stash so miniatures match the picked design', () => {
    const real = blank();
    applyDesignChoice(real, { id: 'editorial' });
    const sample = sampleProject(real);
    expect(sample.activeDesignId).toBe('editorial');
    expect(sample.designs).toEqual(real.designs);
    expect(sample.designs).not.toBe(real.designs);
  });
});
