import { describe, expect, it } from 'vitest';
import { splitTitle } from '../src/core/titles.ts';
import { extractHandback } from '../src/core/extract.ts';
import { EXAMPLE_REPLIES } from '../src/core/example.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { packRows, pageBlocks } from '../src/core/blocks.ts';
import { addEdited, changedPaths, displayValue, fieldLabel, getPath, mergeRevision, releaseEditedField, takeAi } from '../src/core/merge.ts';
import { setBlockWidth, setImageField, setImageOutline, setPageField, setSectionField } from '../src/core/edit.ts';
import { buildPrompt, buildRevisePrompt, changedAnswers } from '../src/core/prompt.ts';
import { filledExample } from './helpers.ts';
import type { PortfolioPageV1 } from '../src/core/types.ts';

const csDraft = (p = filledExample()) => p.pages.find((d) => d.pageType === 'caseStudy')!;
const raw = () => JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
const wrap = (o: unknown) => '```portfolio-page\n' + JSON.stringify(o) + '\n```';

describe('titles', () => {
  const names = ['Testfolio', 'Gary Davis'];
  it('splits "Headline | details | Site" into a headline and details, dropping the site name', () => {
    expect(splitTitle('Replenishing Suppliers | Coupa Case Study | Testfolio', names))
      .toEqual({ headline: 'Replenishing Suppliers', extra: ['Coupa Case Study'] });
    expect(splitTitle('Replenishing Suppliers - Testfolio', names)).toEqual({ headline: 'Replenishing Suppliers', extra: [] });
    expect(splitTitle('Testfolio | About', names)).toEqual({ headline: 'About', extra: [] });
    expect(splitTitle('Pocket Loop: a test-lead organizer', names)).toEqual({ headline: 'Pocket Loop: a test-lead organizer', extra: [] });
    expect(splitTitle('Self-serve - Order intake', names).headline).toBe('Self-serve - Order intake'); // not a site name
  });
  it('moves extra title parts into the subtitle when checking a reply, with a plain warning', () => {
    const o = raw();
    o.title = 'Pocket Loop | Helion Tools case study | Reyes Product Studio';
    delete o.subtitle;
    const r = extractHandback(wrap(o), { siteNames: ['Reyes Product Studio', 'Dana Reyes'] });
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.title).toBe('Pocket Loop');
    expect(r.page.subtitle).toBe('Helion Tools case study');
    expect(r.warnings.join('\n')).toMatch(/heading now shows just "Pocket Loop", with "Helion Tools case study" in smaller text/);
  });
  it('keeps a subtitle the AI wrote and accepts it as a known field', () => {
    const r = extractHandback(EXAMPLE_REPLIES.caseStudy);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.page.subtitle).toBe('Helion Tools · Product design · 2024');
    expect(r.warnings).toEqual([]);
  });
});

