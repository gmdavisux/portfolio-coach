import { describe, expect, it } from 'vitest';
import { pageFromAnswers } from '../src/core/animal.ts';
import { isMetricLine, looksLikeHeading, pageFromSource, parseTextChunks } from '../src/core/source.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { EXAMPLE_ANSWERS } from '../src/core/example.ts';
import type { PageDraft } from '../src/core/types.ts';

const draft = (over: Partial<PageDraft> = {}): PageDraft => ({
  id: 'cs1', pageType: 'caseStudy', answers: { ...EXAMPLE_ANSWERS.caseStudy }, ...over,
});

describe('Animal parser rules', () => {
  it('blank lines split paragraphs, short standalone lines head them', () => {
    const chunks = parseTextChunks('First paragraph here.\n\nWhat we learned\nCrews wanted one motion, not three.\n\nSecond paragraph.');
    expect(chunks).toEqual([
      { heading: null, body: 'First paragraph here.' },
      { heading: 'What we learned', body: 'Crews wanted one motion, not three.' },
      { heading: null, body: 'Second paragraph.' },
    ]);
  });

  it('honors markdown headings, lists, bold, italic, and links', () => {
    const chunks = parseTextChunks('## Approach\nWe tried **three** directions and *one* won. See [the notes](https://example.com/notes).\n\n- Reel\n- Comb\n- Flat caddy');
    expect(chunks[0].heading).toBe('Approach');
    expect(chunks[0].body).toContain('**three**');
    expect(chunks[0].body).toContain('[the notes](https://example.com/notes)');
    expect(chunks[1].body).toBe('- Reel\n- Comb\n- Flat caddy');
  });

  it('label lines head their text and bare addresses become links', () => {
    const chunks = parseTextChunks('Outcome: It shipped in 2024.\n\nWrite to dana@example.com or see www.example.com/work.');
    expect(chunks[0]).toEqual({ heading: 'Outcome', body: 'It shipped in 2024.' });
    expect(chunks[1].body).toContain('[dana@example.com](mailto:dana@example.com)');
    expect(chunks[1].body).toContain('[www.example.com/work](https://www.example.com/work)');
  });

  it('metric lines promote to a lead Results block', () => {
    expect(isMetricLine('Adoption rose 42% in three months')).toBe(true);
    expect(isMetricLine('Crews saved ten minutes a day')).toBe(false); // no digit, stays prose
    expect(isMetricLine('Saved 10 minutes a day')).toBe(true);
    const chunks = parseTextChunks('It went into production.\n\nAdoption rose 42% in three months');
    expect(chunks[1]).toEqual({ heading: 'Results', body: 'Adoption rose 42% in three months', bodyStyle: 'lead' });
  });

  it('a lone short answer stays body text, not a heading over nothing', () => {
    expect(looksLikeHeading('Tool makers')).toBe(true);
    expect(parseTextChunks('Tool makers')).toEqual([{ heading: null, body: 'Tool makers' }]);
  });

  it('list-like answers split commas into a list, prose does not', () => {
    const chunks = parseTextChunks('research with users, concept sketches, CAD, vendor-ready files', { listLike: true });
    expect(chunks[0].body).toBe('- research with users\n- concept sketches\n- CAD\n- vendor-ready files');
    const prose = parseTextChunks('I design tools, mostly for electricians. It is good work.', { listLike: true });
    expect(prose[0].body).toContain('I design tools, mostly for electricians.');
  });
});

