// Builds the copy-and-paste prompt from the Notion plan's v0 template.
import { pageTypeLabel, presentAsOf, questionsFor, workTypeOf } from './questions.ts';
import type { PageDraft, PresentAs, Removal, SiteProject } from './types.ts';
import { fieldLabel } from './merge.ts';
import { pagePath } from './paths.ts';
import { fromSource } from './source.ts';

export const MAX_CLARIFYING_QUESTIONS = 3;
export const NOT_PROVIDED = 'Not provided.';

const AUDIENCE: Record<PresentAs, string> = {
  consultant: `The audience is prospective clients, not hiring managers, unless the
answers say otherwise. Speak to someone deciding whether to hire this
person for a project: services, engagement outcomes, and how to start.`,
  employee: `The audience is hiring managers, not prospective clients, unless the
answers say otherwise. Speak to someone deciding whether to interview
this person for a role: fit for the team, impact in past roles, and
what they would bring to the next one.`,
  either: `The person is open to employment or consulting. Write so both a
hiring manager and a prospective client feel spoken to. This neutrality
must be deliberate, not vague: avoid language that commits to either
arrangement, such as "clients," "your team," "engagements," or "the
role." Lead with the work, the problems solved, and the results, and
let the reader imagine the arrangement.`,
};

const CTA: Record<PresentAs, string> = {
  consultant: 'Calls to action invite starting a project or a conversation about one.',
  employee: 'Calls to action invite a conversation about a role or an interview.',
  either: 'Calls to action stay neutral: getting in touch, starting a conversation. Never "hire me for your project" and never "consider me for your team."',
};

function intro(project: SiteProject): string {
  const presentAs = presentAsOf(project);
  const work = workTypeOf(project);
  return `${work ? `You are writing website copy for this kind of work: ${work}.` : 'You are writing website copy for a portfolio site.'}
${AUDIENCE[presentAs]}
${CTA[presentAs]}

Tone: plain, specific, and confident. Short sentences. Lead with the
problem and the result. Use the person's own words where they are
already clear. Do not sound like a brochure. Do not use filler words
such as "passionate," "innovative," or "cutting-edge" unless they
appeared in the answers.

Facts: Use only the answers below. Never invent names, clients, dates,
awards, tools, materials, or numbers. If something needed for a strong
line is missing, do not guess. Put it in "openQuestions" or
"assumptions," and write the copy so it still works without the missing
fact. If a number was not in the answers, do not add one.

Story: The strongest trait to showcase is uncovering or reframing the
problem: finding the need behind the need, and solving the right
problem. When the answers describe what the real problem turned out to
be, make that discovery the turning point of the story: the problem as
first stated, what was uncovered, the reframed problem, then the
solution. Feature measurable results early, in the opening lines, not
buried at the end, and weave them into the story where they prove the
point. Do not add a row of key facts (Role, Year, Client, metrics) as
small labeled blocks under the headline. Details like role, year, and
client belong in the subtitle or the opening lines. Only use numbers
that appear in the answers.`;
}

const CLARIFY = `You may ask up to {{maxClarifyingQuestions}} clarifying questions first,
in ordinary language, if and only if an answer is ambiguous or a
required fact for honest copy is missing. Do not ask questions you can
leave as openQuestions in the final block. After those questions are
answered, or if you do not need any, output the page.`;

