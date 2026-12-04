# Portfolio Coach (v0)

A small web app that helps an **industrial design consultant** build a portfolio site
without writing code, and without any AI built into the app.

1. **Answer fixed questions** for a page (Home, About / Services, Case study, Contact).
2. **Copy the prompt** the app builds and paste it into any AI you already use
   (ChatGPT, Grok, Claude…). The AI may ask up to three clarifying questions first.
3. **Paste the AI's reply back.** The app finds the ```` ```portfolio-page ```` block
   (chatter around it is fine), checks it against a strict schema, and lists anything
   missing in plain words. It never guesses.
4. **Attach images** for the shots the AI suggested, or leave a visible placeholder.
5. **Preview**, then **download the site as a zip** or **publish it to GitHub Pages**.

The site is built deterministically from templates: the AI only writes copy. Each page is a
real static file with its own title and description (`/work/pocket-loop/`), the menu and
home-page grid update on every page, and a `sitemap.xml` is written for you.

The spec lives in the Notion plan, section "v0: Prompt hand-off version (Dec 4)".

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
| `npm test` | Unit tests for the core (prompt, extractor/validator, renderer, zip, publish with a mocked GitHub) |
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

The app writes `portfolio-coach.json` into the site repo. It lists the files the app generated,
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
  render.ts          page renderer, nav, home grid, sitemap, 404, buildSite()
  site-css.ts        theme for generated sites (on top of Bootstrap 5.3 from the CDN)
  zip.ts             dependency-free zip writer
  publish.ts         one-commit publish via the GitHub REST API (fetch is injectable)
  example.ts         EXAMPLE DATA: fictional consultant and the Pocket Loop case study
src/app/             the browser UI (main.ts, store.ts, app.css)
tests/               vitest unit tests
scripts/             build-example.ts, smoke.ts (headless Chrome via playwright-core)
examples/pocket-loop worked example, including the generated site
```

Generated sites follow the Bootstrap structure of usersimple.com (fixed dark navbar, dark hero
band with a key-facts strip, case-study sections), but every page is a real file instead of
being rendered at run time from `?page=`. That gives each page its own address, title, and
link preview, and search engines can see it.

Your answers, page copy, and images are saved in your browser (localStorage + IndexedDB), so
they survive a reload. They are not synced anywhere.

## Known gaps in v0

- Industrial design consulting only; one theme; no color or layout controls yet.
- No import of an existing site or of `portfolio-coach.json` back into the app, so work lives
  in one browser. Clearing site data loses it (the published repo keeps a copy of the answers
  in `portfolio-coach.json`).
- Images are used as uploaded (no resizing or compression yet). Keep them under ~1 MB each.
- The contact "resume / capability sheet" question takes a link, not a file upload.
- No automatic link check of published pages; the 404 page links home using the site address.
