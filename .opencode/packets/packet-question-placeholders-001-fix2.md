---
id: question-placeholders-001-fix2
mode: fix
repo: ~/Sites/portfolio-coach
branch: feat/question-placeholders
pr: 3
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [src/core/questions.ts, tests/]
timeout_minutes: 30
max_fix_cycles: 2
approved_by: gary
---
Fix cycle 2 from Muse review of PR 3, with packet checks. Edit only src/core/questions.ts and, if needed, tests under tests/. Create no other file. Do not install packages, use the network, commit, or push. The runner commits and pushes only after tests, scope, and packet checks pass.

What fix1 still got wrong: placeholders are now present, but question text is still the old long sentences, and subhead, wantedClients, and heroImage are still multiline. Fix exactly this:

1. Keep q() signature exactly: const q = (id: string, label: string, required: boolean, text: string, placeholder: string, multiline = false): Question => ({ id, label, text, placeholder, required, multiline });
2. Replace every question call with the exact one-line call below. Do not reword, wrap, reorder, or change id, label, required, text, placeholder, or multiline. Multiline true appears only where the exact call ends with , true).
3. WORK_TYPE_QUESTION stays as PR 3 left it. main.ts stays untouched in this fix.
4. Grep tests/ for old long question text and update only those expectations. Do not weaken or delete tests.
5. Before finishing, audit every exact call below against src/core/questions.ts. The runner packet checks will fail the run if any call differs.

Exact question calls, grouped by page type:

home:
q('name', 'Name', true, 'Your name', 'As it should appear on the site'),
q('whatWho', 'What you do and for whom', true, 'What do you do, and for whom?', 'I help medical-device companies get early hardware ready for users and manufacturing.', true),
q('siteName', 'Site name', true, 'Site name', 'A few words, for the browser tab'),
q('subhead', 'Second line', false, 'Second line', 'Under the headline, if it needs help'),
q('wantedClients', 'Clients wanted', false, 'Clients wanted', 'Industries or kinds of clients'),
q('heroImage', 'Hero image', false, 'Hero image', 'Photo of me at the bench (blank if none)'),

about:
q('whoYou', 'Who you are', true, 'Who you are', 'Two or three sentences, as at a first meeting', true),
q('whoHelp', 'Who you help', true, 'Who you help', 'Industries, company sizes, product types', true),
q('services', 'Services', false, 'Services', 'Early concept sketches, CAD, vendor-ready files', true),
q('background', 'Background', false, 'Background', 'How long, or the short version', true),
q('namedCredential', 'Nameable employer, school, or client', false, 'Nameable employer, school, or client', 'One you are allowed to name'),
q('photo', 'Photo of you', false, 'Photo of you', 'Describe it if you have one'),
q('tools', 'Tools', false, 'Tools', 'Only if you want them visible'),
q('personalLine', 'Personal line', false, 'Personal line', 'One true line people remember'),

caseStudy:
q('projectName', 'Project name', true, 'Project name', 'As you want it to appear'),
q('client', 'Client and industry', true, 'Client and industry', 'A mid-size appliance brand'),
q('problem', 'Problem', true, 'Problem', 'What was wrong or missing, and who felt it?', true),
q('role', 'Role', true, 'Your role', 'What you personally did; what others did', true),
q('outcome', 'Outcome', true, 'Outcome', 'What shipped, was built, or changed?', true),
q('imagesHave', 'Images available', true, 'Images you have', 'Three pages of sketches, a CAD screenshot, a foam model photo', true),
q('yearDuration', 'Year and duration', false, 'Year and duration', '2024, about three months'),
q('constraints', 'Constraints', false, 'Constraints', 'Budget, timeline, materials, regulations, brand, manufacturing', true),
q('research', 'Research', false, 'Research', 'Users, teardowns, competitors: what you learned', true),
q('concepts', 'Concepts and sketches', false, 'Concepts and sketches', 'Directions tried, and why the winner won', true),
q('cad', 'CAD and prototyping', false, 'CAD and prototyping', 'What you built or modeled, and what it taught you', true),
q('dfm', 'Manufacturing and DFM', false, 'Manufacturing and DFM', 'How it would be made; changes so it could be', true),
q('results', 'Measurable results', false, 'Measurable results', 'Real numbers only; blank if none', true),
q('testimonial', 'Testimonial', false, 'Testimonial', 'Exact quote, name, role, permission confirmed', true),
q('private', 'Must stay private', false, 'Must stay private', 'NDA, names or photos you cannot use', true),