/** Output and copy rules shared by the first prompt and the revise prompt. */
export const OUTPUT_RULES = `Final output rules:
- Your final response must include exactly one fenced JSON code block
  and no other JSON code blocks.
- The block must start with the line: \`\`\`portfolio-page
- Then a single JSON object that matches schemaVersion 1, described
  below.
- Then the closing fence: \`\`\`
- You may write a short sentence before or after the block. The JSON
  object itself must be valid JSON (double quotes, no comments, no
  trailing commas).
- Body text may use only this Markdown: paragraphs, **bold**,
  *italic*, [links](url), and bullet or numbered lists. No headings
  inside body (use the "heading" field). No images inside body (use
  the "images" array). No raw HTML. Colored words are written
  {color:#b02a37}like this{/color}; keep any color marks already in
  the text, and do not add new ones unless asked.
- Suggest images in the "images" array, based on what the person said
  they have and on what would help the story. If they listed a shot,
  include it. If a useful shot is missing, still add a placeholder and
  say so in suggestedShot. Do not claim they have an image they did not
  list.
- For each image, "purpose" must be exactly one of these two short
  strings and nothing else: "inline" or "gallery". Never put a
  sentence or paragraph in "purpose". Put any description of the shot
  in "description" (or in "alt" / "suggestedShot").
- "pageType" must be exactly one of: "home", "about", "caseStudy",
  "contact" (those spellings; not "Case Study" or "About / Services").
- "title" is the page headline only. Do not put the site name, the
  person's name, the client, or "Case study" in it, and do not use
  "|" in it. Put a short detail line (for example client, project type,
  year) in the optional "subtitle" field instead. The site name is added
  to the browser tab automatically.
- For a case study, "title" and "navLabel" must both be exactly the
  project name from the answers, with nothing added, and "slug" must be
  that name in lowercase kebab-case. Do not add a descriptive phrase to
  the title; the description belongs in the body and "metaDescription".
- For Home, do not include a section listing case studies or selected
  work, and do not name the existing case studies as a list. The site
  adds the work list automatically below the Home copy; a list in the
  copy would show every case study twice.`;

export const SCHEMA_TEXT = `Schema reminder (your JSON must include these keys):
schemaVersion (number, must be 1),
pageType (exactly one of: "home", "about", "caseStudy", "contact"),
slug (lowercase kebab-case; use "index" for Home),
title (the headline alone), metaDescription, navLabel,
subtitle (optional: one short line shown smaller under the headline),
includeInNav (boolean),
sections (array of {id, heading, body, width, headingLevel}; heading
  may be null; id is a short tag like "sec-a1b2c3" that identifies the
  block; keep it. width is optional, see "Layout" below. headingLevel
  is optional: 2, 3, or 4 for story headings),
images (array, may be empty). Each image is an object with:
  id (lowercase-hyphen name, e.g. "sketches"),
  suggestedShot (what to photograph or upload),
  purpose (REQUIRED: exactly one of "inline" or "gallery",
    just that one word, in lowercase, with no other text.
    "inline" = sits with a section; a large image at the top of the
    page is inline, sectionIndex 0, width 12;
    "gallery" = one of several images shown together.
    Never write a sentence here.),
  description (optional string: any notes or paragraph about the shot),
  width (optional: a whole number of columns from 1 to 12; see "Layout"),
  alt (alt text, written as if the image is present),
  sectionIndex (integer, which section it belongs with, starting at 0),
  optional (boolean),
answers (optional object: answers mined from pasted writing, when asked),
openQuestions (array of strings; use [] if none),
assumptions (array of strings; use [] if none).

Layout: the page uses a 12-column grid on desktop. Each section and
each image may carry a "width": a whole number of columns from 1 to 12
(12 = full width, 6 = half, 4 = a third, 8 = two thirds, 3 = a quarter,
9 = three quarters). Blocks that follow each other share a row while
their widths add up to 12 or less (for example 4 then 8, or 6 then 6),
and stack on phones. Use a two-column layout when it helps scanning:
text beside an image, or two short sections side by side. Keep long
reading passages wide. Do not force every page into columns.

Example of one image object (copy this shape):
{
  "id": "main",
  "suggestedShot": "The production part clipped to a tool bag",
  "purpose": "inline",
  "width": 12,
  "description": "Wide shot of the finished caddy on a job site",
  "alt": "Caddy clipped to an electrician's tool bag",
  "sectionIndex": 0,
  "optional": false
}`;