describe('migrating saved projects', () => {
  it('turns old width words into columns, splits old titles, and records accepted answers', () => {
    const p = filledExample();
    const cs = csDraft(p);
    (cs.content!.sections[1] as { width?: unknown }).width = 'half';
    (cs.content!.images[2] as { width?: unknown }).width = 'third';
    cs.content!.title = 'Pocket Loop | Helion case study | Reyes Product Studio';
    delete cs.content!.subtitle;
    const m = migrateProject(p);
    const c = csDraft(m).content!;
    expect(c.sections[1].width).toBe(6);
    expect(c.images[2].width).toBe(4);
    expect(c.images[0].outline).toBeUndefined();
    cs.content!.images[0].outline = true;
    cs.content!.images[1].outline = false;
    const again = migrateProject(p);
    expect(csDraft(again).content!.images[0].outline).toBeUndefined();
    expect(csDraft(again).content!.images[1].outline).toBe(false);
    expect(c.title).toBe('Pocket Loop');
    expect(c.subtitle).toBe('Helion case study');
    expect(csDraft(m).acceptedAnswers).toEqual(cs.answers);
    expect(migrateProject(m)).toEqual(m); // safe to run again
    expect(cs.content!.sections[1].width).toBe('half'); // input untouched
  });

  it('drops saved newRow flags and their hand-edit paths, and does not force a row break', () => {
    const p = filledExample();
    const cs = csDraft(p);
    cs.content!.sections[1].width = 6;
    cs.content!.sections[2].width = 6;
    (cs.content!.sections[2] as { newRow?: boolean }).newRow = true;
    (cs.content!.images[1] as { newRow?: boolean }).newRow = true;
    cs.editedFields = ['sections.2.newRow', 'sections.2.body', `images.${cs.content!.images[1].id}.newRow`, 'title'];
    cs.conflicts = [{ path: 'sections.2.newRow', label: 'row break', mine: true, ai: undefined }];
    const m = migrateProject(p);
    const d = csDraft(m);
    const c = d.content!;
    expect(c.sections.every((s) => !('newRow' in s))).toBe(true);
    expect(c.images.every((im) => !('newRow' in im))).toBe(true);
    expect(d.editedFields).toEqual(['sections.2.body', 'title']);
    expect(d.conflicts).toEqual([]);
    expect((cs.content!.sections[2] as { newRow?: boolean }).newRow).toBe(true); // input untouched
    const row = packRows(pageBlocks(c)).find((r) => r.some((b) => b.kind === 'text' && b.sectionIndex === 1));
    expect(row?.some((b) => b.kind === 'text' && b.sectionIndex === 2)).toBe(true);
  });
});

describe('edit tracking', () => {
  it('names each changed field by a stable path', () => {
    const p = csDraft().content!;
    let q = setPageField(p, 'title', 'New headline').page;
    q = setSectionField(q, 2, 'body', 'Rewritten.').page;
    q = setImageField(q, 1, 'alt', 'New alt').page;
    q = setBlockWidth(q, { kind: 'text', sectionIndex: 3 }, 4).page;
    q = setPageField(q, 'subtitle', 'Helion').page;
    expect(changedPaths(p, q).sort()).toEqual([
      `images.${p.images[1].id}.alt`, 'sections.2.body', 'sections.3.width', 'subtitle', 'title',
    ].sort());
    expect(changedPaths(p, p)).toEqual([]);
    expect(addEdited(['title'], ['sections.2.body', 'title'])).toEqual(['sections.2.body', 'title']);
  });
  it('labels fields in plain language', () => {
    const p = csDraft().content!;
    expect(fieldLabel(p, 'title')).toBe('Headline');
    expect(fieldLabel(p, 'sections.0.body')).toBe('Intro text');
    expect(fieldLabel(p, 'sections.2.body')).toBe('"Approach" text');
    expect(fieldLabel(p, 'images.hero.alt')).toBe('Image "hero" alt text');
    expect(fieldLabel(p, 'images.hero.outline')).toBe('Image "hero" outline');
    expect(displayValue('images.hero.outline', false)).toBe('Off');
    expect(displayValue('images.hero.outline', undefined)).toBe('On');
    expect(displayValue('sections.2.width', 8)).toBe('2/3 width');
    expect(displayValue('sections.2.width', undefined)).toBe('Full width');
    expect(displayValue('title', '')).toBe('');
  });
});

