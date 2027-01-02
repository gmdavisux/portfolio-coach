# Benchdog Works (v0.9)

Build a portfolio site by answering questions. An AI drafts the copy, or you
write it yourself. You edit everything in place, then download the site as a
zip or publish it to GitHub Pages. No code, no account, no server. Your work
is saved in your browser.

Try it: [usersimple.com/portfolio-coach](https://usersimple.com/portfolio-coach/)

![Starting Benchdog Works: questions on the left, live preview on the right](docs/screenshots/start.png)

## How to use it

1. **Pick how to draft text.** On a new site the left drawer shows only
   this choice, with Robot expanded first. Change anytime later.
   - **Connect with an API key** (Robot mode, recommended): drafting happens in the app.
     Paste a free Gemini API key in place; the radio selects only once
     connected. Then pick from three curated Gemini models, with the
     recommended Flash-Lite first for its larger free allowance. The key
     and model choice stay in your browser.
   - **Paste my facts into an AI** (Copypasta mode): no setup. The app
     builds a prompt, you paste it into ChatGPT, Claude, or any AI you
     choose, then paste the reply back.
   - **Use AI on this computer** (Nerd mode): needs Ollama set up, and the
     app running locally. Setup expands in place like Robot. Your answers
     stay on this computer.
   - **Write it myself** (Animal mode): no AI. Your answers become the
     page by rule (see step 3). Switch later anytime.
2. **Answer the questions** for each page: Home, About / Services, case
   studies, Contact. Use the page menu at the top left to switch pages and
   add new ones. Say what kind of work you do and how you present (employee,
   consultant, or either); the questions and the AI's voice follow from that.
   You only build the pages you want. A page you never start is not counted
   against you.
3. **Draft the page.** Copy the prompt into your AI and paste the reply back,
   let a connected mode draft in place, or in Animal mode press **Make page
   from my answers**: known answers land in the headline, subtitle, intro,
   and headed sections, described images become slots to fill, and free
   text is split by rule (blank-line paragraphs, Markdown or short-line
   headings, lists, metric lines as Results). Markdown is honored, never
   required, and your words are never rewritten. Guesses are yours to
   review and edit in the preview; updating from changed answers keeps
   hand edits and names conflicts, like an AI revise. The app checks every reply against
   a strict schema and lists anything missing in plain words. It never
   invents facts. Missing proof becomes a question for you, not a guess.
4. **Edit in the preview.** Click any text to edit it. Select words to make
   them bold or italic, add a link, or change their color. Hover a block for
   its settings, width, drag handle, and insert controls. Click an image to
   replace, caption, describe, outline, or remove it. The insert controls
   also add a **file download** (a PDF or document up to 10 MB, shown as a
   download card) and a **video** (a YouTube or Vimeo address, shown
   click-to-play under a cover fetched once from the provider and stored
   in the project, or your own cover image; nothing loads from the
   provider until play is pressed, in the preview or on the published
   page). An empty
   image or file block opens the file picker when clicked; an empty video
   block takes its address right in the block. Your hand edits are
   tracked and protected: when the AI revises, your words stay yours, and
   where the AI disagreed you choose. Changed your mind about an edit?
   Un-edit restores the AI's original wording.
5. **Style the site.** **Design**, in the bar above the preview, opens a
   gallery of the six designs (Classic, Editorial, Gallery, Index, iDesign, Darkroom)
   as live miniatures with sample content, each card saying what the design is for; picking one applies it at once, and a badge in the header names the current design (clicking it opens the same gallery),
   and you can always change back the same way. **Site style** sets colors,
   fonts, and corners for the whole site, with a contrast check that warns
   when text would be hard to read. Each design keeps its own fonts, colors,
   and tweaks; your text and layout stay put when you switch. Selecting a
   block opens its inspector in the left panel: fiddle with that one
   element's size, spacing, color, or corners. The headline, subtitle,
   and intro are blocks too, in their own header row: resize them, move
   them, or add an image or text block beside them. Fiddles belong to the
   design you made them in, apply at once, and reset per property or all
   at once; the AI never touches them.

   ![Site style panel: light/dark, colors, fonts, corners](docs/screenshots/site-style.png)

6. **Publish.** **Publish Site** downloads the finished site as a zip, or
   publishes it straight to GitHub Pages. Tick **Export as editable** to
   include a password-protected copy of your project with the site, so you
   can reopen and edit it later. The plain project file is never bundled
   without that password.

   ![Publish Site: download a zip or publish to GitHub Pages](docs/screenshots/publish.png)

The site is built deterministically from templates: the AI only writes copy.
Each page is a real static file with its own title and description
(`/work/pocket-loop/`), the menu and home-page grid update on every page,
and a `sitemap.xml` is written for you.

**Try it with no commitment:** click **Load example** in the top bar to see
it filled in with a fictional consultant, Dana Reyes, and her Pocket Loop
case study.

## Privacy

Your answers, copy, and images are saved in your browser (localStorage and
IndexedDB). They survive a reload and are not synced anywhere. The hosted
app has no analytics and no account.

What leaves your browser depends on the draft mode:

- **Copypasta:** nothing leaves until you paste the prompt into an AI you
  choose. What that AI does with it is between you and them.
- **Robot:** your answers and the prompt go to Google Gemini. Your API key
  stays in this browser and is sent only to Google.
- **Nerd:** answers never leave this computer.
- **Animal:** nothing leaves.

Publishing sends your finished site to GitHub, using a token you create and
scope to one repository. The token is sent only to `api.github.com`, and is
stored in your browser only if you tick Remember. Published pages are
self-contained; they load fonts from Google only if you choose a Google font,
so visitors' browsers contact Google only then.

Clearing site data loses your project, so download the project file, or
export as editable, for a backup you control.

## More detail

[docs/reference.md](docs/reference.md) holds the detailed notes on layout,
editing, revising, publishing, and how the app is built. Parts of it
describe earlier versions and may lag the app.

## Run it yourself (advanced)

Most people should use the hosted app. Running it locally is for developers,
and for Nerd mode with Ollama. Needs [Node.js](https://nodejs.org/) 22 or
newer (24 recommended).

```sh
git clone https://github.com/gmdavisux/portfolio-coach.git
cd portfolio-coach
npm install
npm run dev
```

Open the URL it prints. Add `-- --host` to reach it from another device on
your network. Note that browser storage is per address, so a project saved
on localhost is not the same project as one saved at the network address.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run build` | Type-checks and builds the static app into `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm run smoke` | Headless-browser test of the built app. Run `npm run build` first |

The app is plain TypeScript built with Vite. No UI framework and no runtime
dependencies. Icons are [Lucide](https://lucide.dev/icons), copied in as
paths. The repository and folder still carry the old name, portfolio-coach;
renaming them to Benchdog Works is pending.

## License

MIT. See [LICENSE](LICENSE).
