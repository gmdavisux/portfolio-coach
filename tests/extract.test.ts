import { describe, expect, it } from 'vitest';
import { extractHandback, findFences } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';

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
      expect(all).toMatch(/purpose must be hero, inline, or gallery/);
      expect(all).toMatch(/Two images share the id/);
    }
  });

  it('enforces the Home slug and page-type match and slug uniqueness', () => {
    const home = { ...valid(), pageType: 'home', slug: 'home' };
    expect(extractHandback(wrap(home)).ok).toBe(false);
    expect(extractHandback(wrap(valid()), { expectedPageType: 'about' }).ok).toBe(false);
    const r = extractHandback(wrap(valid()), { takenSlugs: ['pocket-loop'] });
    expect(!r.ok && r.errors[0]).toMatch(/already uses the slug/);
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
