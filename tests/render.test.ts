import { describe, expect, it } from 'vitest';
import { buildSite, renderPage, renderSitemap, MANIFEST_PATH } from '../src/core/render.ts';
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
    expect(text(files, 'index.html')).toContain('<title>Product ideas, made ready for people and for the factory | Reyes Product Studio</title>');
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

  it('outlines every image in medium gray, and skips one when outline is off', () => {
    const css = text(files, 'assets/site.css');
    expect(css).toContain('--pc-image-outline:#8a8a8a');
    expect(css).toContain('.pc-img-outline{border:1px solid var(--pc-image-outline)}');

    const tagsOf = (html: string) => [
      ...html.matchAll(/<img\b[^>]*>/g),
      ...html.matchAll(/<div class="[^"]*pc-placeholder[^"]*"[^>]*>/g),
      ...html.matchAll(/<div class="[^"]*pc-card-ph[^"]*"[^>]*>/g),
    ].map((m) => m[0]);
    let n = 0;
    for (const path of ['index.html', 'about/index.html', 'work/pocket-loop/index.html']) {
      const tags = tagsOf(text(files, path));
      expect(tags.length, path).toBeGreaterThan(0);
      for (const tag of tags) expect(tag, `${path} ${tag}`).toContain('pc-img-outline');
      n += tags.length;
    }
    expect(tagsOf(text(files, 'contact/index.html'))).toEqual([]);
    expect(n).toBeGreaterThan(3);

    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!.content!;
    cs.images.find((im) => im.id === 'van-research')!.outline = false;
    const img = { ext: 'jpg', data: new Uint8Array([1, 2, 3]) };
    const outlined = buildSite(p, { 'pocket-loop/hero': img }).files;
    const csHtml = text(outlined, 'work/pocket-loop/index.html');
    const home = text(outlined, 'index.html');
    expect(csHtml).toContain('class="img-fluid rounded pc-img-outline"');
    expect(csHtml).toMatch(/<div class="pc-placeholder" role="img"[^>]*><span class="pc-placeholder-tag">Image needed<\/span><span>A research photo of how an electrician packs a van/);
    expect(csHtml).toContain('pc-placeholder pc-img-outline');
    expect(home).toContain('class="card-img-top pc-img-outline"');

    cs.images.find((im) => im.id === 'hero')!.outline = false;
    const homeOff = text(buildSite(p, { 'pocket-loop/hero': img }).files, 'index.html');
    expect(homeOff).toContain('class="card-img-top"');
    expect(homeOff).not.toContain('pc-img-outline');
    const heroOff = text(buildSite(p, { 'pocket-loop/hero': img }).files, 'work/pocket-loop/index.html');
    expect(heroOff).toContain('class="img-fluid rounded"');
    expect(heroOff).not.toContain('class="img-fluid rounded pc-img-outline"');
  });

  it('uses attached images instead of placeholders', () => {
    const img = { ext: 'jpg', data: new Uint8Array([1, 2, 3]) };
    const out = buildSite(project, { 'pocket-loop/hero': img }).files;
    expect(text(out, 'work/pocket-loop/index.html')).toContain('src="../../images/pocket-loop/hero.jpg"');
    expect(text(out, 'index.html')).toContain('src="images/pocket-loop/hero.jpg"');
    expect(out.find((f) => f.path === 'images/pocket-loop/hero.jpg')?.content).toEqual(img.data);
  });

  it('home cards crop square, and a separate card photo with fit and position wins over the hero', () => {
    const img = { ext: 'jpg', data: new Uint8Array([1, 2, 3]) };
    const p = filledExample();
    const cs = p.pages.find((d) => d.pageType === 'caseStudy')!;
    // Default: the hero photo, cropped square from the center.
    const home = text(buildSite(p, { 'pocket-loop/hero': img }).files, 'index.html');
    expect(home).toContain('src="images/pocket-loop/hero.jpg"');
    expect(home).toContain('style="object-fit:cover;object-position:center"');
    // A separate card photo wins, with its own crop and alt text, and is written to the site.
    cs.card = { fit: 'contain', position: 'top', alt: 'Square card shot of the caddy' };
    const cardImg = { ext: 'png', data: new Uint8Array([4, 5, 6]) };
    const out = buildSite(p, { 'pocket-loop/hero': img, 'pocket-loop/card': cardImg }).files;
    const cardHome = text(out, 'index.html');
    expect(cardHome).toContain('src="images/pocket-loop/card.png"');
    expect(cardHome).toContain('alt="Square card shot of the caddy"');
    expect(cardHome).toContain('style="object-fit:contain;object-position:top"');
    expect(out.find((f) => f.path === 'images/pocket-loop/card.png')?.content).toEqual(cardImg.data);
    // The case study page itself still uses the hero photo.
    expect(text(out, 'work/pocket-loop/index.html')).toContain('src="../../images/pocket-loop/hero.jpg"');
  });

  it('marks home cards for the preview panel, but not in the built site', () => {
    const p = filledExample();
    const home = p.pages.find((d) => d.pageType === 'home')!.content!;
    const preview = renderPage(p, home, {}, { inlineCss: true, editable: true });
    expect(preview).toContain('data-pc-card="pocket-loop"');
    expect(preview).toContain('data-pc-field="card-title"');
    expect(preview).toContain('data-pc-field="card-text"');
    const built = text(buildSite(p).files, 'index.html');
    expect(built).not.toContain('data-pc-card');
    expect(built).not.toContain('data-pc-field="card-title"');
    expect(built).not.toContain('data-pc-field="card-text"');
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

describe('width layout in the built site', () => {
  const cs = (p = filledExample()) => buildSite(p).files.find((f) => f.path === 'work/pocket-loop/index.html')!.content as string;

  it('puts two half-width sections in one row of col-lg-6 columns (stacking on mobile)', () => {
    const html = cs();
    expect(html).toMatch(/<div class="row g-4 pc-row">\s*<div class="col-12 col-lg-6 pc-block pc-w-6">[\s\S]*?<h2>The problem<\/h2>[\s\S]*?<div class="col-12 col-lg-6 pc-block pc-w-6">[\s\S]*?<h2>Approach<\/h2>/);
    // the two halves share exactly one row; the next block (full) starts another
    const row = /<div class="row g-4 pc-row">([\s\S]*?)\n    <\/div>/.exec(html)![1];
    expect(row.match(/col-lg-6/g)).toHaveLength(2);
  });

  const rowsOf = (html: string) => [...html.matchAll(/<div class="row g-4 pc-row">([\s\S]*?)\n    <\/div>/g)]
    .map((m) => [...m[1].matchAll(/class="col-12 col-lg-(\d+) pc-block/g)].map((x) => Number(x[1])));

  it('puts a 1/3 block and a 2/3 block side by side', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    c.sections[1].width = 4;
    c.sections[2].width = 8;
    const html = cs(p);
    expect(html).toMatch(/<div class="row g-4 pc-row">\s*<div class="col-12 col-lg-4 pc-block pc-w-4">[\s\S]*?The problem[\s\S]*?<div class="col-12 col-lg-8 pc-block pc-w-8">[\s\S]*?Approach/);
    expect(rowsOf(html)[0]).toEqual([4, 8]);
  });

  it('ignores a leftover newRow and packs only by width', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    c.sections[1].width = 4;
    c.sections[2].width = 4;
    (c.sections[2] as { newRow?: boolean }).newRow = true;
    expect(rowsOf(cs(p))[0]).toEqual([4, 4]);
  });

  it('renders thirds in one row and keeps full blocks alone', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    c.sections[3].width = 4;
    c.sections[4].width = 4;
    c.sections[5].width = 4;
    const html = cs(p);
    expect(html.match(/col-12 col-lg-4 pc-block pc-w-4/g)!.length).toBeGreaterThanOrEqual(3);
    expect(html).toMatch(/<div class="row g-4 pc-row">\s*<div class="col-12 col-lg-4[^"]*">[\s\S]*?Made to be molded[\s\S]*?col-lg-4[\s\S]*?Outcome/);
  });

  it('wraps full blocks as col-12 col-lg-12 and never uses a width for hero images', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    c.images[0].width = 4; // hero
    const html = cs(p);
    expect(html).toContain('class="col-12 col-lg-12 pc-block pc-w-12"');
    expect(html).toMatch(/pc-hero-figure/);
    expect(html).not.toMatch(/pc-block[^"]*">[^]*pc-hero-figure/);
  });

  it('renders old saved content (no widths) as before: full text, gallery in thirds', () => {
    const p = filledExample();
    for (const d of p.pages) {
      for (const s of d.content!.sections) delete s.width;
      for (const i of d.content!.images) delete i.width;
    }
    const html = cs(p);
    expect(html).not.toContain('pc-w-6');
    expect(html).toContain('col-12 col-lg-4 pc-block pc-w-4'); // the sketches gallery image
  });

  it('renders saved content with the old width words as columns', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    (c.sections[4] as { width?: unknown }).width = 'third';
    (c.sections[5] as { width?: unknown }).width = 'half';
    const html = cs(p);
    expect(html).toContain('col-12 col-lg-4 pc-block pc-w-4');
    expect(html).toMatch(/col-lg-4 pc-block pc-w-4">\s*<div class="pc-text">\s*<h2>Made to be molded/);
    expect(html).toMatch(/col-lg-6 pc-block pc-w-6">\s*<div class="pc-text">\s*<h2>Outcome/);
    expect(html).toContain('<h2>The problem</h2>');
  });

  it('shows images attached to the intro section (About headshot)', () => {
    const about = buildSite(filledExample()).files.find((f) => f.path === 'about/index.html')!.content as string;
    expect(about).toContain('Headshot in the studio');
  });

  it('adds no editing markup to the built site', () => {
    const html = cs();
    for (const bad of ['data-pc-', 'contenteditable', 'pc-wctl']) expect(html).not.toContain(bad);
  });
});

describe('editable preview markup', () => {
  it('adds field hooks and width buttons only when asked', () => {
    const p = filledExample();
    const c = p.pages.find((x) => x.pageType === 'caseStudy')!.content!;
    const html = renderPage(p, c, {}, { inlineCss: true, editable: true });
    expect(html).toContain('data-pc-field="title"');
    expect(html).toContain('data-pc-field="body" data-pc-section="0"'); // the intro in the hero
    expect(html).toContain('data-pc-field="heading" data-pc-section="1"');
    expect(html).toContain('data-pc-field="body" data-pc-section="1"');
    expect(html).toContain('data-pc-field="fact-value" data-pc-fact="0"');
    expect(html).toContain('data-pc-block="image" data-pc-image="1"');
    expect(html).toContain('role="slider"');
    expect(html).toContain('data-pc-width');
    expect(html).toContain('aria-valuenow="6"');
    expect(html).toContain('aria-valuetext="1/2 width"');
    expect(html).toContain('>1/2</span>');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('Other (1–12 columns)');
    expect(html).not.toContain('data-pc-newrow');
    expect(html).not.toContain('New row');
    expect(html).toContain('data-pc-field="subtitle"');
    expect(html).toContain('.pc-wctl');
    expect(renderPage(p, c, {}, { inlineCss: true })).not.toContain('data-pc-');
  });
});

describe('headings and the page header', () => {
  const site = (p = filledExample()) => buildSite(p).files;
  const page = (files: OutFile[], path: string) => text(files, path);
  const h1 = (html: string) => /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)![1];
  const PAGES = ['index.html', 'about/index.html', 'work/pocket-loop/index.html', 'contact/index.html'];

  it('shows the big dark header band only on the home page', () => {
    const files = site();
    expect(page(files, 'index.html')).toContain('pc-hero');
    for (const path of PAGES.slice(1)) {
      const html = page(files, path);
      expect(html).not.toContain('pc-hero"');
      expect(html).not.toContain('bg-dark text-white');
      expect(html).toContain('pc-head');
      expect(html).toContain('navbar'); // the normal navbar is still there
    }
  });

  it('uses the headline alone as the h1 on every page type, never the site name', () => {
    const files = site();
    for (const path of PAGES) {
      const heading = h1(page(files, path));
      expect(heading).not.toContain('|');
      expect(heading).not.toContain('Reyes Product Studio');
    }
    expect(h1(page(files, 'work/pocket-loop/index.html'))).toBe('Pocket Loop: a retractable test-lead organizer');
  });

  it('puts client and project details in a smaller line under the case study headline', () => {
    const html = page(site(), 'work/pocket-loop/index.html');
    expect(html).toMatch(/<\/h1>\s*<p class="pc-subtitle[^"]*"[^>]*>Helion Tools · Product design · 2024<\/p>/);
    expect(html).toContain('<p class="pc-kicker mb-2">Case study</p>');
  });

  it('keeps the site name only in the browser tab title and the navbar brand', () => {
    for (const path of PAGES.slice(1)) {
      const html = page(site(), path);
      const withoutHead = html.replace(/<title>[^<]*<\/title>/, '').replace(/<a class="navbar-brand[^>]*>[^<]*<\/a>/, '');
      expect(withoutHead).not.toMatch(/<h[1-6][^>]*>[^<]*Reyes Product Studio/);
      expect(html).toMatch(/<title>[^<|]+ \| Reyes Product Studio<\/title>/);
    }
  });

  it('cleans an old "Headline | Client case study | Site" title on every page type', () => {
    const p = filledExample();
    for (const d of p.pages) {
      d.content!.title = `${d.content!.navLabel} story | Coupa Case Study | Reyes Product Studio`;
      delete d.content!.subtitle;
    }
    const files = site(p);
    for (const path of PAGES) {
      const html = page(files, path);
      expect(h1(html)).toMatch(/^[^|]+ story$/);
      expect(html).toMatch(/class="pc-subtitle[^"]*"[^>]*>Coupa Case Study<\/p>/);
      expect(html).toMatch(/<title>[^<|]+ story \| Reyes Product Studio<\/title>/);
    }
  });

  it('lists case studies on home by headline only', () => {
    const p = filledExample();
    p.pages.find((d) => d.pageType === 'caseStudy')!.content!.title = 'Pocket Loop | Helion | Reyes Product Studio';
    expect(page(site(p), 'index.html')).toContain('<h3 class="h5 card-title">Pocket Loop</h3>');
  });
});
