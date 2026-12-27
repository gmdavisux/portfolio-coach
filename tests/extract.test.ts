import { describe, expect, it } from 'vitest';
import { extractHandback, findFences, looksLikeReply } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { buildSite } from '../src/core/render.ts';
import { filledExample } from './helpers.ts';

const valid = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
const wrap = (obj: unknown, before = 'Sure! Here it is.', after = 'Hope that helps.') =>
  `${before}\n\n\`\`\`portfolio-page\n${JSON.stringify(obj, null, 2)}\n\`\`\`\n\n${after}`;

describe('extractHandback', () => {
  it('accepts the worked example with chatter around it', () => {
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy, { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.slug).toBe('pocket-loop');
      expect(r.page.sections).toHaveLength(6);
      expect(r.warnings).toEqual([]);
    }
  });

  it('ignores other code blocks and a pasted prompt that mentions the fence mid-line', () => {
    const reply = 'The block must start with the line: ```portfolio-page\n\n```js\nconsole.log(1)\n```\n' + wrap(valid());
    const r = extractHandback(reply);
    expect(r.ok).toBe(true);
  });

  it('uses the last block when a whole thread is pasted, and says so', () => {
    const first = { ...valid(), title: 'Old title' };
    const r = extractHandback(wrap(first) + '\n\nUser: shorter please\n\n' + wrap(valid()));
    expect(r.ok && r.page.title).toBe(valid().title);
    expect(r.warnings.join(' ')).toMatch(/using the last one/);
  });

  it('falls back to an unlabeled ```json block with a warning', () => {
    const r = extractHandback('Here:\n```json\n' + JSON.stringify(valid()) + '\n```');
    expect(r.ok).toBe(true);
    expect(r.warnings[0]).toMatch(/not labeled/);
  });

  it('falls back to a bare JSON object with no fence', () => {
    const r = extractHandback('Here you go: ' + JSON.stringify(valid()) + ' Cheers.');
    expect(r.ok).toBe(true);
    expect(r.warnings[0]).toMatch(/No fenced block/);
  });

  it('reports a missing field by name', () => {
    const obj = valid();
    delete obj.title;
    delete obj.metaDescription;
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('There is no title.');
      expect(r.errors).toContain('There is no meta description.');
    }
  });

  it('reports bad JSON with a location and a hint, without guessing', () => {
    const bad = '```portfolio-page\n{\n  "schemaVersion": 1,\n  "title": "x",\n}\n```';
    const r = extractHandback(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toMatch(/not valid JSON/);
      expect(r.errors[0]).toMatch(/trailing comma/);
    }
  });

  it('spots curly quotes', () => {
    const r = extractHandback('```portfolio-page\n{“schemaVersion”: 1}\n```');
    expect(!r.ok && r.errors[0]).toMatch(/curly quotes/);
  });

  it('says when the block was cut off', () => {
    const r = extractHandback('```portfolio-page\n{"schemaVersion": 1, "title": "x"');
    expect(!r.ok && r.errors[0]).toMatch(/cut off/);
  });

  it('says when there is no block at all (e.g. the AI asked questions)', () => {
    const r = extractHandback('Before I write this, what year was the project?');
    expect(!r.ok && r.errors[0]).toMatch(/No portfolio-page block/);
  });

  it('validates types, enums, slugs and image section indexes', () => {
    const obj = valid();
    obj.schemaVersion = 2;
    obj.pageType = 'blog';
    obj.slug = 'Pocket Loop';
    obj.includeInNav = 'yes';
    obj.images[0].sectionIndex = 99;
    obj.images[1].purpose = 'banner';
    obj.images[2].id = obj.images[3].id;
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const all = r.errors.join('\n');
      expect(all).toMatch(/schemaVersion must be the number 1/);
      expect(all).toMatch(/Page type must be one of/);
      expect(all).toMatch(/slug must be lowercase/);
      expect(all).toMatch(/includeInNav must be true or false/);
      expect(all).toMatch(/only 6 sections/);
      expect(all).not.toMatch(/purpose must be/);
      expect(all).toMatch(/Two images share the id/);
      expect(r.warnings.join('\n')).toMatch(/Used "inline" instead/);
    }
  });

  it('enforces the Home slug and page-type match and slug uniqueness', () => {
    const home = { ...valid(), pageType: 'home', slug: 'home' };
    expect(extractHandback(wrap(home)).ok).toBe(false);
    expect(extractHandback(wrap(valid()), { expectedPageType: 'about' }).ok).toBe(false);
    const r = extractHandback(wrap(valid()), { takenSlugs: ['pocket-loop'] });
    expect(!r.ok && r.errors[0]).toMatch(/already uses the slug/);
  });

  it('accepts a ChatGPT-style reply that puts a paragraph in purpose', () => {
    const obj = valid();
    obj.images[0].purpose = 'This should be the main hero photograph at the top of the case study, showing the finished product in use.';
    obj.images[1].purpose = 'A supporting photo of the van, displayed in a gallery of process images next to the Approach section.';
    const r = extractHandback(wrap(obj, 'Sure — here is the page in the requested format.', 'Let me know if you want changes.'));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.images[0].purpose).toBe('inline');
      expect(r.page.images[0].description).toBe(obj.images[0].purpose);
      expect(r.page.images[1].purpose).toBe('gallery');
      expect(r.page.images[1].description).toBe(obj.images[1].purpose);
      const w = r.warnings.join('\n');
      expect(w).toMatch(/Image 1's purpose was/);
      expect(w).toMatch(/Used "inline"/);
      expect(w).toMatch(/Image 2's purpose was/);
      expect(w).toMatch(/Used "gallery"/);
      expect(w).toMatch(/kept the original text in "description"/);
    }
  });

  it('trims and lowercases an exact purpose, without a warning; an old hero becomes inline full width at the top', () => {
    const obj = valid();
    obj.images[0].purpose = '  INLINE  ';
    obj.images[2].purpose = '  HERO  ';
    obj.images[2].width = 4;
    obj.images[2].sectionIndex = 3;
    obj.images[1].purpose = 'Gallery';
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.images[0].purpose).toBe('inline');
      expect(r.page.images[1].purpose).toBe('gallery');
      expect(r.page.images[0].description).toBeUndefined();
      expect(r.page.images[2]).toMatchObject({ purpose: 'inline', width: 12, sectionIndex: 0 });
      expect(r.warnings.join('\n')).toMatch(/Image 3's purpose was "\s*HERO\s*"/);
    }
  });

  it('defaults purpose to inline when no enum word is present, and keeps the paragraph', () => {
    const obj = valid();
    obj.images[0].purpose = 'A wide shot of the product on a bench.';
    obj.images[1].purpose = 'Detail of the living hinge.';
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.images[0].purpose).toBe('inline');
      expect(r.page.images[1].purpose).toBe('inline');
      expect(r.page.images[0].description).toBe('A wide shot of the product on a bench.');
      expect(r.page.images[1].description).toBe('Detail of the living hinge.');
      expect(r.warnings.join('\n')).toMatch(/Used "inline"/);
    }
  });

  it('keeps an existing description and appends the original purpose paragraph', () => {
    const obj = valid();
    obj.images[0].purpose = 'hero image of the finished part on a job site';
    obj.images[0].description = 'Already noted.';
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.images[0].purpose).toBe('inline');
      expect(r.page.images[0].description).toBe('Already noted.\nhero image of the finished part on a job site');
    }
  });

  it('coerces informal page types like "Case Study" and "About / Services"', () => {
    const cs = { ...valid(), pageType: 'Case Study' };
    const r = extractHandback(wrap(cs), { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.page.pageType).toBe('caseStudy');
    expect(r.warnings.join('\n')).toMatch(/Page type was "Case Study"; used "caseStudy"/);

    const about = { ...valid(), pageType: 'About / Services', slug: 'about', images: [] };
    const a = extractHandback(wrap(about), { expectedPageType: 'about' });
    expect(a.ok).toBe(true);
    if (a.ok) expect(a.page.pageType).toBe('about');
  });

  it('still rejects a page type that cannot be inferred', () => {
    const r = extractHandback(wrap({ ...valid(), pageType: 'blog' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch(/Page type must be one of/);
  });

  it('reads outline: false, treats a missing outline as on, and renders that image without a border', () => {
    const obj = valid();
    obj.images[0].outline = true;
    obj.images[1].outline = false;
    obj.images[2].outline = 'off';
    obj.images[3].outline = 'sometimes';
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.page.images[0].outline).toBeUndefined();
    expect(r.page.images[1].outline).toBe(false);
    expect(r.page.images[2].outline).toBe(false);
    expect(r.page.images[3].outline).toBeUndefined();
    expect(r.page.images[4].outline).toBeUndefined();
    expect(r.warnings.join('\n')).toMatch(/Image 4's outline was "sometimes"; it should be true or false\. Left the outline on/);
    expect(r.warnings.join('\n')).not.toMatch(/unknown field\(s\) outline/);

    const project = filledExample();
    project.pages.find((d) => d.pageType === 'caseStudy')!.content = r.page;
    const html = buildSite(project).files.find((f) => f.path === 'work/pocket-loop/index.html')!.content as string;
    const shot = (cls: string, text: string) =>
      new RegExp(`<div class="${cls}" role="img"[^>]*><span class="pc-placeholder-tag">Image needed</span><span>${text}`);
    expect(html).toMatch(shot('pc-placeholder pc-img-outline', 'The production Pocket Loop clipped to a tool bag'));
    expect(html).toMatch(shot('pc-placeholder', 'A research photo of how an electrician packs a van'));
    expect(html).toMatch(shot('pc-placeholder', 'One page of sketches comparing the reel'));
    expect(html).toMatch(shot('pc-placeholder pc-img-outline', 'The 3D-printed prototype on a tool bag'));
  });

  it('warns (not fails) about unknown fields, raw HTML and a missing outcome section', () => {
    const obj = valid();
    obj.extra = true;
    obj.sections = obj.sections.slice(0, 2);
    obj.images = [];
    obj.sections[1].body += ' <b>bold</b>';
    const r = extractHandback(wrap(obj));
    expect(r.ok).toBe(true);
    const w = r.warnings.join('\n');
    expect(w).toMatch(/unknown field\(s\): extra/);
    expect(w).toMatch(/raw HTML/);
    expect(w).toMatch(/no outcome section/);
    if (r.ok) expect('extra' in r.page).toBe(false);
  });
});

describe('findFences', () => {
  it('handles ~~~ fences and longer backtick fences', () => {
    const f = findFences('~~~portfolio-page\n{}\n~~~\n````\na\n```\nb\n````');
    expect(f.map((x) => x.lang)).toEqual(['portfolio-page', '']);
    expect(f[1].body).toBe('a\n```\nb');
  });
});

describe('looksLikeReply', () => {
  it('accepts a labeled portfolio-page block, with chatter around it', () => {
    expect(looksLikeReply('Here you go:\n```portfolio-page\n{}\n```')).toBe(true);
    expect(looksLikeReply('~~~portfolio-page\n{}\n~~~')).toBe(true);
  });
  it('accepts a bare JSON object with schemaVersion, as the checker does', () => {
    expect(looksLikeReply('{"schemaVersion": 1, "pageType": "home"}')).toBe(true);
  });
  it('rejects plain chat text with no block', () => {
    expect(looksLikeReply('Sure! What tone would you like?')).toBe(false);
    expect(looksLikeReply('')).toBe(false);
    expect(looksLikeReply('the portfolio-page block goes here')).toBe(false);
  });
});
