// Fixed questions for v0 (industrial design consulting), worded as in the Notion plan.
import type { PageType, SiteProject } from './types.ts';

/** Prefill and fallback when the opening question is blank or missing from an older save. */
export const DEFAULT_WORK_TYPE = 'Industrial design consulting';

export const WORK_TYPE_QUESTION = {
  id: 'workType',
  text: 'What kind of work do you do?',
  help: 'Leave this as is if that is you, or change it to a few words such as wedding photography. This helps the AI write in the right voice.',
} as const;

/** The kind of work for the prompt: the saved answer, or the default if blank or missing. */
export function workTypeOf(project: SiteProject): string {
  return (project.settings.workType ?? '').trim() || DEFAULT_WORK_TYPE;
}

export interface Question {
  id: string;
  /** Short label used in the prompt's answers block. */
  label: string;
  /** Full question shown to the user. */
  text: string;
  required: boolean;
  multiline?: boolean;
}

const q = (id: string, label: string, required: boolean, text: string, multiline = false): Question => ({
  id, label, text, required, multiline,
});

export const QUESTIONS: Record<PageType, Question[]> = {
  home: [
    q('name', 'Name', true, 'Your name, as it should appear on the site.'),
    q('whatWho', 'What you do and for whom', true,
      'In one sentence, what do you do, and for whom? (Example: "I help medical-device companies get early hardware ready for users and for manufacturing.")', true),
    q('siteName', 'Site name', true, 'A short name for the site or browser tab (a few words).'),
    q('subhead', 'Second line', false, 'A second line under the headline, if the first sentence needs a little help.'),
    q('wantedClients', 'Clients wanted', false, 'Industries or kinds of clients you want more of.'),
    q('heroImage', 'Hero image', false,
      'Do you have a photo or image for the top of the home page? If yes, describe it in a few words (for example, "photo of me at the bench"). If no, leave this blank.'),
  ],
  about: [
    q('whoYou', 'Who you are', true,
      'In two or three sentences, who are you and what kind of consulting do you do? Write it the way you would say it at a first meeting.', true),
    q('whoHelp', 'Who you help', true, 'Who do you typically help? (Industries, company sizes, or a type of product are all fine.)', true),
    q('services', 'Services', false,
      'What services do you offer? A short list in everyday words is enough (for example, "early concept sketches, CAD, vendor-ready files").', true),
    q('background', 'Background', false, 'How long have you been doing this, or what is a short version of your background?', true),
    q('namedCredential', 'Nameable employer, school, or client', false, 'A past employer, school, or notable client you are allowed to name.'),
    q('photo', 'Photo of you', false, 'A photo of you. Describe it if you have one.'),
    q('tools', 'Tools', false, 'Tools you use, only if you want them visible.'),
    q('personalLine', 'Personal line', false, 'One personal, true line that makes you easier to remember.'),
  ],
  caseStudy: [
    q('projectName', 'Project name', true, 'Project name, as you want it to appear.'),
    q('client', 'Client and industry', true,
      'Client and industry. A real name if you can use it; otherwise a description such as "a mid-size appliance brand."'),
    q('problem', 'Problem', true, 'The problem, in plain language. What was wrong or missing, and who felt it?', true),
    q('role', 'Role', true, 'Your role. What did you personally do? If others were involved, what did they do?', true),
    q('outcome', 'Outcome', true, 'The outcome, in plain language. What shipped, was built, or changed?', true),
    q('imagesHave', 'Images available', true,
      'Which images do you already have? List them in everyday words (for example, "three pages of sketches, a CAD screenshot, a photo of the foam model"). It is fine if the list is short.', true),
    q('yearDuration', 'Year and duration', false, 'Year, and roughly how long the work took.'),
    q('constraints', 'Constraints', false, 'Constraints: budget, timeline, materials, regulations, brand, or manufacturing limits.', true),
    q('research', 'Research', false, 'Research. What did you learn from users, teardowns, or competitors?', true),
    q('concepts', 'Concepts and sketches', false, 'Concepts and sketches. How many directions did you try, and why did the chosen one win?', true),
    q('cad', 'CAD and prototyping', false, 'CAD and prototyping. What did you build or model, and what did that teach you?', true),
    q('dfm', 'Manufacturing and DFM', false, 'Manufacturing and DFM. Anything about how it would be made, or what you changed so it could be made?', true),
    q('results', 'Measurable results', false,
      'Measurable results, only if you have real ones (cost, parts count, time, test results, units, a quote with a source). If you do not have a number, leave this blank.', true),
    q('testimonial', 'Testimonial', false,
      'A testimonial, copied exactly, plus the name and role of the person who said it, and confirmation you may use it.', true),
    q('private', 'Must stay private', false, 'Anything that must stay private (NDA, a name you cannot use, a photo you cannot show).', true),
  ],
  contact: [
    q('email', 'Email', true, 'The best email for new work.'),
    q('location', 'City or region', false, 'City or region.'),
    q('links', 'Professional links', false, 'LinkedIn or other professional links.'),
    q('resume', 'Resume or capability sheet', false,
      'A resume or capability-sheet file you want people to download (paste its web link for now).'),
    q('howStart', 'How projects start', false,
      'A short note on how a new project usually starts, or whether you are taking work now.', true),
  ],
};

export const PAGE_TYPE_LABEL: Record<PageType, string> = {
  home: 'Home',
  about: 'About / Services',
  caseStudy: 'Case study',
  contact: 'Contact',
};

/** Ids of required questions that are still blank. */
export function missingRequired(pageType: PageType, answers: Record<string, string>): Question[] {
  return QUESTIONS[pageType].filter((x) => x.required && !(answers[x.id] ?? '').trim());
}
