// Fixed questions for v0 (industrial design consulting), worded as in the Notion plan.
import type { PageType, PresentAs, SiteProject } from './types.ts';

export const WORK_TYPE_QUESTION = {
  id: 'workType',
  text: 'What kind of work do you do?',
  help: 'UX design, graphic design, photography... This helps the AI write in the right voice.',
  placeholder: 'designer',
} as const;

/** The kind of work for the prompt: the saved answer, or '' when not answered yet.
 *  No prefill and no fallback: a blank field must not silently claim a trade. */
export function workTypeOf(project: SiteProject): string {
  return (project.settings.workType ?? '').trim();
}

/** Who the site presents as. Older saves have no setting; the prompt always
 *  assumed prospective clients, so they read as consultant. */
export function presentAsOf(project: SiteProject): PresentAs {
  const v = project.settings.presentAs;
  return v === 'employee' || v === 'either' ? v : 'consultant';
}

export const PRESENT_AS_OPTIONS: readonly { id: PresentAs; label: string }[] = [
  { id: 'employee', label: 'Employee' },
  { id: 'consultant', label: 'Consultant' },
  { id: 'either', label: 'Open to either' },
];

export interface Question {
  id: string;
  /** Short label used in the prompt's answers block. */
  label: string;
  /** Full question shown to the user. */
  text: string;
  /** Example or hint shown inside the empty field. */
  placeholder: string;
  required: boolean;
  multiline?: boolean;
  /** Small help line shown below the field. */
  help?: string;
}

const q = (id: string, label: string, required: boolean, text: string, placeholder: string, multiline = false, help?: string): Question => ({
  id, label, text, placeholder, required, multiline, help,
});

/**
 * Steering note, last question on every page. Guidance for the AI, not page
 * content, so its answers-block label says so. Stored with the answers, so it
 * locks, reverts, and counts as a changed answer like any other.
 */
export const STEERING_QUESTION: Question = {
  id: 'steering',
  label: 'Guidance for the AI (emphasize, include, or avoid; do not publish)',
  text: 'Anything to emphasize, include, or avoid?',
  placeholder: 'Mention the return on investment. Use plain language, not jargon.',
  required: false,
  multiline: true,
  help: 'This guides the AI; it does not appear on your page.',
};

export const QUESTIONS: Record<PageType, Question[]> = {
  home: [
    q('name', 'Name', true, 'Your name', 'As it should appear on the site'),
    q('whatWho', 'What you do and for whom', true, 'What do you do, and for whom?', 'I help medical-device companies get early hardware ready for users and manufacturing.', true),
    q('siteName', 'Studio or site name', false, 'Studio or site name', 'Your name, unless you use a studio name', false,
      'Shown in the browser tab, and next to your name in the header if it differs from your name. Leave blank to use your name.'),
    q('subhead', 'Second line', false, 'Second line', 'Under the headline, if it needs help'),
    q('wantedClients', 'Clients wanted', false, 'Clients wanted', 'Industries or kinds of clients'),
    q('heroImage', 'Hero image', false, 'Hero image', 'Photo of me at the bench (blank if none)'),
    STEERING_QUESTION,
  ],
  about: [
    q('whoYou', 'Who you are', true, 'Who you are', 'Two or three sentences, as at a first meeting', true),
    q('whoHelp', 'Who you help', true, 'Who you help', 'Industries, company sizes, product types', true),
    q('services', 'Services', false, 'Services', 'Early concept sketches, CAD, vendor-ready files', true),
    q('background', 'Background', false, 'Background', 'How long, or the short version', true),
    q('namedCredential', 'Nameable employer, school, or client', false, 'Nameable employer, school, or client', 'One you are allowed to name'),
    q('photo', 'Photo of you', false, 'Photo of you', 'Describe it if you have one'),
    q('tools', 'Tools', false, 'Tools', 'Only if you want them visible'),
    q('personalLine', 'Personal line', false, 'Personal line', 'One true line people remember'),
    STEERING_QUESTION,
  ],
  caseStudy: [
    q('projectName', 'Project name', true, 'Project name', 'As you want it to appear'),
    q('client', 'Client and industry', true, 'Client and industry', 'A mid-size appliance brand'),
    q('problem', 'The problem as first stated', true, 'The problem as first stated', 'What was wrong or missing, and who felt it?', true),
    q('reframe', 'What you discovered the real problem was', false, 'What you discovered the real problem was', 'The need behind the need. What changed once you saw it?', true),
    q('role', 'Role', true, 'Your role', 'What you personally did; what others did', true),
    q('outcome', 'Outcome', true, 'Outcome', 'What shipped, was built, or changed?', true),
    q('results', 'Measurable results', false, 'Measurable results', 'Numbers that prove it worked: time saved, adoption, revenue, error rates. Real numbers only.', true),
    q('imagesHave', 'Images available', true, 'Images you have', 'Three pages of sketches, a CAD screenshot, a foam model photo', true),
    q('yearDuration', 'Year and duration', false, 'Year and duration', '2024, about three months'),
    q('constraints', 'Constraints', false, 'Constraints', 'Budget, timeline, materials, regulations, brand, manufacturing', true),
    q('research', 'Research', false, 'Research', 'Users, teardowns, competitors: what you learned', true),
    q('concepts', 'Concepts and sketches', false, 'Concepts and sketches', 'Directions tried, and why the winner won', true),
    q('cad', 'CAD and prototyping', false, 'CAD and prototyping', 'What you built or modeled, and what it taught you', true),
    q('dfm', 'Manufacturing and DFM', false, 'Manufacturing and DFM', 'How it would be made; changes so it could be', true),
    q('testimonial', 'Testimonial', false, 'Testimonial', 'Exact quote, name, role, permission confirmed', true),
    q('private', 'Must stay private', false, 'Must stay private', 'NDA, names or photos you cannot use', true),
    STEERING_QUESTION,
  ],
  contact: [
    q('email', 'Email', true, 'Email', 'Best email for new work'),
    q('location', 'City or region', false, 'City or region', 'Rochester, NY'),
    q('links', 'Professional links', false, 'Professional links', 'LinkedIn or other links'),
    q('resume', 'Resume or capability sheet', false, 'Resume or capability sheet', 'Paste its web link'),
    q('howStart', 'How projects start', false, 'How projects start', 'Or whether you are taking work now', true),
    STEERING_QUESTION,
  ],
};