contact:
q('email', 'Email', true, 'Email', 'Best email for new work'),
q('location', 'City or region', false, 'City or region', 'Rochester, NY'),
q('links', 'Professional links', false, 'Professional links', 'LinkedIn or other links'),
q('resume', 'Resume or capability sheet', false, 'Resume or capability sheet', 'Paste its web link'),
q('howStart', 'How projects start', false, 'How projects start', 'Or whether you are taking work now', true),

Then run npm test. All tests must pass. Report exactly: the exact test result line, each file changed, and confirmation that every exact call above is present verbatim.

```packet-checks
require src/core/questions.ts :: const q = (id: string, label: string, required: boolean, text: string, placeholder: string, multiline = false): Question => ({
require src/core/questions.ts :: q('name', 'Name', true, 'Your name', 'As it should appear on the site'),
require src/core/questions.ts :: q('whatWho', 'What you do and for whom', true, 'What do you do, and for whom?', 'I help medical-device companies get early hardware ready for users and manufacturing.', true),
require src/core/questions.ts :: q('siteName', 'Site name', true, 'Site name', 'A few words, for the browser tab'),
require src/core/questions.ts :: q('subhead', 'Second line', false, 'Second line', 'Under the headline, if it needs help'),
require src/core/questions.ts :: q('wantedClients', 'Clients wanted', false, 'Clients wanted', 'Industries or kinds of clients'),
require src/core/questions.ts :: q('heroImage', 'Hero image', false, 'Hero image', 'Photo of me at the bench (blank if none)'),
require src/core/questions.ts :: q('whoYou', 'Who you are', true, 'Who you are', 'Two or three sentences, as at a first meeting', true),
require src/core/questions.ts :: q('whoHelp', 'Who you help', true, 'Who you help', 'Industries, company sizes, product types', true),
require src/core/questions.ts :: q('services', 'Services', false, 'Services', 'Early concept sketches, CAD, vendor-ready files', true),
require src/core/questions.ts :: q('background', 'Background', false, 'Background', 'How long, or the short version', true),
require src/core/questions.ts :: q('namedCredential', 'Nameable employer, school, or client', false, 'Nameable employer, school, or client', 'One you are allowed to name'),
require src/core/questions.ts :: q('photo', 'Photo of you', false, 'Photo of you', 'Describe it if you have one'),
require src/core/questions.ts :: q('tools', 'Tools', false, 'Tools', 'Only if you want them visible'),
require src/core/questions.ts :: q('personalLine', 'Personal line', false, 'Personal line', 'One true line people remember'),
require src/core/questions.ts :: q('projectName', 'Project name', true, 'Project name', 'As you want it to appear'),
require src/core/questions.ts :: q('client', 'Client and industry', true, 'Client and industry', 'A mid-size appliance brand'),
require src/core/questions.ts :: q('problem', 'Problem', true, 'Problem', 'What was wrong or missing, and who felt it?', true),
require src/core/questions.ts :: q('role', 'Role', true, 'Your role', 'What you personally did; what others did', true),
require src/core/questions.ts :: q('outcome', 'Outcome', true, 'Outcome', 'What shipped, was built, or changed?', true),
require src/core/questions.ts :: q('imagesHave', 'Images available', true, 'Images you have', 'Three pages of sketches, a CAD screenshot, a foam model photo', true),
require src/core/questions.ts :: q('yearDuration', 'Year and duration', false, 'Year and duration', '2024, about three months'),
require src/core/questions.ts :: q('constraints', 'Constraints', false, 'Constraints', 'Budget, timeline, materials, regulations, brand, manufacturing', true),
require src/core/questions.ts :: q('research', 'Research', false, 'Research', 'Users, teardowns, competitors: what you learned', true),
require src/core/questions.ts :: q('concepts', 'Concepts and sketches', false, 'Concepts and sketches', 'Directions tried, and why the winner won', true),
require src/core/questions.ts :: q('cad', 'CAD and prototyping', false, 'CAD and prototyping', 'What you built or modeled, and what it taught you', true),
require src/core/questions.ts :: q('dfm', 'Manufacturing and DFM', false, 'Manufacturing and DFM', 'How it would be made; changes so it could be', true),
require src/core/questions.ts :: q('results', 'Measurable results', false, 'Measurable results', 'Real numbers only; blank if none', true),
require src/core/questions.ts :: q('testimonial', 'Testimonial', false, 'Testimonial', 'Exact quote, name, role, permission confirmed', true),
require src/core/questions.ts :: q('private', 'Must stay private', false, 'Must stay private', 'NDA, names or photos you cannot use', true),
require src/core/questions.ts :: q('email', 'Email', true, 'Email', 'Best email for new work'),
require src/core/questions.ts :: q('location', 'City or region', false, 'City or region', 'Rochester, NY'),
require src/core/questions.ts :: q('links', 'Professional links', false, 'Professional links', 'LinkedIn or other links'),
require src/core/questions.ts :: q('resume', 'Resume or capability sheet', false, 'Resume or capability sheet', 'Paste its web link'),
require src/core/questions.ts :: q('howStart', 'How projects start', false, 'How projects start', 'Or whether you are taking work now', true),
forbid src/core/questions.ts :: Your name, as it should appear on the site.
forbid src/core/questions.ts :: In one sentence, what do you do
forbid src/core/questions.ts :: A short name for the site or browser tab
forbid src/core/questions.ts :: A second line under the headline
forbid src/core/questions.ts :: Industries or kinds of clients you want more of
forbid src/core/questions.ts :: Do you have a photo or image for the top
forbid src/core/questions.ts :: In two or three sentences, who are you
forbid src/core/questions.ts :: Who do you typically help?
forbid src/core/questions.ts :: What services do you offer?
forbid src/core/questions.ts :: How long have you been doing this
forbid src/core/questions.ts :: A past employer, school, or notable client
forbid src/core/questions.ts :: A photo of you. Describe it if you have one.
forbid src/core/questions.ts :: Tools you use, only if you want them visible.
forbid src/core/questions.ts :: One personal, true line
forbid src/core/questions.ts :: Project name, as you want it to appear.
forbid src/core/questions.ts :: Client and industry. A real name
forbid src/core/questions.ts :: The problem, in plain language
forbid src/core/questions.ts :: Your role. What did you personally do?
forbid src/core/questions.ts :: The outcome, in plain language
forbid src/core/questions.ts :: Which images do you already have?
forbid src/core/questions.ts :: Year, and roughly how long
forbid src/core/questions.ts :: Constraints: budget, timeline
forbid src/core/questions.ts :: Research. What did you learn
forbid src/core/questions.ts :: Concepts and sketches. How many directions
forbid src/core/questions.ts :: CAD and prototyping. What did you build
forbid src/core/questions.ts :: Manufacturing and DFM. Anything about
forbid src/core/questions.ts :: Measurable results, only if you have real ones
forbid src/core/questions.ts :: A testimonial, copied exactly
forbid src/core/questions.ts :: Anything that must stay private
forbid src/core/questions.ts :: The best email for new work.
forbid src/core/questions.ts :: LinkedIn or other professional links.
forbid src/core/questions.ts :: A resume or capability-sheet file
forbid src/core/questions.ts :: A short note on how a new project usually starts
forbid src/core/questions.ts :: placeholder = ''
require-count src/core/questions.ts :: , true), :: 18
```
