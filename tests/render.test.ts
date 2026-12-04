import { describe, expect, it } from 'vitest';
import { buildSite, renderSitemap, MANIFEST_PATH } from '../src/core/render.ts';
import { filledExample } from './helpers.ts';
import type { OutFile } from '../src/core/types.ts';

const text = (files: OutFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f) throw new Error(`missing ${path}`);
  return f.content as string;
};

describe('buildSite', () => {
  const project = filledExample();
  const { files, warnings } = buildSite(project);
  const paths = files.map((f) => f.path);

  it('writes real static pages, not ?page= routes', () => {
    expect(paths).toEqual(expect.arrayContaining([
      'index.html', 'about/index.html', 'work/pocket-loop/index.html', 'contact/index.html',
      '404.html', 'assets/site.css', 'sitemap.xml', 'robots.txt', '.nojekyll', MANIFEST_PATH,
    ]));
    for (const f of files) if (typeof f.content === 'string') expect(f.content).not.toContain('?page=');
  });

  it('gives each page its own title and description', () => {
    const cs = text(files, 'work/pocket-loop/index.html');
    expect(cs).toContain('<title>Pocket Loop: a retractable test-lead organizer | Reyes Product Studio</title>');
    expect(cs).toContain('<meta name="description" content="Industrial design for a compact test-lead caddy');
    expect(cs).toContain('<link rel="canonical" href="https://example.github.io/work/pocket-loop/">');
    expect(text(files, 'index.html')).toContain('<title>Product ideas, made ready for people and for the factory</title>');
  });

  it('puts the case study in the nav of every page, with correct relative links', () => {
    expect(text(files, 'index.html')).toContain('href="work/pocket-loop/">Pocket Loop</a>');
    expect(text(files, 'about/index.html')).toContain('href="../work/pocket-loop/">Pocket Loop</a>');
    const cs = text(files, 'work/pocket-loop/index.html');
    expect(cs).toContain('aria-current="page" href="../../work/pocket-loop/">Pocket Loop</a>');
    expect(cs).toContain('href="../../assets/site.css"');
    // Home has includeInNav false, so it is reached through the brand link only.
    expect(cs).not.toMatch(/class="nav-link[^"]*"[^>]*>Home</);
  });

  it('lists case studies on the home page', () => {
    const home = text(files, 'index.html');
    expect(home).toContain('id="work"');
    expect(home).toContain('href="work/pocket-loop/"');
  });

  it('renders facts, sections, and visible placeholders for required images', () => {
    const cs = text(files, 'work/pocket-loop/index.html');
    expect(cs).toContain('Helion Tools (fictional example)');
    expect(cs).toContain('<h2>Outcome</h2>');
    expect(cs).toContain('<strong>living hinge</strong>');
    expect(cs).toContain('Image needed</span><span>A research photo of how an electrician packs a van');
    // optional image with no file is left out entirely
    expect(cs).not.toContain('The CAD render of the caddy');
    expect(warnings.some((w) => w.includes('still waiting for an image'))).toBe(true);
  });

  it('uses attached images instead of placeholders', () => {
    const img = { ext: 'jpg', data: new Uint8Array([1, 2, 3]) };
    const out = buildSite(project, { 'pocket-loop/hero': img }).files;
    expect(text(out, 'work/pocket-loop/index.html')).toContain('src="../../images/pocket-loop/hero.jpg"');
    expect(text(out, 'index.html')).toContain('src="images/pocket-loop/hero.jpg"');
    expect(out.find((f) => f.path === 'images/pocket-loop/hero.jpg')?.content).toEqual(img.data);
  });

  it('adds contact details from the answers', () => {
    const c = text(files, 'contact/index.html');
    expect(c).toContain('href="mailto:hello@example.com"');
    expect(c).toContain('Rochester, New York');
  });

  it('writes a sitemap with every page', () => {
    const sm = renderSitemap(project);
    expect(sm.match(/<loc>/g)).toHaveLength(4);
    expect(sm).toContain('<loc>https://example.github.io/work/pocket-loop/</loc>');
  });

  it('is deterministic', () => {
    expect(buildSite(filledExample()).files).toEqual(files);
  });

  it('adding a second case study updates nav, home grid and sitemap everywhere', () => {
    const p = filledExample();
    const cs = p.pages.find((x) => x.pageType === 'caseStudy')!;
    p.pages.push({ id: 'two', pageType: 'caseStudy', answers: {}, content: { ...cs.content!, slug: 'trail-lamp', title: 'Trail Lamp', navLabel: 'Trail Lamp' } });
    const out = buildSite(p).files;
    for (const path of ['index.html', 'about/index.html', 'contact/index.html', 'work/pocket-loop/index.html'])
      expect(text(out, path)).toContain('work/trail-lamp/">Trail Lamp</a>');
    expect(text(out, 'sitemap.xml')).toContain('/work/trail-lamp/');
    expect(text(out, 'work/trail-lamp/index.html')).toContain('Pocket Loop &rarr;');
  });

  it('builds a placeholder home if Home has no copy yet', () => {
    const p = filledExample();
    p.pages.find((x) => x.pageType === 'home')!.content = undefined;
    const r = buildSite(p);
    expect(r.files.some((f) => f.path === 'index.html')).toBe(true);
    expect(r.warnings[0]).toMatch(/Home page has no AI copy/);
  });

  it('escapes AI text', () => {
    const p = filledExample();
    p.pages[0].content!.title = '<img src=x onerror=alert(1)>';
    expect(text(buildSite(p).files, 'index.html')).not.toContain('<img src=x');
  });
});
