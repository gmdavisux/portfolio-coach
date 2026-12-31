import { describe, expect, it } from 'vitest';
import { applyDesignChoice } from '../src/core/design.ts';
import {
  elementOverride, overrideContrastWarning, overrideContrastWarningInfo, purgeElementOverrides, resetElement,
  resetElementProperty, sanitizeOverride, setElementOverride,
} from '../src/core/inspector.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { makeProjectFile, parseProjectFile } from '../src/core/project-file.ts';
import { buildSite, renderPage } from '../src/core/render.ts';
import { filledExample } from './helpers.ts';

const setup = () => {
  const p = migrateProject(filledExample());
  const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
  const sec = cs.content!.sections[1];
  if (!sec.id) sec.id = 'sec-test';
  const img = cs.content!.images[0];
  return { p, cs, secId: `text:${sec.id}`, imgId: `image:${img.id}` };
};

describe('inspector overrides', () => {
  it('stash per design: switch resets, switch back restores', () => {
    const { p, secId } = setup();
    setElementOverride(p, secId, { fontSize: 20, color: '#7c2d12', align: 'center' });
    expect(elementOverride(p, secId)).toEqual({ fontSize: 20, color: '#7c2d12', align: 'center' });
    applyDesignChoice(p, { id: 'editorial' });
    expect(elementOverride(p, secId)).toEqual({});
    setElementOverride(p, secId, { fontSize: 18 });
    applyDesignChoice(p, { id: 'classic' });
    expect(elementOverride(p, secId).fontSize).toBe(20);
    applyDesignChoice(p, { id: 'editorial' });
    expect(elementOverride(p, secId).fontSize).toBe(18);
  });

  it('reset per property and per element; empty override drops out', () => {
    const { p, secId } = setup();
    setElementOverride(p, secId, { fontSize: 20, color: '#7c2d12' });
    resetElementProperty(p, secId, 'color');
    expect(elementOverride(p, secId)).toEqual({ fontSize: 20 });
    resetElement(p, secId);
    expect(elementOverride(p, secId)).toEqual({});
    expect(p.designs?.classic?.elements[secId]).toBeUndefined();
  });

  it('sanitizes and clamps stored values, drops junk', () => {
    expect(sanitizeOverride({
      fontSize: 500, tracking: -0.2, color: 'red;}', align: 'sideways',
      treatment: 'plain', bleed: 'yes', captionItalic: false, evil: 'x',
    })).toEqual({ fontSize: 96, tracking: -0.04, captionItalic: false });
    expect(sanitizeOverride({ color: '#ABC' })).toEqual({ color: '#aabbcc' });
    expect(sanitizeOverride(null)).toEqual({});
    expect(sanitizeOverride('nope')).toEqual({});
  });

  it('renderer emits overrides in Classic and Editorial, preview and built alike', () => {
    const { p, cs, secId, imgId } = setup();
    setElementOverride(p, secId, {
      fontSize: 20, tracking: 0.02, leading: 1.4, align: 'center', color: '#7c2d12',
      spaceBefore: 40, background: '#fff7ed', paddingTop: 24, paddingBottom: 24, bleed: true,
    });
    cs.content!.images[0].caption = 'A caption';
    setElementOverride(p, imgId, {
      radius: 20, borderWidth: 3, borderColor: '#123456', treatment: 'field',
      captionSize: 12, captionItalic: true, captionAlign: 'center',
    });
    for (const design of ['classic', 'editorial'] as const) {
      applyDesignChoice(p, { id: design });
      // Fiddles belong to Classic; Editorial starts clean, then gets its own.
      if (design === 'editorial') {
        expect(renderPage(p, cs.content!)).not.toContain('font-size:20px');
        setElementOverride(p, secId, { fontSize: 20, color: '#7c2d12' });
        setElementOverride(p, imgId, { radius: 20, treatment: 'framed' });
      }
      const built = renderPage(p, cs.content!);
      const preview = renderPage(p, cs.content!, {}, { inlineCss: true, editable: true });
      for (const html of [built, preview]) {
        expect(html).toContain('font-size:20px');
        expect(html).toContain('color:#7c2d12');
        expect(html).toContain('border-radius:20px');
      }
      expect(built).not.toContain('data-pc-inspect');
      expect(built).not.toContain('pc-inspect-btn');
    }
    applyDesignChoice(p, { id: 'classic' });
    const classic = renderPage(p, cs.content!);
    expect(classic).toContain('letter-spacing:0.02em');
    expect(classic).toContain('text-align:center');
    expect(classic).toContain('margin-top:40px');
    expect(classic).toContain('background:#fff7ed');
    expect(classic).toContain('pc-ov-bleed');
    expect(classic).toContain('border:3px solid #123456');
    expect(classic).toContain('color-mix(in srgb,var(--pc-primary) 14%');
    expect(classic).toContain('font-size:12px');
    // Bleed derives away on small screens.
    const css = buildSite(p).files.find((f) => f.path === 'assets/site.css')!.content as string;
    expect(css).toContain('@media (min-width:768px){.pc-ov-bleed');
  });

  it('headline, subtitle, lede, and card overrides render by stable id', () => {
    const { p, cs } = setup();
    const home = p.pages.find((d) => d.pageType === 'home')!;
    setElementOverride(p, `head:${cs.id}:headline`, { fontSize: 20, color: '#123456' });
    setElementOverride(p, `card:${cs.content!.slug}`, { fontSize: 18, background: '#fff7ed', radius: 12 });
    const csHtml = renderPage(p, cs.content!);
    expect(csHtml).toContain('font-size:50px'); // headline scales from the base size
    expect(csHtml).toContain('color:#123456');
    const homeHtml = renderPage(p, home.content!);
    expect(homeHtml).toContain('background:#fff7ed');
    expect(homeHtml).toContain('font-size:18px');
  });

  it('AI revise preserves overrides: they live outside page content', () => {
    const { p, cs, secId } = setup();
    setElementOverride(p, secId, { fontSize: 20 });
    const incoming = structuredClone(cs.content!);
    incoming.sections[1].body = 'Revised by AI.';
    const merged = mergeRevision(cs.content!, incoming, []);
    cs.content = merged.page;
    expect(elementOverride(p, secId).fontSize).toBe(20);
    expect(renderPage(p, cs.content)).toContain('font-size:20px');
  });

  it('deleting a block purges its overrides in every design', () => {
    const { p, secId, imgId } = setup();
    setElementOverride(p, secId, { fontSize: 20 });
    setElementOverride(p, imgId, { radius: 8 });
    applyDesignChoice(p, { id: 'editorial' });
    setElementOverride(p, secId, { fontSize: 18 });
    purgeElementOverrides(p, [secId]);
    expect(p.designs?.classic?.elements[secId]).toBeUndefined();
    expect(p.designs?.editorial?.elements[secId]).toBeUndefined();
    expect(p.designs?.classic?.elements[imgId]).toEqual({ radius: 8 });
  });

  it('old projects migrate unaffected; junk overrides are cleaned on load', () => {
    const { p, secId } = setup();
    const before = buildSite(p).files.filter((f) => f.path.endsWith('.html')).map((f) => f.content);
    const raw = structuredClone(p) as unknown as Record<string, unknown>;
    (raw.designs as Record<string, { elements: unknown }>).classic.elements = {
      [secId]: { fontSize: 9999, color: 'not-a-color', align: 'center' },
      'text:gone': 'junk',
    };
    const migrated = migrateProject(raw as never);
    expect(migrated.designs?.classic?.elements[secId]).toEqual({ fontSize: 96, align: 'center' });
    expect(migrated.designs?.classic?.elements['text:gone']).toBeUndefined();
    // A project with no overrides renders exactly as before.
    const clean = migrateProject(filledExample());
    expect(buildSite(clean).files.filter((f) => f.path.endsWith('.html')).map((f) => f.content)).toEqual(before);
  });

  it('export/import round-trips overrides', () => {
    const { p, secId } = setup();
    setElementOverride(p, secId, { fontSize: 22, align: 'right' });
    const back = parseProjectFile(makeProjectFile(p, {}, { owner: '', repo: '', branch: 'main', enablePages: false }));
    expect(back.project.designs?.classic?.elements[secId]).toEqual({ fontSize: 22, align: 'right' });
  });

  it('contrast warns below the floor, never blocks', () => {
    expect(overrideContrastWarning('#777777', '#888888')).toMatch(/^Text contrast is too low against colors in light mode\. Consider #[0-9a-f]{6}\.$/);
    expect(overrideContrastWarning('#777777', '#888888', 16, 'dark')).toContain('in dark mode');
    const info = overrideContrastWarningInfo('#777777', '#888888');
    expect(info?.suggestion).toMatch(/^#[0-9a-f]{6}$/);
    expect(info?.background).toBe('#888888');
    expect(overrideContrastWarning('#111111', '#ffffff')).toBeNull();
    expect(overrideContrastWarning(undefined, '#ffffff')).toBeNull();
    // Large text has the lower 3:1 floor.
    expect(overrideContrastWarning('#8a8a8a', '#ffffff', 16)).toContain('too low');
    expect(overrideContrastWarning('#8a8a8a', '#ffffff', 32)).toBeNull();
  });
});