describe('merging a revised reply', () => {
  const base = () => csDraft().content!;
  const revised = (p: PortfolioPageV1) => {
    const ai = structuredClone(p);
    ai.title = 'Pocket Loop, revised by AI';
    ai.sections[2].body = 'AI rewrote the approach.';
    ai.sections[5].body = 'AI rewrote the outcome.';
    ai.metaDescription = 'AI description.';
    return ai;
  };

  it('takes the AI\'s new values where nothing was edited by hand', () => {
    const m = mergeRevision(base(), revised(base()), []);
    expect(m.page.title).toBe('Pocket Loop, revised by AI');
    expect(m.conflicts).toEqual([]);
  });

  it('keeps hand edits and reports where the AI wanted something else', () => {
    const mine = setSectionField(setPageField(base(), 'title', 'My headline').page, 5, 'body', 'My outcome.').page;
    const edited = ['title', 'sections.5.body', 'sections.1.body'];
    const m = mergeRevision(mine, revised(base()), edited);
    expect(m.page.title).toBe('My headline');
    expect(m.page.sections[5].body).toBe('My outcome.');
    expect(m.page.sections[2].body).toBe('AI rewrote the approach.'); // not edited: AI wins
    expect(m.page.metaDescription).toBe('AI description.');
    expect(m.conflicts.map((c) => [c.path, c.mine, c.ai])).toEqual([
      ['sections.5.body', 'My outcome.', 'AI rewrote the outcome.'],
      ['title', 'My headline', 'Pocket Loop, revised by AI'],
    ]);
    // sections.1.body was edited but the AI left it unchanged: kept, no conflict
    expect(m.edited).toEqual(['sections.1.body', 'sections.5.body', 'title']);
  });

  it('lets the user take the AI\'s value for one field', () => {
    const mine = setPageField(base(), 'title', 'My headline').page;
    const m = mergeRevision(mine, revised(base()), ['title']);
    const t = takeAi(m.page, m.edited, m.conflicts[0]);
    expect(t.page.title).toBe('Pocket Loop, revised by AI');
    expect(t.edited).toEqual([]);
  });

  it('keeps image edits by id even if the AI reorders images, and reports edits it cannot keep', () => {
    const p = base();
    const id = p.images[1].id;
    const mine = setImageField(p, 1, 'alt', 'My alt').page;
    const ai = structuredClone(p);
    ai.images.reverse();
    ai.sections.pop();
    const m = mergeRevision(setSectionField(mine, 5, 'body', 'Mine').page, ai, [`images.${id}.alt`, 'sections.5.body']);
    expect(m.page.images.find((x) => x.id === id)!.alt).toBe('My alt');
    expect(m.dropped.map((d) => d.path)).toEqual(['sections.5.body']);
    expect(getPath(m.page, 'sections.5.body')).toBeUndefined();
  });

  it('keeps a hand-set outline when a revised reply leaves it out', () => {
    const p = base();
    const id = p.images[1].id;
    const mine = setImageOutline(p, 1, false).page;
    const ai = structuredClone(p);
    ai.title = 'AI title';
    const m = mergeRevision(mine, ai, [`images.${id}.outline`]);
    expect(m.page.images.find((x) => x.id === id)!.outline).toBe(false);
    expect(m.page.title).toBe('AI title');
    expect(m.conflicts.map((c) => c.path)).toEqual([`images.${id}.outline`]);
    expect(m.edited).toEqual([`images.${id}.outline`]);
    const agreed = structuredClone(ai);
    const kept = agreed.images.find((x) => x.id === id)!;
    kept.outline = false;
    const quiet = mergeRevision(mine, agreed, [`images.${id}.outline`]);
    expect(quiet.conflicts).toEqual([]);
    expect(quiet.page.images.find((x) => x.id === id)!.outline).toBe(false);
  });

  it('keeps a hand-set width', () => {
    const p = base();
    const mine = setBlockWidth(p, { kind: 'text', sectionIndex: 3 }, 4).page;
    const ai = structuredClone(p);
    ai.sections[3].width = 6;
    const m = mergeRevision(mine, ai, ['sections.3.width']);
    expect(m.page.sections[3].width).toBe(4);
    expect('newRow' in m.page.sections[3]).toBe(false);
  });
});