export const PROMPT_TEMPLATE = `{{intro}}

${CLARIFY}

${OUTPUT_RULES}

Page type: {{pageType}}
Site name: {{siteName}}
Name: {{consultantName}}

Answers for this page:
{{answersBlock}}
{{sourceBlock}}

Already on the site (context only. For Home, do not list these case
studies and do not add a work or selected-work section: the site adds
that list automatically below your copy, so listing it here would
duplicate it):
{{existingPagesBlock}}

${SCHEMA_TEXT}`;

export function answersBlock(page: PageDraft, presentAs: PresentAs = 'consultant'): string {
  return questionsFor(page.pageType, presentAs)
    .map((x) => {
      const v = (page.answers[x.id] ?? '').trim();
      const tag = x.required ? 'required' : 'optional';
      return `${x.label} (${tag}): ${v ? v : NOT_PROVIDED}`;
    })
    .join('\n');
}

export function existingPagesBlock(page: PageDraft, project: SiteProject): string {
  const others = project.pages.filter((p) => p.id !== page.id && p.content);
  if (!others.length) return 'Nothing yet.';
  return others
    .map((p) => {
      const c = p.content!;
      return `- ${pageTypeLabel(c.pageType, presentAsOf(project))}: ${c.title} (/${pagePath(c)}): ${c.metaDescription}`;
    })
    .join('\n');
}

export function siteIdentity(project: SiteProject): { siteName: string; consultantName: string } {
  const home = project.pages.find((p) => p.pageType === 'home');
  const consultantName = (project.settings.ownerName ?? '').replace(/\s+/g, ' ').trim() || home?.answers.name?.trim() || 'Not provided yet (Home page not answered).';
  // A preview override is the name the site shows, so the AI hears that one.
  // Site name is optional: blank means the site uses the person's name.
  const siteName = (project.settings.siteName ?? '').replace(/\s+/g, ' ').trim() || home?.answers.siteName?.trim() || consultantName;
  return { siteName, consultantName };
}

const fill = (tpl: string, vars: Record<string, string>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));

function sourceBlock(page: PageDraft, project: SiteProject): string {
  if (!fromSource(page)) return '';
  const keep = page.sourceChoice !== 'improve';
  const ids = questionsFor(page.pageType, presentAsOf(project)).map((q) => q.id).join(', ');
  return `
The person pasted their own writing for this page instead of answering
every question. Their writing:
---
${(page.sourceText ?? '').trim()}
---
${keep
    ? `Keep their words. Structure only: title, subtitle, headings, blocks,
and image spots. Sentences stay verbatim. Do not
reword, shorten, or add claims. You may drop navigation or boilerplate
copied from an old site, and say so in assumptions.`
    : `Improve their words. You may shorten, reorder, and sharpen, under
the same rules as above: no invented facts, and anything missing
becomes an open question, not a guess.`}
Also fill in the answers their writing supports, as an "answers" object
in the JSON, using only these keys: ${ids}. Quote or closely paraphrase
their text. Leave out any answer the writing does not support.`;
}

export function buildPrompt(page: PageDraft, project: SiteProject): string {
  const { siteName, consultantName } = siteIdentity(project);
  return fill(PROMPT_TEMPLATE, {
    intro: intro(project),
    maxClarifyingQuestions: String(MAX_CLARIFYING_QUESTIONS),
    pageType: page.pageType,
    siteName,
    consultantName,
    workType: workTypeOf(project),
    answersBlock: answersBlock(page, presentAsOf(project)),
    sourceBlock: sourceBlock(page, project),
    existingPagesBlock: existingPagesBlock(page, project),
  });
}

