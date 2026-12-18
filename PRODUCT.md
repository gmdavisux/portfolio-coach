# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Non-technical professionals broadly — designers, consultants, photographers, builders — who want a portfolio site but do not write code and do not want an AI built into the tool. They already use an AI assistant of their choice (ChatGPT, Grok, Claude, …) and want to keep using it. Their job: turn what they do and have made into a real, published portfolio site.

## Product Purpose

Portfolio Coach lets its users build a portfolio site by answering fixed questions per page, handing a generated prompt to an AI they already use, and pasting the reply back. The app validates the reply against a strict schema, lets the user edit copy, images, layout, and style in a live preview, and ships the result as a zip or to GitHub Pages. Success means real people publishing real sites; the quality of the generated site and of the build flow matter most.

## Positioning

No AI is built into the app. The AI stays outside — it only writes copy — while the app builds the site deterministically from templates and never guesses: replies are checked against a strict schema and anything missing is listed in plain words. Hand edits are tracked field by field and survive "Revise with AI"; the user chooses where the AI disagreed. The published site is real static files (own address, title, description, sitemap), not a runtime-rendered app.

## Operating Context

- Entirely client-side: answers, page copy, and images live in the user's browser (localStorage + IndexedDB); nothing is synced anywhere.
- No server, ever. Publishing is either a zip download (unzip and upload via github.com) or one commit to a public GitHub repo via the Git Data API with a fine-grained PAT (Contents + Pages, scoped to one repo, with expiry; kept in memory unless the user opts into localStorage).
- The app writes `portfolio-coach.json` into the site repo listing generated files, so later publishes can remove deleted pages; it never deletes files it did not write.
- Generated sites are built on stock Bootstrap 5.3 from a CDN, following the structure of usersimple.com (fixed navbar, dark hero band with key-facts strip, case-study sections); only the home page has the large dark header band.
- Development: Node 22+ (24 recommended), `npm run dev` (Vite, port 5173), `npm test` (vitest), `npm run build`, `npm run smoke` (headless Chrome via playwright-core), `npm run example` (regenerates the worked example).
- The product spec lives outside the repo: Notion plan, section "v0: Prompt hand-off version (Dec 4)".

## Capabilities and Constraints

- Pages: Home, About/Services, Case studies (addable), Contact. The page set is fixed for v0.
- Fixed questions per page type; the default question set is for industrial design consulting. Users can name a different kind of work (the prompt uses it), but other fields do not have their own question sets yet — a known v0 gap, not an accident.
- AI replies must carry a ` ```portfolio-page ` block (schemaVersion 1); surrounding chatter is tolerated. Validation lists gaps in plain words and never guesses.
- In-place editing: click text to edit (body blocks switch to limited Markdown source while typing; pasting is plain text only), click an image to replace / caption / alt / outline / remove, hover-or-Tab a block for a 12-segment width bar and row breaks.
- Width is 1–12 Bootstrap columns at desktop (`col-12 col-lg-N`, always full on phones); blocks share rows while they fit; a break forces a new row. Breaks and width are hand edits only — they are not in the AI prompt.
- Text style: heading level H2–H4 (never skipping a level; the page headline is the one H1) and body style Normal/Lead/Small. No per-word styling; headline and intro are not styleable. No custom CSS is added to generated markup.
- Site style: one look for the whole site (not per page). Presets (Classic dark band, Light, Warm, Bold) plus primary color, page background, text color, header band, heading/body fonts, and corner radius. WCAG AA 4.5:1 contrast is checked for text vs page background and header band only — images, buttons, and large-text rules are not checked (known gap).
- Fonts: Source Sans, Source Serif, and DM Sans load from Google Fonts (visitors' browsers contact Google); system fonts and Georgia do not and work offline. Users cannot upload their own fonts (known gap).
- Revise with AI: after a reply is accepted, answers lock (read-only with a note; "Unlock answers" to change). The revise prompt carries the current page JSON with hand edits, the edited-fields list, changed answers (was/now), and instructions; a rule keeps hand-edited fields unless instructed otherwise. Merging is field by field: untouched fields take the AI's value, edited fields keep the user's, and conflicts show **Keep mine** / **Use AI's** with keep-all / use-all options.
- Hand-edit tracking: sections and facts are tracked by position (a known gap — an inserted or removed section before an edited one can land the edit on the wrong block; the review list shows both versions so the user can spot it). Images are matched by `id`.
- Removing: text blocks and images can be removed (removal always asks first; no undo); removals are saved, count as hand edits, and survive a later revise. The intro under the headline and a page's last text block cannot be removed. Blocks cannot be reordered or added back by hand (known gap).
- Images are used as uploaded — no resizing or compression; keep under ~1 MB each (known gap).
- No import of an existing site or of `portfolio-coach.json` back into the app (known gap); work lives in one browser.
- The contact "resume / capability sheet" question takes a link, not a file upload.
- No automatic link checking of published pages.
- Token replacement with GitHub's OAuth device flow or a GitHub App needs a tiny server or proxy — explicitly out of scope for v0.
- No server, no runtime dependencies, no UI framework: plain TypeScript + Vite, with a pure core in `src/core/` (unit-tested, no DOM) and browser UI in `src/app/`.

## Brand Commitments

- Product name: **Portfolio Coach**. Current scope is v0 ("Prompt hand-off version").
- Voice: **not a binding commitment** (confirmed at init) — the current plain, human, jargon-free tone is welcome but may evolve as the product does.

## Evidence on Hand

- `README.md` — detailed product, interaction, and schema documentation for v0.
- `examples/pocket-loop/` — worked example: fictional consultant, the Pocket Loop case study, generated prompts, sample replies, and the generated site. This is fictional data, not a real customer.
- Notion plan, section "v0: Prompt hand-off version (Dec 4)" — the spec, outside the repo.
- `tests/` (vitest, covering prompt, extractor/validator, blocks/widths, edit operations, site style, renderer, zip, publish with mocked GitHub) and `scripts/smoke.ts` + `smoke-artifacts/` (headless-browser pass over the built app).
- No real user content, testimonials, or usage data on hand; do not fabricate any.

## Product Principles

1. **The AI stays outside.** The app orchestrates a hand-off to an AI the user already uses; the AI only writes copy. No model, key, or vendor is built in.
2. **Never guess.** Strict schema, plain-words gap lists, warnings instead of invention, and hand-back fields that don't parse are ignored with an explanation.
3. **The user's work is sacred.** Hand edits survive a revise, conflicts are surfaced as choices, and the app never deletes files it did not write.
4. **Real sites, real addresses.** Output is deterministic static files — every page a real file with its own title, description, and a sitemap — publishable with no server.
5. **Stay lean and honest.** No server, no runtime dependencies, browser-only data, and claims that stay true (no invented pricing, benchmarks, or testimonials).

## Accessibility & Inclusion

The app enforces WCAG AA (4.5:1) contrast checks for text against the page background and the header band, warns when a chosen color fails, and provides keyboard paths for the drawer (Enter/Space, Escape), the width bars (Left/Right/Home/End), and image panels (Enter to open, Escape to close). Images carry alt text. Known gaps: no contrast checks for images, buttons, or large-text rules.
