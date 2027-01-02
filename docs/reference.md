# Benchdog Works reference

Detailed notes on layout, editing, revising, publishing, and how the app is built. This file is kept for reference and for a future in-app help system. Parts of it describe earlier versions and may lag the app; the README is the current front door.

## Reference

The spec lives in the Notion plan, section "v0: Prompt hand-off version (Dec 4)".

## Layout and editing

Under the black top bar is one row: on the left the **Pages & controls** button, on the right the
preview's bar (**Desktop** / **Phone**, **Site style**, **Download or publish**). Below it the
preview always fills the right side. There are no tabs.

**Pages & controls** is a drawer over the left of the preview. Open, the button reads
"« Pages & controls"; closed, "Pages & controls »". It has `aria-expanded`, works with Enter and
Space, and Escape closes it (an open Options panel closes first). The app remembers open or
closed in this browser. Only a block's **Options** button opens it on its own (to that block's
settings); clicking text never opens or closes it. The drawer has two parts that scroll on their own:

- **Your site** (top, up to a third of the height): the page list and **+ Add a case study**.
- **Controls for this page**, with a switch between:
  1. **Build with AI**: an opening question, "What kind of work do you do?", the questions for
     that page, the prompt, and the paste-the-reply box. Warnings and the AI's assumptions are
     shown here.
  2. **Page settings** (once a reply is valid), in fold-out sections: **Menu and web address**
     (menu label, "Show in the site menu", the web address name; Home's address is fixed),
     **Search description** (on a case study, "Search and home-card text": it is also the paragraph on its home-page card),
     **Photos** (every image, including optional ones the preview hides until they have a photo:
     pick a file, **Remove photo, keep the spot**, the suggested shot, and under "More" the
     caption, alt text, notes and **Outline**), **Home-page cards** (on Home: each case study's
     card photo), and **Headings** (each block after the intro; type one into a block that has none).
     Fields you changed by hand are tagged **Edited by you**.

**Download or publish** sits in the preview's bar, so it works with the drawer closed. It shows
the download and publish page on the right; **← Back** (or the same button) returns to the page.

The **preview** shows the real page, at desktop width (or "Phone").
   - Click any text (title, headings, body, key facts) to edit it. A body block switches to its
     Markdown source while you type (`**bold**`, `*italic*`, `- list`, `[link](url)`) and renders
     again when you click away. Pasting is plain text only, so nothing unsafe gets in.
   - **Click an image** (or a striped "Image needed" box) to open a small panel: upload or replace
     the photo, add a **caption**, edit the **alt text**, turn the **outline** on or off, add notes,
     or **remove** the image. Enter opens it from the keyboard; Escape, the X, or a click outside
     closes it. Changes show in the preview straight away and are the same hand edits you can
     make in Page settings.
   - The insert menu between rows adds a text block, an image, a **file download**, or a **video**.
     A file block is a download card (name, type, size, Download) for a PDF or document up to
     10 MB; the bytes are stored in this browser and copied into the published site under
     `files/<page>/`, and into the project file. A video block takes a YouTube or Vimeo address;
     when the address is added or changed to another video, the provider's cover image is
     fetched once and stored in the project like an uploaded image, then published as a local
     file. Visitors see the cover (or a plain field) and a play button, and nothing loads from
     the provider, not even a thumbnail, until they press play, which
     builds the player (youtube-nocookie; Vimeo with do-not-track). The same press plays it in
     the preview. A cover you upload yourself is never replaced by a fetched one, and removing
     a cover sticks until the address changes to another video. If the cover fetch fails, the
     video is still added, a plain field shows, and a note says so. For image, file, and video blocks the file or address control sits at the top
     of the sidebar, above the style inspector, and the panel opens scrolled to that top.
     Clicking an empty image or file block (or
     pressing Enter on it) opens the same file picker as its Add button. On a touch screen
     the first tap on an image, file, video, or card opens its panel at once (hover would
     otherwise eat that tap), and an empty image or file opens the panel only, since iOS
     blocks a picker opened programmatically; the Add button at the top of the panel is
     the tap that opens Photos or Files. An empty video block
     carries its own address field, applied with Enter or **Add video**, with invalid addresses
     refused in place. A Vimeo vanity address (vimeo.com/username/video-name, no numeric id) is
     looked up at Vimeo when applied and stored in its numeric form; that lookup and the
     one-time cover fetch are the only times the pasted address is sent anywhere. Both are added by hand only:
     the AI never writes them, the revise prompt never shows them, and a revise leaves them
     untouched. They move, resize, caption, and delete like images.
   - Hover over a block, or Tab to it, to see a **width** bar, **Add break before** and **Options**.
     For a text block, Options offers a **Style** section (see below) and **Remove**. Removing always asks first.
     Options also opens the drawer to that block's card in Page settings.
     Options has a **Break before this** checkbox for text blocks and images too.
   - A **break** makes that block start a new row. Where one exists, a dashed green line with
     **Row break** and a **Remove break** button sits between the rows. It is there only while you edit, and
     is never in the zip or the published site. Removing a break never asks first; add it again if you change your mind.
   - The subtitle line under the headline is editable too (an empty one shows a hint).

Edits save as you type, show up in the preview and Page settings, and are used by the zip and by
GitHub publishing. Picking another file for an image replaces it in place.

**Draft methods.** The expanded method card opens with a short explainer:
a "Choose a writing method" heading, then let AI draft from your answers to edit from
there, or write each page yourself, staying in control of the final
copy either way. It shows at the first-run gate and in the
change-method view, not on the collapsed card. A new site opens the
left drawer to method selection only, Robot expanded and marked
Recommended for a Gemini API key, with no radio selected until a
method works. Copypasta and Animal
proceed to the questions at once.
Robot and Nerd setup expand inside their option rectangles as
accordions, never in a floating dialog; clicking an expanded header
collapses its small controls without changing the working radio, and
their radios select only after connecting. Connected
Robot shows a curated three-model menu (Flash-Lite recommended, Flash,
Helium) with free-allowance notes; changing model applies at once and
the choice is stored in this browser. A stored model Google later
retires resolves to the recommended model, and a model-not-found draft
error offers that switch. Disconnect erases the Gemini key (or Ollama
choice) and selects Copypasta. **Animal mode.** No AI: **Make page from my answers** places the
answers by rule. Home: the value line headlines, the second line
subtitles, clients wanted lists, the hero description becomes an
image slot. About: credential subtitles, who-you-are intros, headed
sections for who you help, services and tools as lists, background,
and the personal line as lead text. Contact: location subtitles,
how-projects-start intros, email and links become links. Case study:
project name headlines, client and year subtitle, role intros, then
headed sections (problem, real problem, constraints, research,
concepts, CAD, manufacturing, outcome, results as lead text,
testimonial); described images become slots near the section they
sound like. Inside any answer, blank lines split paragraphs, Markdown
headings/lists/bold/italic/links are honored, a short standalone line
or a "Label:" line becomes a heading, comma lists become lists in
list-like answers, bare addresses become links, and a metric line is
promoted to a lead Results block. Markdown is never required and
words are never rewritten; steering and must-stay-private answers
never publish. Pasted writing splits by the same rules. Updating
from changed answers or writing merges against hand edits exactly
like an AI revise: hand edits stay, conflicts are named for the
person to choose, and Un-edit restores the parser's original.

Older projects with work under way keep
Copypasta rather than meeting a key prompt; a saved key or Ollama model
with no project method selected is adopted as connected.

**Text style.** Each text block can have a heading level and a body style, set in its Options
panel in Preview. **Heading level** is H2 (the default), H3 or H4, and
is only offered when the block has a heading. The page headline is always the one H1, and a heading
can only go one level deeper than the heading before it, so the first heading is always H2 (a stored
level that would skip one is shown one level shallower). H3 and H4 use smaller heading sizes
(`pc-h5`/`pc-h6`), so they read as sub-headings under the H2. **Body text** is Normal,
Lead (larger) or Small. No custom CSS is added. The intro under
the headline has its own style and has no heading/body picker; like the headline and
subtitle it is a block in the header section (below), with the full inspector. These are hand edits like the others: they save, show live,
survive Revise with AI, stay on the same block when an earlier block is removed, and export with the same markup.

**Removing things.** An image or a text block removed in Preview is gone from the preview, the
Page settings, the zip and GitHub publish. Removals are saved with the page and count as hand edits:
if a later "Revise with AI" reply brings a removed block back, it is left out again (text blocks
are matched by heading or text), and the revise prompt tells the AI what you removed. Removing a
text block renumbers the blocks after it, and your hand edits move with their blocks. Images that
sat on the removed text move up to the block before it. The intro under the headline cannot be
removed, and neither can a page's last text block. There is no undo. Removing an image also
deletes its uploaded file.

**Image outline.** Every image is drawn with a thin medium-gray border (1px, `#8a8a8a`, the CSS
variable `--pc-image-outline`). The border sits on the image itself, not on the card or column,
and it follows the corner setting from Site style (square, soft, or round). The **Outline**
checkbox (in an image's Options panel, or under "More" in Page settings) turns it off for that one image. It is on by default, including for
pages saved before this existed and for a new AI reply that leaves the field out. The same
border is used in the preview, the downloaded zip, and GitHub publish.

**Design and Site style.** **Design**, in the bar above the preview, opens the theme
gallery in the preview pane: the six designs as live miniature home pages with fictional
sample content, each miniature scrolling in place, each card carrying a short description of what the design features and is for, the current design marked. A badge in the app header names the current design and opens this same gallery when clicked. Picking one
applies it at once and returns to your real page in the new design; there is no
see-before-committing step, and changing back is the same gallery. Escape or **Close**
leaves the gallery unchanged. The designs are Classic (dark band, card
grid; the original look), Editorial (serif, hairline rules, index of work, no band),
Gallery (exhibition: huge statement, minimal corner nav, alternating offset work at
varied widths, images field-backed by default, full-bleed image breaks on case studies),
Index (catalog: mono labels and table data, hard borders, spec-sheet intro, dense
table of work with the year shown only when the case study states one, sticky spec rail
on case studies, oversized footer name), and iDesign (product page: slim frosted nav,
centered statement intro, work as a two-column tile grid alternating white, light-gray,
and black fields with "Learn more" pill actions and oversized images, no Work heading,
home-page text centered, body text on other pages left-aligned, quiet gray footer), and
Darkroom (photography first: quiet intro with the headline in the brand color, work as a
full-bleed image grid with 2px seams and no text at rest, hover or keyboard focus darkening
a tile with a brand-tinted overlay to reveal the white title and card text, touch devices
showing the text on a bottom scrim, full-width images breaking edge to edge).
A brand-new site opens on that same gallery instead of a blank page. Picking one sets it
as the site's design and shows the sample full size; the first answer replaces the sample
with the real preview, and sample content is never saved, published, or exported. **Start
with a blank page instead** skips the gallery for writing by hand.
A design first shows as it was designed, with its own fonts and colors; make it yours afterward
in **Site style**. Each design keeps its own fonts, colors, and tweaks, so switching back
restores them. Text, layout, images, hand edits, and the formatting inside your writing are
shared by every design and never move. **Site style**, beside **Design**, slides in from the
right with fonts and colors only. Light and Dark icon buttons switch the design's colors only, never its fonts or corners; each design remembers its mode, and both palettes meet WCAG AA contrast (body text AAA). You can also set the primary color, page
background, text color, brand color (the band and footer in Classic, the nav bar in
iDesign, the wordmark, footer name, and rules in Editorial, Gallery, and Index), heading font, body font,
and corners (square, soft, or round). **Reset to default** puts the original look back.
Source Sans, Source Serif and DM Sans load from Google Fonts, so visitors' browsers will
contact Google. System fonts and Georgia don't. If a color is hard to
read on the page background (WCAG AA, 4.5:1), the drawer says so beside that field,
naming light or dark mode, and offers the nearest passing color, same hue, as a
clickable highlight chip; clicking it applies that color. Brand color where it is a
field (Classic band, iDesign nav) never warns, because the letters on it adapt;
where it paints as ink (wordmark, rules, Darkroom headline) it warns and recommends
like the other fields. Colors are never
adjusted for you; the exact hex you pick is what paints. **Done** or a click
outside keeps everything; ×, Escape, or **Cancel** discards it.

**Inspector.** Selecting a block (its **Options** button, clicking an image or a home
card, or the headline, subtitle, or intro block) replaces the left
panel with that element's inspector; **Back**, Escape, the ×, empty preview space, or a
click outside restores the panel as it was. Style controls sit above the block's existing
Options. Text gets size, tracking, leading, alignment, color, space before/after, padding,
background, corner radius, and full-width bleed background (wide screens only; it derives
away on phones). Images get radius, border, treatment (plain, framed, field-backed), and
caption size/italic/alignment; the treatment control starts at the design's default
(Gallery: field-backed, so an explicit Plain is a real override there). Home cards,
Editorial index rows, Gallery exhibits, Index table rows, and iDesign tiles share one override per
case study. Edits apply live and save at once, like hand edits; there is no Done. A dot
marks each changed value, with a per-property **Reset** and a per-element **Reset all**.
Overrides are absolute values stored in the active design's stash
(`designs[active].elements`, keyed `text:<sectionId>`, `image:<imageId>`, `file:<fileId>`,
`video:<videoId>`, `card:<slug>`,
`head:<pageId>:<field>`), so switching designs sets them aside and switching back restores
them. AI revise never touches them, Undo Edits does not reset them, and deleting a block
deletes its overrides in every design. Values are clamped to sane ranges (tracking no
tighter than -0.04em); low contrast warns, never blocks. Published pages carry the same
inline styles as the preview; no editing markup ships.
**Header section.** The headline, subtitle, and intro are blocks in their own header
row, editable like body blocks: hover outline, width slider and drag handle, move
within the row, and the full inspector (type, space, color, background, padding,
radius, bleed). The **+** zone under the header adds a text, image, file, or video
block into that row; body blocks can be dragged in, and added blocks dragged back
out, but the headline, subtitle, and intro stay in the header so their roles (the
h1, the details line, the intro) survive. Body blocks never wrap onto the header
row, and the navbar is its own thing, never a column in it. Each design's intro
composition is the row's default layout; a width you set replaces that field's
default span and carries across designs, while style fiddles stash per design.
The layout is stored on the page as `header` (item order plus field widths; added
blocks are referenced by id and marked hand-added), only once you fiddle with it,
so untouched pages render as designed. The AI never sees or writes it; a revise
keeps it and the blocks in it.

**Widths and rows.** Width is a number of grid columns, 1 to 12, at desktop size
(`pc-w-N` in a 12-column CSS grid; always full width on phones). The preview shows a 12-segment
bar on each block: the label shows the width as a reduced fraction (1/12, 1/6, 1/4, 1/3, 5/12, 1/2, 7/12,
2/3, 3/4, 5/6, 11/12, or Full), and each segment is a hotspot. Hovering a segment previews
that fill and shows a tooltip ("1/2 width", or "Full width" for 12); clicking it, or using
Left, Right, Home and End on the focused bar, sets the width. Blocks flow left
to right and share a row while their widths add up to 12 or less, so 1/3 + 2/3, 1/2 + 1/2 or
1/4 + 1/4 + 1/2 sit side by side; the next block that does not fit starts a new row.
Defaults: full, gallery images a third, hero images always full. Saved pages from before this
used `"full"`, `"half"` and `"third"`; they are converted to 12, 6 and 4 when loaded. An older
saved `newRow` flag is dropped: blocks wrap only when they do not fit.

**Breaks.** A break is a hand edit on one text block or image that makes it start a new row, even
when it would fit beside the block before. It is stored as `"breakBefore": true` on that section or
image (only when on; removing it deletes the field). The built site uses the same grid
rows as always (one `pc-row` per row, no extra class, attribute, marker or CSS), so a break only
changes how blocks are grouped into rows. Header blocks and hero images are not part of the body rows and cannot have one. A break on a block that already starts a row has no effect (the
Preview marker says so). It is not in the AI prompt, so no fresh prompt is needed.

**Headings.** Each page's h1 is the headline alone. Details such as the client, project type and
year go in a smaller **subtitle** line under it. The site name appears only in the navbar brand
and the browser tab (`Headline | Site name`). Only the home page has the large dark header band;
other pages have a plain heading under the navbar. If a reply (or an older saved page) has a title
like `Replenishing Suppliers | Coupa Case Study | Testfolio`, the app keeps `Replenishing
Suppliers` as the headline, moves `Coupa Case Study` to the subtitle and drops the site name.

## Revising with AI without losing your edits

- Once a page's reply is accepted, its **answers lock** (read-only, with a note). **Unlock
  answers** to change them. If answers differ from the ones the page was written from, a notice
  says the page may be out of date and offers **Revise with AI**.
- Step 2 in Build with AI becomes **Revise with AI**: an optional "What should change?" box and
  a revise prompt to copy. The prompt holds the current page JSON (with your hand edits), the
  list of fields you edited, the changed answers (was / now), your instructions, a rule to keep
  hand-edited fields unless your instructions say otherwise, and a request for the full page in
  the same `portfolio-page` format. The original prompt is still available under a fold.
- The app records which fields you edit by hand (headline, subtitle, each section's heading,
  text, width and break, each image's text, width, break and outline, facts, slug, menu label...).
  When you paste a revised reply it merges **field by field**: fields you did not touch take the
  AI's new values, and fields you edited keep yours. Where the AI wanted something different for a
  field you edited, a review list shows both versions with **Keep mine** / **Use AI's**, plus
  **Keep all mine** and **Use all of the AI's**. Accepting a reply locks the answers again.
- Images are matched by `id`, so attached photos stay put. If the AI removes a section you had
  edited, the app says that edit could not be kept.
- Pages edited by hand in an older version (before field tracking) still ask before replacing.

## Run it locally

Needs [Node.js](https://nodejs.org/) 22 or newer (24 recommended).

```sh
git clone https://github.com/gmdavisux/portfolio-coach.git
cd portfolio-coach
npm install
npm run dev          # open the URL it prints (http://localhost:5173)
```

Click **Load example** in the top bar to see it filled in with a fictional consultant.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests for the core (prompt, extractor/validator, blocks and widths, edit operations, site style, renderer, zip, publish with a mocked GitHub) |
| `npm run build` | Type-checks and builds the static app into `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm run smoke` | Headless-browser test of the built app (needs Chrome; set `CHROME_PATH` if it isn't found). Run `npm run build` first |
| `npm run example` | Regenerates `examples/pocket-loop/` (answers → prompts → sample replies → site) |

## Publishing to GitHub Pages (v0)

The simplest thing that works, with no server:

1. Create a free GitHub account and a **public** repository, ideally named
   `yourname.github.io` (then the site lives at `https://yourname.github.io/`).
   Any other name works too (`https://yourname.github.io/reponame/`).
2. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new):
   *Only select repositories* → that one repo; permissions **Contents: Read and write** and
   **Pages: Read and write**; set an expiry.
3. In the app, go to **Download or publish**, enter your username, the repo and the token,
   and press **Publish**. The app makes **one commit** with the whole site through GitHub's
   Git Data API, and switches Pages on if it is off.

**Token safety.** The token goes only to `api.github.com`. It is kept in memory unless you tick
"Remember the token", in which case it is stored in this browser's `localStorage`, readable by
anyone using that browser profile or by a malicious extension. Scope it to one repo and give it
an expiry.

The app writes `benchdog-works.json` into the site repo. It lists the files the app generated,
so the next publish can remove pages you deleted. The app never deletes files it did not write.

**Later:** replace the pasted token with GitHub's OAuth device flow or a GitHub App, so
designers sign in with a button. That needs a tiny server or proxy (GitHub's OAuth endpoints
do not allow browser CORS calls), so it is out of scope for v0.

Prefer not to use a token? **Download site (.zip)** always works: unzip it and upload the
files to the repo through github.com's "Add file → Upload files".

## How it is built

Plain TypeScript, built with Vite. No UI framework and no runtime dependencies.

```
src/core/            pure, unit-tested logic (no DOM)
  questions.ts       the fixed questions per page type (required / optional)
  prompt.ts          the prompt template and builder
  extract.ts         finds the ```portfolio-page block, parses and validates schemaVersion 1
  markdown.ts        the limited Markdown allowed in section bodies (escaped, safe links only)
  remove.ts          removing an image or text block, and keeping it removed through a revise
  render.ts          page renderer, nav, home grid, sitemap, 404, buildSite()
  design.ts          presets as data, per-design stash, switching
  site-css.ts        Benchdog's own stylesheet for generated sites (Classic + Editorial + Gallery + Index + iDesign, no framework)
  style.ts           Exact chosen colors, derived secondary colors, and the generated stylesheet
  inspector.ts       Per-element style overrides: sanitize, stash, reset, inline styles
  zip.ts             dependency-free zip writer
  publish.ts         one-commit publish via the GitHub REST API (fetch is injectable)
  example.ts         EXAMPLE DATA: fictional consultant and the Pocket Loop case study
src/app/             the browser UI (main.ts, preview-panel.ts, store.ts, app.css)
tests/               vitest unit tests
scripts/             build-example.ts, smoke.ts (headless Chrome via playwright-core)
examples/pocket-loop worked example, including the generated site
```

Generated sites follow the structure of usersimple.com (fixed dark navbar, dark hero
band with a key-facts strip, case-study sections), but every page is a real file instead of
being rendered at run time from `?page=`. That gives each page its own address, title, and
link preview, and search engines can see it.

Your answers, page copy, and images are saved in your browser (localStorage + IndexedDB), so
they survive a reload. They are not synced anywhere.

## Hand-back schema notes

`schemaVersion` 1, as in the Notion plan, plus optional fields: `subtitle` on the page; `width`
(1–12 columns) on each section and image; and `description`, `caption` and
`outline` on each image; `breakBefore` (boolean) on each section and image; and `headingLevel` (2, 3 or 4) and `bodyStyle` (`"normal"`, `"lead"` or
`"small"`) on each section. `headingLevel` is ignored on a section with no heading. A
`headingLevel` or `bodyStyle` that is not one of those is ignored with a plain warning (`"h3"`
and `"Lead"` are accepted). Like `outline` and `caption`, these are not in the AI prompt. They are in
the page JSON that Revise with AI sends back, so the AI keeps them. `caption` is a short line shown under the image; leave it out or empty for none. `outline` may be `false` to turn that image's gray border off. If `outline` is
missing, or is anything other than a clear no, the border stays on.
`purpose` and `pageType` are matched forgivingly, with a warning explaining any correction.
`width` accepts numbers, fractions (`"2/3"`), percentages (`"75%"`), the old words and phrases
like "two thirds"; anything unreadable becomes the default, with a warning. Titles containing
`|` parts or the site name are cleaned (see Headings). A `newRow` field in an older reply or
saved page is dropped with no warning (it is not turned into `breakBefore`). `breakBefore` is not in the AI
prompt; an AI reply or saved page may carry `"breakBefore": true`, which is kept, while `false`
is the same as leaving it out, an unreadable value is ignored with a warning, and one on the intro or a hero image is ignored. Saved projects and replies from before
these fields existed still load. The Notion spec has not been updated with these fields.

## Known gaps in v0

- The questions are still the industrial design consulting set. You can name a different kind
  of work and the prompt will use it, but photographers and builders do not have their own
  questions yet. Site style is one look for the whole site (not per page),
  with a short list of fonts and no way to upload your own.
- The contrast notes check primary, text, and brand ink against the page background
  at WCAG AA 4.5:1, in the current light or dark mode. Each warning offers the
  nearest passing color as a clickable highlight chip; brand as a field (Classic,
  iDesign) does not warn. They never change the chosen
  color on their own. They do not check images or buttons.
- Source Sans, Source Serif and DM Sans load from Google Fonts when you choose them, so visitors'
  browsers will contact Google. System fonts and Georgia don't, and work offline.
- Blocks cannot be reordered or added by hand yet; they can be removed, with no undo. Order comes from the AI's sections.
- Hand-edit tracking for sections and facts is by position: if a revised reply inserts or removes
  a section before one you edited, your edit lands on whichever section now sits at that position
  (the review list shows both versions, so you can spot it).
- Text style is limited to the heading level (H2 to H4) and three body styles. There is no per-word styling beyond bold, italic, links, and color.
- In-place preview editing covers text, and images (upload, caption, alt text, outline, remove). Removing is also offered for text blocks; their text is edited by clicking it. Blocks still cannot be added back or reordered.
- No import of an existing site or of `benchdog-works.json` back into the app, so work lives
  in one browser. Clearing site data loses it (the published repo keeps a copy of the answers
  in `benchdog-works.json`).
- Images are used as uploaded (no resizing or compression yet). Keep them under ~1 MB each.
- The contact "resume / capability sheet" question takes a link, not a file upload.
- No automatic link check of published pages; the 404 page links home using the site address.