describe('pageFromAnswers mapping', () => {
  it('case study: title, subtitle, role intro, headed sections, image slots, private excluded', () => {
    const page = pageFromAnswers(draft());
    expect(page.title).toBe('Pocket Loop');
    expect(page.slug).toBe('pocket-loop');
    expect(page.subtitle).toContain('Helion Tools');
    expect(page.subtitle).toContain('2024, about 14 weeks');
    expect(page.sections[0].heading).toBeNull();
    expect(page.sections[0].body).toContain('Lead industrial designer');
    const headings = page.sections.map((s) => s.heading);
    expect(headings).toContain('The problem');
    expect(headings).toContain('Constraints');
    expect(headings).toContain('Research');
    expect(headings).toContain('Concepts and sketches');
    expect(headings).toContain('CAD and prototyping');
    expect(headings).toContain('Manufacturing and DFM');
    expect(headings).toContain('Outcome');
    const all = JSON.stringify(page);
    expect(all).not.toContain('cost sheet'); // must-stay-private never publishes
    expect(page.images.length).toBeGreaterThanOrEqual(4);
    expect(page.images[0].id).toBe('hero');
    expect(page.images[0].sectionIndex).toBe(0);
    expect(page.sections.every((s) => s.id?.startsWith('animal-'))).toBe(true);
  });

  it('home: value line headlines, subhead subtitles, clients list, hero slot', () => {
    const page = pageFromAnswers(draft({ pageType: 'home', answers: { ...EXAMPLE_ANSWERS.home } }));
    expect(page.title).toContain('I help small hardware companies');
    expect(page.subtitle).toBe(EXAMPLE_ANSWERS.home.subhead);
    expect(page.slug).toBe('index');
    expect(page.includeInNav).toBe(false);
    const clients = page.sections.find((s) => s.heading === 'Clients wanted');
    expect(clients?.body).toContain('- Tool makers');
    expect(page.images[0]?.id).toBe('hero');
  });

  it('about and contact map their fields, email and links become links', () => {
    const about = pageFromAnswers(draft({ pageType: 'about', answers: { ...EXAMPLE_ANSWERS.about } }));
    expect(about.subtitle).toContain('Syracuse University');
    expect(about.sections[0].body).toContain('independent industrial designer');
    expect(about.sections.find((s) => s.heading === 'Services')?.body).toContain('- research with users');
    expect(about.sections.find((s) => s.heading === 'Tools')?.body).toContain('- SolidWorks');
    expect(about.images[0]?.id).toBe('headshot');

    const contact = pageFromAnswers(draft({ pageType: 'contact', answers: { ...EXAMPLE_ANSWERS.contact } }));
    expect(contact.title).toBe('Contact');
    expect(contact.subtitle).toBe('Rochester, New York');
    expect(contact.sections[0].body).toContain('one-hour call');
    expect(JSON.stringify(contact)).toContain('[hello@example.com](mailto:hello@example.com)');
    expect(JSON.stringify(contact)).toContain('[https://www.linkedin.com/in/example](https://www.linkedin.com/in/example)');
  });

  it('markdown inside an answer structures that section', () => {
    const page = pageFromAnswers(draft({
      answers: {
        ...EXAMPLE_ANSWERS.caseStudy,
        problem: 'Leads knotted between calls.\n\n### Why it mattered\nCrews lost **ten minutes** a day.\n\n- Nicked leads\n- Slow starts',
        results: 'Adoption rose 42% in three months',
      },
    }));
    const why = page.sections.find((s) => s.heading === 'Why it mattered');
    expect(why?.headingLevel).toBe(3);
    expect(why?.body).toContain('**ten minutes**');
    expect(page.sections.some((s) => s.body.includes('- Nicked leads'))).toBe(true);
    const results = page.sections.find((s) => s.heading === 'Results');
    expect(results?.bodyStyle).toBe('lead');
  });

  it('rerun merges: hand edits stay, changed answers land, conflicts named', () => {
    const first = pageFromAnswers(draft());
    const edited = structuredClone(first);
    const problemIndex = edited.sections.findIndex((s) => s.heading === 'The problem');
    edited.sections[problemIndex].body = 'My own words about the problem.';
    const changed = draft({
      answers: {
        ...EXAMPLE_ANSWERS.caseStudy,
        problem: 'A completely new problem statement.',
        outcome: 'It shipped and crews adopted it in a month.',
      },
    });
    const m = mergeRevision(edited, pageFromAnswers(changed), [`sections.${problemIndex}.body`]);
    expect(m.page.sections[problemIndex].body).toBe('My own words about the problem.');
    expect(m.conflicts).toHaveLength(1);
    expect(m.conflicts[0].label).toContain('The problem');
    expect(m.conflicts[0].ai).toContain('completely new problem');
    expect(m.page.sections.find((s) => s.heading === 'Outcome')?.body).toContain('adopted it in a month');
  });

  it('markdown heading after the headline sentence keeps its body', () => {
    const page = pageFromAnswers(draft({
      pageType: 'home',
      answers: {
        name: 'Dana Reyes',
        whatWho: 'I help hardware companies ship.\n\n## How I work\nOne product at a time.',
      },
    }));
    const how = page.sections.find((s) => s.heading === 'How I work');
    expect(how?.body).toBe('One product at a time.');
  });

  it('sparse answers with blank optionals still build every page type', () => {
    for (const pageType of ['home', 'about', 'caseStudy', 'contact'] as const) {
      const page = pageFromAnswers(draft({ pageType, answers: {} }));
      expect(page.sections.length).toBeGreaterThan(0);
      expect(page.title).toBeTruthy();
    }
  });

  it('slug avoids collisions and steering never publishes', () => {
    const page = pageFromAnswers(draft({
      answers: { ...EXAMPLE_ANSWERS.caseStudy, steering: 'Emphasize the return on investment.' },
    }), { takenSlugs: ['pocket-loop'] });
    expect(page.slug).toBe('pocket-loop-2');
    expect(JSON.stringify(page)).not.toContain('return on investment');
  });
});

describe('pageFromSource with the shared parser', () => {
  it('markdown title, headings, lists, and deterministic ids', () => {
    const page = pageFromSource(draft({
      startPath: 'paste',
      sourceText: '# Pocket Loop\n\nLeads knotted in a loose pouch.\n\n## Outcome\n- Stopped knotting\n- Saved 10 minutes a day',
    }));
    expect(page.title).toBe('Pocket Loop');
    expect(page.sections[0].body).toContain('loose pouch');
    expect(page.sections.find((s) => s.heading === 'Outcome')?.body).toContain('- Stopped knotting');
    expect(page.sections.every((s) => s.id)).toBe(true);
  });
});