export const PAGE_TYPE_LABEL: Record<PageType, string> = {
  home: 'Home',
  about: 'About / Services',
  caseStudy: 'Case study',
  contact: 'Contact',
};

/** Page type label in the audience's words. Only About changes: Services is
 *  consultant language, so employee and either sites just say About. */
export function pageTypeLabel(pageType: PageType, presentAs: PresentAs): string {
  if (pageType === 'about' && presentAs !== 'consultant') return 'About';
  return PAGE_TYPE_LABEL[pageType];
}

/**
 * Question wording per audience. Same ids, so switching Present as rewords
 * the questions without orphaning answers. Consultant wording is the base
 * list above; these override text, label, and placeholder where the base
 * assumes a client.
 */
const WORDING: Record<Exclude<PresentAs, 'consultant'>, Record<string, Partial<Question>>> = {
  employee: {
    wantedClients: { label: 'Roles you want', text: 'Roles you want', placeholder: 'Job titles, industries, company sizes' },
    whoHelp: { label: 'Who you have helped', text: 'Who you have helped', placeholder: 'Teams, industries, product types' },
    services: { label: 'What you bring', text: 'What you bring', placeholder: 'Strengths, skills, kinds of work you do best' },
    client: { label: 'Company or team', text: 'Company or team', placeholder: 'A mid-size appliance brand' },
    howStart: { label: 'What you are looking for next', text: 'What you are looking for next', placeholder: 'The role, team, or kind of work you want' },
    resume: { label: 'Resume', text: 'Resume', placeholder: 'Paste its web link' },
  },
  either: {
    wantedClients: { label: 'Who you want to work with', text: 'Who you want to work with', placeholder: 'Industries or kinds of organizations' },
    whoHelp: { label: 'Who you help', text: 'Who you help', placeholder: 'Industries, organization sizes, product types' },
    services: { label: 'What you do best', text: 'What you do best', placeholder: 'Early concept sketches, CAD, vendor-ready files' },
    client: { label: 'Organization and industry', text: 'Organization and industry', placeholder: 'A mid-size appliance brand' },
    howStart: { label: 'How to start a conversation', text: 'How to start a conversation', placeholder: 'Or whether you are available now' },
  },
};

/** The questions for a page, worded for who the site presents as. */
export function questionsFor(pageType: PageType, presentAs: PresentAs): Question[] {
  if (presentAs === 'consultant') return QUESTIONS[pageType];
  const over = WORDING[presentAs];
  return QUESTIONS[pageType].map((x) => over[x.id] ? { ...x, ...over[x.id] } : x);
}

/** Ids of required questions that are still blank. */
export function missingRequired(pageType: PageType, answers: Record<string, string>): Question[] {
  return QUESTIONS[pageType].filter((x) => x.required && !(answers[x.id] ?? '').trim());
}
