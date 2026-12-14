---
id: question-placeholders-001
branch: feat/question-placeholders
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [src/core/questions.ts, src/app/main.ts, tests/]
timeout_minutes: 30
approved_by: gary
---
Task packet from Muse. Project: Portfolio Coach. Gary approved this copy change on 2026-12-14: for all question inputs/textareas, placeholder text supplements the label and labels get shorter. Examples move out of labels into placeholders.

Do exactly these edits. Edit only src/core/questions.ts, src/app/main.ts, and test files under tests/ whose expectations reference the old copy. Create no other file. Do not install packages, use the network, commit, or push.

EDIT 1, src/core/questions.ts:
- WORK_TYPE_QUESTION: text stays "What kind of work do you do?". help becomes "UX design, graphic design, photography... This helps the AI write in the right voice." Add placeholder: "Product Design".
- Question interface: add placeholder: string with comment "Example or hint shown inside the empty field."
- q() helper: add a placeholder parameter after text, before multiline, and include it in the returned object. Update every call site with the copy below. Keep id, label, required, and multiline exactly as they are. Only text changes and placeholder is added.

Copy, format id: text / placeholder
home:
name: Your name / As it should appear on the site
whatWho: What do you do, and for whom? / I help medical-device companies get early hardware ready for users and manufacturing.
siteName: Site name / A few words, for the browser tab
subhead: Second line / Under the headline, if it needs help
wantedClients: Clients wanted / Industries or kinds of clients
heroImage: Hero image / Photo of me at the bench (blank if none)
about:
whoYou: Who you are / Two or three sentences, as at a first meeting
whoHelp: Who you help / Industries, company sizes, product types
services: Services / Early concept sketches, CAD, vendor-ready files
background: Background / How long, or the short version
namedCredential: Nameable employer, school, or client / One you are allowed to name
photo: Photo of you / Describe it if you have one
tools: Tools / Only if you want them visible
personalLine: Personal line / One true line people remember
caseStudy:
projectName: Project name / As you want it to appear
client: Client and industry / A mid-size appliance brand
problem: Problem / What was wrong or missing, and who felt it?
role: Your role / What you personally did; what others did
outcome: Outcome / What shipped, was built, or changed?
imagesHave: Images you have / Three pages of sketches, a CAD screenshot, a foam model photo
yearDuration: Year and duration / 2024, about three months
constraints: Constraints / Budget, timeline, materials, regulations, brand, manufacturing
research: Research / Users, teardowns, competitors: what you learned
concepts: Concepts and sketches / Directions tried, and why the winner won
cad: CAD and prototyping / What you built or modeled, and what it taught you
dfm: Manufacturing and DFM / How it would be made; changes so it could be
results: Measurable results / Real numbers only; blank if none
testimonial: Testimonial / Exact quote, name, role, permission confirmed
private: Must stay private / NDA, names or photos you cannot use
contact:
email: Email / Best email for new work
location: City or region / Rochester, NY
links: Professional links / LinkedIn or other links
resume: Resume or capability sheet / Paste its web link
howStart: How projects start / Or whether you are taking work now

EDIT 2, src/app/main.ts:
- Work type input: add placeholder from WORK_TYPE_QUESTION.placeholder, escaped like other attributes. Change its value so it is no longer prefilled with the default: value is project.settings.workType ?? '' . The prompt fallback in workTypeOf stays unchanged.
- Question rendering: textarea and input both get placeholder="${esc(q.placeholder)}".
- Publish GitHub username input (data-pub="owner"): add placeholder="yourname".
- Change nothing else in main.ts.

EDIT 3, tests: grep tests/ for old question text or the old work-type help/prefill and update only those expectations to the new copy. If a test asserts the work-type input is prefilled with the default, change it to assert the placeholder shows and the value is empty when unset, keeping the prompt fallback assertion if present. Do not weaken or delete tests.

Then run npm test. All tests must pass. If a failure is not caused by this copy change, stop and report instead of editing more files. One fix cycle maximum.

Report exactly: the exact test result line, each file changed, and confirmation that no other files were created or changed.