describe('revise prompt', () => {
  it('includes the current page with hand edits, the edited fields, changed answers and guidance', () => {
    const p = filledExample();
    const d = csDraft(p);
    d.answers = { ...d.answers, steering: 'Make the intro shorter.' };
    d.acceptedAnswers = { ...d.answers };
    d.content = setPageField(d.content!, 'title', 'Pocket Loop: my own headline').page;
    d.editedFields = ['title'];
    d.answers = { ...d.answers, outcome: 'Shipped to 2,000 contractors.' };
    const out = buildRevisePrompt(d, p);
    expect(out).toContain('"title": "Pocket Loop: my own headline"');
    expect(out).toMatch(/```json\n\{\n  "schemaVersion": 1/);
    expect(out).toMatch(/Fields the person edited by hand:\n- Headline \(title\)\nKeep these exactly as they are unless a changed answer/);
    expect(out).toMatch(/- Outcome\n  Was: .+\n  Now: Shipped to 2,000 contractors\./);
    // The steering note rides in the answers block, once; there is no separate notes section.
    expect(out).toContain('Guidance for the AI (emphasize, include, or avoid; do not publish) (optional): Make the intro shorter.');
    expect(out.split('Make the intro shorter.')).toHaveLength(2);
    expect(out).not.toContain('Instructions from the person');
    expect(out).toContain('Return the full page (every field, not just the changes) in the same\n  format: exactly one ```portfolio-page block');
    expect(out).toContain("Keep each image's \"id\" the same");
    expect(out).toContain('Site name: Reyes Product Studio');
    expect(changedAnswers(d)).toHaveLength(1);
  });
  it('counts a steering change as a changed answer', () => {
    const p = filledExample();
    const d = csDraft(p);
    d.acceptedAnswers = { ...d.answers };
    d.answers = { ...d.answers, steering: 'Emphasize the return on investment.' };
    const changes = changedAnswers(d);
    expect(changes).toHaveLength(1);
    expect(changes[0][0]).toContain('Guidance for the AI');
    expect(changes[0][2]).toBe('Emphasize the return on investment.');
    const out = buildRevisePrompt(d, p);
    expect(out).toContain('Now: Emphasize the return on investment.');
  });
  it('says so when nothing changed', () => {
    const p = filledExample();
    const d = csDraft(p);
    d.acceptedAnswers = { ...d.answers };
    const out = buildRevisePrompt(d, p);
    expect(out).toContain('Fields the person edited by hand:\n- None.');
    expect(out).toContain('Answers that changed since this version:\n- None.');
  });
  it('asks for a headline-only title and explains column widths in the main prompt', () => {
    const out = buildPrompt(csDraft(), filledExample());
    expect(out).toMatch(/"title" is the page headline only\. Do not put the site name/);
    expect(out).toContain('"subtitle"');
    expect(out).toMatch(/a whole number of columns from 1 to\s+12/);
    expect(out).not.toMatch(/newRow/);
  });
});

describe('un-editing a hand-edited field', () => {
  it('restores the exact AI original for top fields and releases protection', () => {
    const original = csDraft().content!;
    const mine = structuredClone(original);
    mine.title = 'My headline';
    mine.metaDescription = 'My card text';
    const r = releaseEditedField(mine, ['metaDescription', 'title'], 'title', original);
    expect(r.page.title).toBe(original.title);
    expect(r.edited).toEqual(['metaDescription']);
    expect(r.matched).toBe(true);
    expect(r.restored).toBe(true);
  });
  it('matches a moved section by id, and a fact by its label', () => {
    const original = csDraft().content!;
    const mine = structuredClone(original);
    const moved = mine.sections.splice(2, 1)[0];
    moved.body = 'Rewritten by hand.';
    mine.sections.push(moved);
    const at = mine.sections.length - 1;
    const r = releaseEditedField(mine, [`sections.${at}.body`], `sections.${at}.body`, original);
    expect(r.page.sections[at].body).toBe(original.sections[2].body);
    const factMine = structuredClone(original);
    factMine.facts[0].value = 'Hand value';
    const f = releaseEditedField(factMine, ['facts.0.value'], 'facts.0.value', original);
    expect(f.page.facts[0].value).toBe(original.facts[0].value);
  });
  it('is release-only with no original, an absent field, or a hand-added fact', () => {
    const original = csDraft().content!;
    const mine = structuredClone(original);
    mine.title = 'Mine';
    const noOrig = releaseEditedField(mine, ['title'], 'title', null);
    expect(noOrig.page.title).toBe('Mine');
    expect(noOrig.edited).toEqual([]);
    expect(noOrig.matched).toBe(false);
    mine.facts.push({ label: 'Mine', value: 'Hand added', handAdded: true });
    const at = mine.facts.length - 1;
    const hand = releaseEditedField(mine, [`facts.${at}.value`], `facts.${at}.value`, original);
    expect(hand.page.facts[at].value).toBe('Hand added');
    expect(hand.matched).toBe(false);
  });
});