/** Answers that changed since the page copy was accepted, as [question label, was, now]. */
export function changedAnswers(page: PageDraft, project?: SiteProject): [string, string, string][] {
  const before = page.acceptedAnswers ?? page.answers;
  const presentAs = project ? presentAsOf(project) : 'consultant';
  const out = questionsFor(page.pageType, presentAs)
    .map((x): [string, string, string] => [x.label, (before[x.id] ?? '').trim(), (page.answers[x.id] ?? '').trim()])
    .filter(([, was, now]) => was !== now);
  // Switching who the site presents as reframes every page, so it counts
  // as a changed answer for pages whose copy was accepted under another
  // audience. Older saves have no acceptedPresentAs; migration fills it.
  if (project && page.content && page.acceptedPresentAs && page.acceptedPresentAs !== presentAs) {
    const label = (v: PresentAs) => v === 'either' ? 'Open to either' : v === 'employee' ? 'Employee' : 'Consultant';
    out.unshift(['Present as', label(page.acceptedPresentAs), label(presentAs)]);
  }
  return out;
}

function removedLines(removed: Removal[] = []): string {
  if (!removed.length) return '- None.';
  return removed.map((r) => r.kind === 'image' ? `- Image "${r.id}"`
    : r.kind === 'file' ? '- A file download the person removed'
    : r.kind === 'video' ? '- A video the person removed'
    : r.kind === 'fact' ? `- Fact "${r.label}: ${r.value}"`
    : `- Text block ${r.heading ? `"${r.heading}"` : 'with no heading'}`).join('\n');
}

/**
 * Follow-up prompt for "Revise with AI": the page as it is now (including hand edits), what
 * changed in the answers (the steering guidance is one of the answers), and a rule to
 * keep hand-edited fields.
 */
export function buildRevisePrompt(page: PageDraft, project: SiteProject): string {
  if (!page.content) throw new Error('Nothing to revise yet.');
  const { siteName, consultantName } = siteIdentity(project);
  const c = page.content;
  const edited = (page.editedFields ?? []).filter((x) => x);
  const changes = changedAnswers(page, project);
  const show = (v: string) => (v ? v : NOT_PROVIDED);
  return fill(`{{intro}}

You already wrote this page. Please revise it. The current version is
below, including changes the person made by hand.

${OUTPUT_RULES}

Page type: {{pageType}}
Site name: {{siteName}}
Name: {{consultantName}}

Current page (JSON):
\`\`\`json
{{pageJson}}
\`\`\`

Fields the person edited by hand:
{{editedBlock}}
Keep these exactly as they are unless a changed answer asks you to
change them.

Parts the person removed by hand:
{{removedBlock}}
Do not add these back.

Answers that changed since this version:
{{changesBlock}}

All answers for this page (current):
{{answersBlock}}

Rules for the revision:
- Change only what the changed answers call for, following the
  guidance answer if there is one. Keep everything else as it is.
- Keep each image's "id" the same, so attached photos stay matched. Add
  new images with new ids; remove one only if it no longer fits.
- Keep each section's "id" the same, so the person's block order stays matched.
  Add new sections without an "id"; remove one only if it no longer fits.
- Keep the section order unless a changed answer asks otherwise.
- Return the full page (every field, not just the changes) in the same
  format: exactly one \`\`\`portfolio-page block. Do not ask clarifying
  questions; list anything missing in "openQuestions".

${SCHEMA_TEXT}`, {
    intro: intro(project),
    pageType: page.pageType,
    siteName,
    consultantName,
    workType: workTypeOf(project),
    // File downloads and videos are the person's, never the AI's: they do
    // not ride in the prompt, so a revise cannot touch or drop them.
    pageJson: JSON.stringify({ ...c, files: undefined, videos: undefined, header: undefined }, null, 2),
    editedBlock: edited.length ? edited.map((x) => `- ${fieldLabel(c, x)} (${x})`).join('\n') : '- None.',
    removedBlock: removedLines(page.removed),
    changesBlock: changes.length ? changes.map(([l, was, now]) => `- ${l}\n  Was: ${show(was)}\n  Now: ${show(now)}`).join('\n') : '- None.',
    answersBlock: answersBlock(page, presentAsOf(project)),
  });
}
