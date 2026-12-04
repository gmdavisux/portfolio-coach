// Builds the copy-and-paste prompt from the Notion plan's v0 template.
import { QUESTIONS, PAGE_TYPE_LABEL } from './questions.ts';
import type { PageDraft, SiteProject } from './types.ts';
import { pagePath } from './paths.ts';

export const MAX_CLARIFYING_QUESTIONS = 3;
export const NOT_PROVIDED = 'Not provided.';

export const PROMPT_TEMPLATE = `You are writing website copy for an industrial design consultant.
The audience is prospective clients (product and engineering leaders,
founders, and operations people), not other designers and not hiring
managers unless the answers say otherwise.

Tone: plain, specific, and confident. Short sentences. Lead with the
problem and the result. Use the consultant's own words where they are
already clear. Do not sound like a brochure. Do not use filler words
such as "passionate," "innovative," or "cutting-edge" unless they
appeared in the answers.

Facts: Use only the answers below. Never invent names, clients, dates,
awards, tools, materials, or numbers. If something needed for a strong
line is missing, do not guess. Put it in "openQuestions" or
"assumptions," and write the copy so it still works without the missing
fact. If a number was not in the answers, do not add one.

You may ask up to {{maxClarifyingQuestions}} clarifying questions first,
in ordinary language, if and only if an answer is ambiguous or a
required fact for honest copy is missing. Do not ask questions you can
leave as openQuestions in the final block. After those questions are
answered — or if you do not need any — output the page.

Final output rules:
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
  the "images" array). No raw HTML.
- Suggest images in the "images" array, based on what the person said
  they have and on what would help the story. If they listed a shot,
  include it. If a useful shot is missing, still add a placeholder and
  say so in suggestedShot. Do not claim they have a photo they did not
  list.
- For each image, "purpose" must be exactly one of these three short
  strings and nothing else: "hero", "inline", or "gallery". Never put a
  sentence or paragraph in "purpose". Put any description of the shot
  in "description" (or in "alt" / "suggestedShot").
- "pageType" must be exactly one of: "home", "about", "caseStudy",
  "contact" (those spellings; not "Case Study" or "About / Services").

Page type: {{pageType}}
Site name: {{siteName}}
Consultant name: {{consultantName}}

Answers for this page:
{{answersBlock}}

Already on the site (for Home, list these as existing case studies;
for other pages, use only if needed for context):
{{existingPagesBlock}}

Schema reminder (your JSON must include these keys):
schemaVersion (number, must be 1),
pageType (exactly one of: "home", "about", "caseStudy", "contact"),
slug (lowercase kebab-case; use "index" for Home),
title, metaDescription, navLabel,
includeInNav (boolean),
sections (array of {heading, body, width}; heading may be null; width is
  optional, see "Layout" below),
images (array, may be empty). Each image is an object with:
  id (lowercase-hyphen name, e.g. "sketches"),
  suggestedShot (what to photograph or upload),
  purpose (REQUIRED: exactly one of "hero", "inline", or "gallery" —
    just that one word, in lowercase, with no other text.
    "hero" = large image at the top of the page;
    "inline" = sits with a section;
    "gallery" = one of several images shown together.
    Never write a sentence here.),
  description (optional string: any notes or paragraph about the shot),
  width (optional: "full", "half", or "third"; see "Layout" below),
  alt (alt text, written as if the image is present),
  sectionIndex (integer, which section it belongs with, starting at 0),
  optional (boolean),
openQuestions (array of strings; use [] if none),
assumptions (array of strings; use [] if none),
facts (array of {label, value}; use [] if none; for case studies this
is the short key-facts strip, for example Role, Year, Client).

Layout (optional): each section and each image may carry a "width" of
exactly "full", "half", or "third". Blocks that follow each other fill a
row side by side on desktop (two halves, or three thirds), and stack on
phones. Leave "width" out unless you are suggesting a side-by-side layout,
for example two short sections as "half". Hero images are always full.

Example of one image object (copy this shape):
{
  "id": "hero",
  "suggestedShot": "The production part clipped to a tool bag",
  "purpose": "hero",
  "description": "Wide shot of the finished caddy on a job site",
  "alt": "Caddy clipped to an electrician's tool bag",
  "sectionIndex": 0,
  "optional": false
}`;

export function answersBlock(page: PageDraft): string {
  return QUESTIONS[page.pageType]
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
      return `- ${PAGE_TYPE_LABEL[c.pageType]}: ${c.title} (/${pagePath(c)}) — ${c.metaDescription}`;
    })
    .join('\n');
}

export function siteIdentity(project: SiteProject): { siteName: string; consultantName: string } {
  const home = project.pages.find((p) => p.pageType === 'home');
  const siteName = home?.answers.siteName?.trim() || 'Not provided yet (Home page not answered).';
  const consultantName = home?.answers.name?.trim() || 'Not provided yet (Home page not answered).';
  return { siteName, consultantName };
}

const fill = (tpl: string, vars: Record<string, string>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));

export function buildPrompt(page: PageDraft, project: SiteProject): string {
  const { siteName, consultantName } = siteIdentity(project);
  return fill(PROMPT_TEMPLATE, {
    maxClarifyingQuestions: String(MAX_CLARIFYING_QUESTIONS),
    pageType: page.pageType,
    siteName,
    consultantName,
    answersBlock: answersBlock(page),
    existingPagesBlock: existingPagesBlock(page, project),
  });
}
