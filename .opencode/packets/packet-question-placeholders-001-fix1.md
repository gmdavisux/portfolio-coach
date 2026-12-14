---
id: question-placeholders-001-fix1
mode: fix
repo: ~/Sites/portfolio-coach
branch: feat/question-placeholders
pr: 3
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [src/core/questions.ts, tests/]
timeout_minutes: 30
approved_by: gary
---
Fix cycle from Muse review of PR 3. Edit only src/core/questions.ts and, if needed, tests under tests/. Create no other file. Do not install packages, use the network, commit, or push. The runner commits and pushes after tests and scope pass.

What PR 3 got wrong: labels were not shortened, multiline questions got no placeholder, and subhead, wantedClients, and heroImage were wrongly changed to multiline. Fix all of it:

1. q() signature becomes exactly: const q = (id: string, label: string, required: boolean, text: string, placeholder: string, multiline = false): Question => ({ id, label, text, placeholder, required, multiline });
2. Every question call uses the approved short text and placeholder below. Multiline is true only for: whatWho, whoYou, whoHelp, services, background, problem, role, outcome, imagesHave, constraints, research, concepts, cad, dfm, results, testimonial, private, howStart. All others are single-line inputs. Keep id, label, and required exactly as they are now.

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

3. WORK_TYPE_QUESTION stays as PR 3 left it. main.ts stays untouched in this fix.
4. Grep tests/ for old long question text and update only those expectations. Do not weaken or delete tests.

Then run npm test. All tests must pass. Report exactly: the exact test result line, each file changed, and confirmation that every question now has a non-empty placeholder and short label.
