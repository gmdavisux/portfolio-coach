// Headless smoke test of the BUILT app (run `npm run build` first).
// Flow: fill answers -> copy prompt from its faded preview -> Page settings opens for an
// unbuilt case study (remove lives there) -> paste without a block (hint only) -> bad reply
// pasted (friendly errors, no check button)
// -> good reply -> Questions collapse as COMPLETED (Show, Unlock to Edit, Cancel Edit) -> the
// "Pages & controls" drawer opens and closes (button, Escape, reload) -> replace an
// image in Page settings -> edit text and set widths in the Preview -> Page settings shows the same
// edits -> each Page settings control works -> download zip from Publish Site in the drawer and check the built
// HTML -> reload keeps the edits -> revise the draft merges -> Options panel opens the drawer at its block.
// Uses an installed Chrome via playwright-core. Set CHROME_PATH to override.
// It never touches GitHub: the publish button is only clicked with empty fields.
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EXAMPLE_ANSWERS, EXAMPLE_REPLIES } from '../src/core/example.ts';
import type { PageType } from '../src/core/types.ts';

const ART = resolve('smoke-artifacts');
rmSync(ART, { recursive: true, force: true });
mkdirSync(ART, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
if (!CHROME) throw new Error('No Chrome found; set CHROME_PATH.');
if (!existsSync('dist/index.html')) throw new Error('Run `npm run build` first.');

const PORT = 4179;
// Detached on POSIX so the whole group can be killed at the end: npx
// leaves the vite grandchild holding the stdio pipes, and killing npx
// alone leaves this process hanging after the last step.
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: process.platform !== 'win32' });
const step = (m: string) => console.log(`✓ ${m}`);
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(`FAILED: ${msg}`); }
const widthValue = async (loc: { getAttribute: (name: string) => Promise<string | null> }) => (await loc.getAttribute('aria-valuenow')) ?? '';
const setWidth = (loc: { locator: (sel: string) => { click: () => Promise<void> } }, cols: number) => loc.locator(`[data-cols="${cols}"]`).click();
/** The sample case-study reply, with a leftover newRow on a half-width block that would otherwise share a row. */
function caseStudyReplyWithLegacyNewRow(): string {
  const o = JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
  o.sections[2].newRow = true;
  return '```portfolio-page\n' + JSON.stringify(o, null, 2) + '\n```';
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/`)).ok) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('preview server did not start');
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  await waitForServer();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // No native dialogs anywhere: confirmations are in-app (confirm-modal).
  await page.goto(`http://localhost:${PORT}/`);
  await page.getByText('Benchdog Works').first().waitFor();
  step('app loads');

  /** Go to a page through the page-name dropdown: started pages are listed
   *  directly (nav-<type>); unstarted standard pages live under the
   *  Add New Page submenu (add-<type>). */
  async function openPageMenu() {
    if (!(await page.getByTestId('page-menu-list').isVisible().catch(() => false))) {
      await page.getByTestId('page-menu').click();
      await page.getByTestId('page-menu-list').waitFor();
    }
  }
  async function goPage(t: string) {
    await openPageMenu();
    const listed = page.getByTestId(`nav-${t}`).first();
    if (await listed.isVisible().catch(() => false)) { await listed.click(); return; }
    await page.getByTestId('add-menu').click({ force: true });
    // An unstarted case study is not listed and has no add-<type> item;
    // New case study is the only way in (it lands on that draft).
    if (t === 'caseStudy') { await page.getByTestId('add-case').click({ force: true }); if (await page.getByTestId('page-menu-list').isVisible().catch(() => false)) await page.getByTestId('page-menu').click({ force: true }); return; }
    await page.getByTestId(`add-${t}`).click({ force: true });
  }
  /** Add a case study through the dropdown's Add New Page submenu. */
  async function addCase() {
    await openPageMenu();
    await page.getByTestId('add-menu').click({ force: true });
    await page.getByTestId('add-case').click({ force: true });
    // Adding a case study leaves the dropdown open; close it so it does
    // not intercept later clicks.
    if (await page.getByTestId('page-menu-list').isVisible().catch(() => false)) {
      await page.getByTestId('page-menu').click({ force: true });
    }
  }

  /** Pick a design on a started site: Design button opens the gallery
   *  (sample miniatures), clicking applies at once and returns to the
   *  real preview. */
  async function pickDesign(id: string) {
    await page.getByTestId('designs').click();
    await page.getByTestId('theme-gallery-empty').waitFor();
    await page.getByTestId(`theme-${id}`).click();
    await page.waitForFunction((d) => {
      const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
      return !!doc?.body && doc.body.className.includes(`pc-design-${d}`) && !doc.body.textContent?.includes('Maya Chen');
    }, id);
  }

  /** Every media panel (image, card, file, video) puts its source
   *  control first in the panel body, above Style, and opens scrolled
   *  to that top so Add/Replace is the first thing seen. */
  const assertSourceAtTop = async (p: typeof page, what: string) => {
    assert(await p.evaluate(() => {
      const source = document.querySelector('[data-testid="panel-source"]');
      const body = document.querySelector('.pcp .dlg-body');
      const inspector = document.querySelector('[data-testid="inspector"]');
      if (!source || !body) return false;
      const s = source.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return body.firstElementChild === source
        && body.scrollTop === 0
        && s.top >= b.top - 1 && s.top < b.bottom
        && (!inspector || s.top < inspector.getBoundingClientRect().top);
    }), `${what} source sits first at the top of the sidebar, above Style, panel opened at the top`);
  };

  /** Robot/Nerd controls sit inside their option rectangle, below its
   *  header, at the small control size. */
  const assertDraftAccordion = async (panelTestId: string, optionTestId: string, what: string) => {
    assert(await page.evaluate(({ panelTestId, optionTestId }) => {
      const option = document.querySelector<HTMLElement>(`[data-testid="${optionTestId}"]`);
      const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`);
      if (!option || !panel || panel.parentElement !== option) return false;
      const o = option.getBoundingClientRect();
      const p = panel.getBoundingClientRect();
      const controls = [...panel.querySelectorAll<HTMLElement>('input, select, button')]
        .filter((el) => !el.classList.contains('gemini-model-option'));
      return option.classList.contains('expanded')
        && p.left >= o.left - 1 && p.right <= o.right + 1
        && p.top > o.top && p.bottom <= o.bottom + 1
        && getComputedStyle(panel).borderTopWidth === '1px'
        && controls.length > 0
        && controls.every((el) => el.getBoundingClientRect().height <= 32.5
          && parseFloat(getComputedStyle(el).fontSize) <= 13.5);
    }, { panelTestId, optionTestId }), `${what} controls are small and inside the expanded option rectangle`);
  };

  // First run: drawer open, only method selection, Robot expanded and
  // unselected until connected. No questions or control tabs yet.
  assert(await page.getByTestId('draft-mode-card').isVisible(), 'the draft method card shows first');
  assert((await page.getByTestId('draft-method-explainer').count()) === 1, 'method explainer shows once at the first-run gate');
  assert((await page.getByTestId('draft-method-explainer').innerText()).replace(/\s+/g, ' ').trim() === 'Choose a writing method Let AI draft from your answers to edit from there, or write each page yourself. Either way, you stay in control of the final copy.', 'method explainer uses Gary exact wording');
  assert(await page.evaluate(() => {
    const card = document.querySelector('[data-testid=draft-mode-card]')!;
    const explainer = document.querySelector('[data-testid=draft-method-explainer]')!;
    const firstOption = document.querySelector('[data-testid=draft-option-api]')!;
    return card.firstElementChild?.contains(explainer)
      && explainer.getBoundingClientRect().bottom <= firstOption.getBoundingClientRect().top;
  }), 'method explainer sits at the top of the draft card, above the options');
  assert((await page.locator('[data-testid=draft-method-explainer] h2').innerText()) === 'Choose a writing method', 'explainer first sentence is the heading');
  assert(await page.getByTestId('drawer').isVisible(), 'first run opens the left drawer');
  assert(await page.getByTestId('robot-setup').isVisible(), 'Robot setup is expanded inline on first run');
  assert(!(await page.getByTestId('draft-mode-api').isChecked()), 'Robot radio is not selected before connecting');
  assert(await page.evaluate(() => ![...document.querySelectorAll<HTMLInputElement>('input[name=draft-mode]')].some((r) => r.checked)), 'no method radio is selected on first run');
  assert((await page.getByTestId('connect-modal').count()) === 0, 'no floating Connect Gemini dialog');
  assert((await page.getByTestId('draft-change').count()) === 0, 'no Change button at the method gate');
  assert((await page.getByTestId('draft-close').count()) === 0, 'no Close button at the method gate');
  assert((await page.getByTestId('questions-body').count()) === 0, 'questions wait until a method works');
  assert((await page.getByTestId('mode-build').count()) === 0, 'control tabs wait until a method works');
  assert(await page.getByTestId('gemini-connect').isDisabled(), 'Connect starts disabled with no key');
  await assertDraftAccordion('robot-setup', 'draft-option-api', 'Robot setup');
  const robotSetupText = await page.getByTestId('draft-option-api').innerText();
  assert(robotSetupText.includes('Free key from Google AI Studio. No Card needed.')
    && robotSetupText.includes('Key stays in your browser, sent only to Google.')
    && !robotSetupText.includes('improve its products')
    && !robotSetupText.includes('Answers go to Google Gemini'), 'Robot accordion keeps only Gary copy, no added Google terms');
  assert((await page.getByTestId('robot-recommended-badge').innerText()).trim() === 'RECOMMENDED', 'Robot option carries a Recommended badge');
  const assertRobotBadgesFit = async (what: string) => {
    assert(await page.evaluate(() => {
      const option = document.querySelector<HTMLElement>('[data-testid=draft-option-api]');
      const badges = [...document.querySelectorAll<HTMLElement>('[data-testid=draft-option-api] .draft-badges .mode-badge')];
      if (!option || badges.length !== 2) return false;
      const o = option.getBoundingClientRect();
      const [first, second] = badges.map((b) => b.getBoundingClientRect());
      return badges.map((b) => b.textContent?.trim().toUpperCase()).join('|') === 'ROBOT MODE|RECOMMENDED'
        && Math.abs(first.top - second.top) <= 1
        && first.left >= o.left && second.right <= o.right
        && option.scrollWidth <= option.clientWidth + 1;
    }), `Robot mode and Recommended badges share one uncrowded row inside the rectangle at ${what}`);
  };
  await assertRobotBadgesFit('drawer width');
  await page.screenshot({ path: join(ART, 'first-run-method.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('draft-option-api').scrollIntoViewIfNeeded();
  await assertRobotBadgesFit('phone width');
  await page.screenshot({ path: join(ART, 'first-run-method-phone.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('[data-testid=draft-option-api] .draft-option-head').click();
  assert((await page.getByTestId('robot-setup').count()) === 0, 'clicking expanded Robot rectangle collapses its controls');
  assert(!(await page.getByTestId('draft-mode-api').isChecked()), 'collapsing Robot setup does not select its radio');
  await page.locator('[data-testid=draft-option-api] .draft-option-head').click();
  assert(await page.getByTestId('robot-setup').isVisible(), 'clicking collapsed Robot rectangle expands its controls again');
  assert(!(await page.getByTestId('draft-mode-api').isChecked()), 'expanding Robot setup still does not select its radio');
  // Theme gallery: six live miniature home pages with sample content,
  // no Got it card. Picking iDesign shows the sample full size;
  // the Design button returns to the gallery; the first answer swaps in
  // the real preview, and sample content is never saved.
  assert(await page.getByTestId('theme-gallery-empty').isVisible(), 'new site shows the theme gallery at once');
  assert((await page.locator('[data-testid=theme-gallery-empty] h2').innerText()) === 'Pick a look', 'gallery heading reads Pick a look');
  assert((await page.locator('.theme-card').count()) === 6, 'gallery shows all six designs');
  for (const id of ['classic', 'editorial', 'gallery', 'index', 'idesign', 'darkroom']) {
    assert(await page.getByTestId(`theme-${id}`).isVisible(), `gallery shows ${id}`);
  }
  for (const [id, words] of [['classic', 'card grid'], ['editorial', 'Serif type'], ['gallery', 'offset exhibits'], ['index', 'Dense tables'], ['idesign', 'flat tiles'], ['darkroom', 'Full-bleed image grid']] as const) {
    assert((await page.locator(`[data-testid=theme-${id}] .theme-card-desc`).innerText()).includes(words), `${id} card describes the theme`);
  }
  assert((await page.getByTestId('theme-badge').innerText()) === '(Classic)', 'preview subheader names the current theme beside the page name on a new site');
  assert((await page.locator('.stage-title').innerText()).replace(/\s+/g, ' ').trim() === 'Home (Classic)', 'subheader reads Home (Classic)');
  assert((await page.locator('.topbar [data-testid=theme-badge]').count()) === 0, 'no theme badge left in the app header');
  assert((await page.getByTestId('empty-message').count()) === 0, 'no Got it message card');
  // Miniatures scroll in place, Gallery and Index included (Gary,
  // Dec 29), and scrolling one does not pick it. A plain click inside
  // a miniature does pick.
  for (const id of ['gallery', 'index']) {
    await page.getByTestId(`theme-${id}`).scrollIntoViewIfNeeded();
    await page.waitForFunction((theme) => {
      const doc = document.querySelector<HTMLIFrameElement>(`[data-testid=theme-${theme}] iframe`)?.contentDocument;
      return !!doc?.body && (doc.scrollingElement?.scrollHeight ?? 0) > (doc.scrollingElement?.clientHeight ?? 0);
    }, id);
    const box = await page.locator(`[data-testid=theme-${id}] .theme-thumb`).boundingBox();
    assert(!!box, `${id} miniature has a box to scroll over`);
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.wheel(0, 600);
    await page.waitForFunction((theme) => {
      const doc = document.querySelector<HTMLIFrameElement>(`[data-testid=theme-${theme}] iframe`)?.contentDocument;
      return (doc?.scrollingElement?.scrollTop ?? 0) > 0;
    }, id);
    assert(await page.getByTestId('theme-gallery-empty').isVisible(), `scrolling the ${id} miniature does not pick it`);
  }
  const galleryBox = await page.locator('[data-testid=theme-gallery] .theme-thumb').boundingBox();
  await page.mouse.click(galleryBox!.x + galleryBox!.width / 2, galleryBox!.y + galleryBox!.height / 2);
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.body.className.includes('pc-design-gallery') && doc.body.textContent?.includes('Maya Chen');
  });
  assert((await page.getByTestId('sample-bar').count()) === 0, 'no secondary sample header (Gary, Dec 29)');
  // Regression: Design button must reopen the gallery from the
  // full-size sample view (it used to do nothing there).
  await page.getByTestId('designs').click();
  assert(await page.getByTestId('theme-gallery-empty').isVisible(), 'Design button reopens the gallery from the sample view');
  await page.getByTestId('theme-idesign').focus();
  await page.keyboard.press('Enter');
  assert((await page.getByTestId('sample-bar').count()) === 0, 'picking iDesign shows no sample header');
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.body.className.includes('pc-design-idesign') && doc.body.textContent?.includes('Maya Chen');
  });
  assert(await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')!.contentDocument!;
    return doc.querySelectorAll('[data-pc-field]').length === 0;
  }), 'sample preview has no editing hooks');
  assert(await page.evaluate(() => {
    const raw = localStorage.getItem('benchdog-works.project.v1')!;
    return JSON.parse(raw).activeDesignId === 'idesign' && !raw.includes('Maya Chen');
  }), 'picking sets the active design and sample content is not saved');
  assert((await page.getByTestId('theme-badge').innerText()) === '(iDesign)', 'subheader theme updates at once after picking iDesign');
  await page.getByTestId('designs').click();
  assert(await page.getByTestId('theme-gallery-empty').isVisible(), 'Design button returns to the gallery');
  assert((await page.getByTestId('theme-idesign').getAttribute('aria-pressed')) === 'true', 'picked design is marked current');
  // Pick Classic again so the rest of the smoke runs on the default look,
  // then type from the sample view.
  await page.getByTestId('theme-classic').click();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.body.className.includes('pc-design-classic') && doc.body.textContent?.includes('Maya Chen');
  });
  // Copypasta is the low-commitment exit: it proceeds to questions at once.
  await page.getByTestId('draft-mode-paste').click();
  assert(await page.getByTestId('questions-body').isVisible(), 'selecting Copypasta shows the questions');
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('copypasta mode'), 'card collapses on Copypasta');
  assert((await page.getByTestId('draft-method-explainer').count()) === 0, 'method explainer is not repeated on the collapsed card');
  // Typing an answer starts the site and the real preview replaces the sample.
  await page.locator('[data-form] [name=name]').fill('Dana Reyes');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'typing an answer dismisses the gallery');
  assert((await page.locator('iframe[data-sample]').count()) === 0, 'sample is gone once started');
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && !doc.body.textContent?.includes('Maya Chen') && !!doc.querySelector('[data-pc-insert]');
  });
  // Short empty page: the footer pins to the bottom of the preview viewport.
  const shortFooter = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')!.contentDocument!;
    const footer = doc.querySelector('.site-footer')!.getBoundingClientRect();
    return { bottom: footer.bottom, inner: doc.defaultView!.innerHeight, scroll: doc.documentElement.scrollHeight };
  });
  assert(Math.abs(shortFooter.bottom - shortFooter.inner) < 2, `short page footer sits at the preview bottom (${JSON.stringify(shortFooter)})`);
  assert(shortFooter.scroll <= shortFooter.inner + 1, 'short page does not scroll to reach the footer');
  await page.getByTestId('draft-change').click();
  assert(await page.getByTestId('draft-change').count() === 0, 'Change expands the radio card');
  assert((await page.getByTestId('draft-method-explainer').count()) === 1, 'method explainer shows once in the change-method view');
  assert((await page.getByTestId('draft-method-explainer').innerText()).replace(/\s+/g, ' ').trim() === 'Choose a writing method Let AI draft from your answers to edit from there, or write each page yourself. Either way, you stay in control of the final copy.', 'change-method explainer uses Gary exact wording');
  assert(await page.getByTestId('draft-mode-paste').isChecked(), 'Copypasta is the checked default in the expanded card');
  assert((await page.getByTestId('draft-close').innerText()) === 'Close', 'expanded card button reads Close');
  const draftCardText = await page.getByTestId('draft-mode-card').innerText();
  assert(draftCardText.includes('Paste my facts into an AI') && draftCardText.includes('No setup. Answers go to your AI.'), 'Copypasta leads with no setup and where answers go');
  assert(draftCardText.includes('Connect with an API key') && draftCardText.includes('Free key from Google AI Studio. No Card needed.'), 'Robot uses Gary key wording');
  assert(draftCardText.includes('Use AI on this computer') && draftCardText.includes('Answers stay here'), 'Nerd names privacy and Ollama setup');
  assert(!draftCardText.includes('edit everything afterward'), 'edit-afterward reassurance is omitted');
  assert(await page.evaluate(() => {
    const selected = document.querySelector('[data-testid=draft-mode-paste]')!.closest('.draft-option')!;
    const unselected = document.querySelector('[data-testid=draft-mode-api]')!.closest('.draft-option')!;
    const radio = document.querySelector('[data-testid=draft-mode-paste]')!;
    return getComputedStyle(selected).borderColor === 'rgb(20, 117, 58)'
      && getComputedStyle(selected).backgroundColor === 'rgb(255, 255, 255)'
      && getComputedStyle(unselected).backgroundColor === 'rgb(255, 255, 255)'
      && getComputedStyle(radio).borderColor === 'rgb(20, 117, 58)'
      && radio.getBoundingClientRect().width === radio.getBoundingClientRect().height;
  }), 'selected draft option has a green border and ring on white');
  await page.getByTestId('draft-close').click();
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('copypasta mode'), 'Close collapses the card with no mode change');
  await page.getByTestId('draft-change').click();
  await page.getByTestId('draft-mode-manual').click();
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('animal mode'), 'selecting Animal saves it and collapses the card at once');
  assert(await page.getByTestId('start-paste').isVisible(), 'manual mode still offers paste my writing');
  assert((await page.getByTestId('writing-advice').count()) === 0, 'advice is not in the Build panel');
  await page.getByTestId('advice-open').click();
  assert(await page.getByTestId('writing-advice').isVisible(), 'header ? button opens the advice panel');
  assert(await page.getByText('Editing on the right').isVisible(), 'advice panel explains editing on the right');
  assert(await page.getByText('Lead with the problem and the result').isVisible(), 'advice panel shows the writing advice');
  await page.getByTestId('advice-done').click();
  assert((await page.getByTestId('writing-advice').count()) === 0, 'Done closes the advice panel');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'started site shows no gallery after a mode switch');
  await goPage('about');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'started site: another empty page shows no gallery');
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('animal mode'), 'card names Animal mode');
  await page.getByTestId('draft-change').click();
  await page.getByTestId('draft-mode-paste').click();
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('copypasta mode'), 'selecting Copypasta switches mode and collapses the card');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'started site shows no gallery after saving a mode');
  assert(await page.getByTestId('questions-body').isVisible(), 'paste mode shows the questions');
  await goPage('contact');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'a fresh empty page on a started site shows no gallery');
  assert(await page.getByTestId('questions-body').isVisible(), 'questions are open on the fresh page');
  assert((await page.getByTestId('work-type').inputValue()) === '', 'kind of work is not prefilled');
  assert((await page.getByTestId('work-type').getAttribute('placeholder')) === 'UX design, photography, illustration...', 'kind of work shows example placeholders');
  assert((await page.getByTestId('writing-advice').count()) === 0, 'paste mode keeps advice behind the header button');
  step('Robot-first method gate, Copypasta exit, theme gallery, manual mode, and mode switch work');

  const drawerOpen = async () => (await page.getByTestId('drawer-toggle').getAttribute('aria-expanded')) === 'true';
  /** Open the drawer if it is closed. */
  async function openDrawer() {
    if (!(await drawerOpen())) await page.getByTestId('drawer-toggle').click();
    await page.getByTestId('drawer').waitFor();
  }
  /** Show Page settings with every fold-out open. */
  async function settings() {
    await openDrawer();
    await page.getByTestId('mode-settings').click();
    await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('[data-testid=controls] details').forEach((d) => { d.open = true; }));
  }
  async function buildMode() {
    await openDrawer();
    await page.getByTestId('mode-build').click();
  }
  /** Show Publish Site in the left panel; the preview stays on the right. */
  async function publishMode() {
    await openDrawer();
    await page.getByTestId('mode-publish').click();
    await page.getByTestId('zip').waitFor();
  }
  /** Expand the Questions section if it is collapsed (Build showing). */
  async function showQuestions() {
    const toggle = page.getByTestId('questions-toggle');
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    await page.getByTestId('questions-body').waitFor();
  }
  /** Paste a reply the way a user does: fill, then a paste event, which auto-checks. */
  async function pasteReply(text: string) {
    const box = page.getByTestId('reply');
    await box.fill(text);
    await box.evaluate((el, t) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', t);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, text);
  }
  type Stored = { title: string; metaDescription: string; navLabel?: string; includeInNav?: boolean; slug: string;
    sections: { id?: string; heading?: string | null; body: string; width?: number; headingLevel?: number | 'none'; bodyStyle?: string; breakBefore?: boolean; handAdded?: boolean }[];
    images: { id: string; alt: string; suggestedShot?: string; outline?: boolean; purpose?: string; handAdded?: boolean; sectionIndex?: number; caption?: string; description?: string }[] };
  /** The saved case study, read from the browser's storage. */
  const saved = (type: PageType = 'caseStudy') => page.evaluate((t) => {
    const pages = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.filter((d: { pageType: string }) => d.pageType === t);
    return (pages.find((d: { content?: unknown }) => d.content) ?? pages.at(-1)).content;
  }, type) as Promise<Stored>;

  async function fill(t: PageType) {
    await goPage(t);
    for (const [name, value] of Object.entries(EXAMPLE_ANSWERS[t])) {
      if (!value) continue;
      await page.locator(`[data-form] [name="${name}"]`).fill(value);
    }
  }

  // Case study: answers -> prompt
  await goPage('caseStudy');
  assert(await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.length === 4 && p.pages.filter((x: { pageType: string }) => x.pageType === 'caseStudy').length === 1;
  }), 'New case study lands on the starter draft instead of creating a duplicate');
  assert(await page.getByText('Answer the questions above first.').isVisible(), 'prompt is gated on required answers');
  assert((await page.getByTestId('questions-status').innerText()).toUpperCase() === 'TO ANSWER', 'questions start as TO ANSWER');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'true', 'questions start expanded');
  assert((await page.getByTestId('questions-toggle').innerText()).includes('Hide'), 'the toggle offers Hide while expanded');
  assert(await page.getByTestId('questions-body').isVisible(), 'the questions body is shown before building');
  // Steering question: last in the form, optional, 3 rows, help below the textarea.
  assert(await page.evaluate(() => {
    const fields = [...document.querySelectorAll('[data-form] input, [data-form] textarea')];
    const steering = document.querySelector<HTMLTextAreaElement>('[data-form] [name=steering]')!;
    const label = steering.closest('label')!;
    const help = label.querySelector('.qhelp');
    const workLabel = document.querySelector('[data-testid=work-type]')!.closest('label')!;
    const workKids = [...workLabel.children].map((el) => el.className || el.tagName);
    return fields[fields.length - 1] === steering
      && steering.rows === 3
      && steering.placeholder === 'Mention the return on investment. Use plain language, not jargon.'
      && label.querySelector('.qtext')!.textContent!.includes('Anything to emphasize, include, or avoid?')
      && !label.querySelector('.qtext .req')
      && help?.textContent === 'Not published.'
      && steering.nextElementSibling === help
      && workKids.indexOf('INPUT') > 0;
  }), 'steering question is last, optional, with help below it');
  await page.locator('[data-form] [name=steering]').fill('Emphasize the return on investment.');
  await page.getByTestId('work-type').fill('Industrial design consulting');
  await fill('home');
  assert(await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('[data-form] [name=siteName]')!;
    const label = field.closest('label')!;
    return field.placeholder === 'Your name, unless you use a studio name'
      && label.querySelector('.qtext')?.textContent?.includes('Studio or site name')
      && !label.querySelector('.qtext .req')
      && label.querySelector('.qhelp')?.textContent === 'Blank uses your name.';
  }), 'site name is optional and explains where it appears');
  await fill('caseStudy');
  const prompt = await page.getByTestId('prompt').inputValue();
  assert(prompt.includes('Project name (required): Pocket Loop'), 'prompt includes answers');
  assert(prompt.includes('Guidance for the AI (emphasize, include, or avoid; do not publish) (optional): Emphasize the return on investment.'), 'build prompt carries the steering note as guidance');
  assert(prompt.includes('Measurable results (optional): Not provided.'), 'prompt marks skipped optional answers');
  assert(prompt.includes('Name: Dana Reyes'), 'prompt picks up the Home answers');
  assert(prompt.includes('this kind of work: Industrial design consulting'), 'prompt uses the example kind of work');
  assert(!/\{\{\w+\}\}/.test(prompt), 'prompt has no unfilled placeholders');
  assert(/Layout:[\s\S]*columns from 1 to 12/.test(prompt) && !prompt.includes('newRow'), 'prompt explains 12-column widths and does not mention newRow');
  assert(prompt.includes('"title" is the page headline only'), 'prompt asks for a headline-only title');
  step('answers produce the prompt');

  // Present as: switching audience rewords questions and reframes the prompt.
  await page.getByTestId('present-as-either').click();
  assert(await page.getByTestId('questions-body').getByText('Organization and industry').isVisible(), 'either wording replaces Client and industry');
  assert((await page.getByTestId('prompt').inputValue()).includes('open to employment or consulting'), 'either prompt carries deliberate neutrality');
  await page.getByTestId('present-as-employee').click();
  assert(await page.getByTestId('questions-body').getByText('Company or team').isVisible(), 'employee wording replaces Client and industry');
  await page.getByTestId('present-as-consultant').click();
  assert(await page.getByTestId('questions-body').getByText('Client and industry').isVisible(), 'consultant wording returns');
  step('present as switch rewords questions and prompt');

  // Step 2 prompt: faded clipped preview, Show more expands, Show less collapses.
  assert(await page.getByTestId('prompt-more').isVisible(), 'the prompt preview offers Show more');
  assert((await page.getByTestId('prompt-more').innerText()).includes('Show more'), 'the toggle reads Show more while clipped');
  assert(await page.evaluate(() => {
    const box = document.querySelector('[data-prompt-box]')!;
    const ta = box.querySelector('textarea.prompt')!;
    const cs = getComputedStyle(ta);
    return !box.classList.contains('open') && cs.maskImage.includes('linear-gradient') && ta.scrollHeight > ta.clientHeight;
  }), 'the prompt preview is clipped with a fade');
  await page.getByTestId('prompt-more').click();
  assert(await page.evaluate(() => document.querySelector('[data-prompt-box]')!.classList.contains('open')), 'Show more expands the prompt');
  assert((await page.getByTestId('prompt-more').innerText()).includes('Show less'), 'the toggle reads Show less while expanded');
  assert((await page.getByTestId('prompt').inputValue()) === prompt, 'the expanded prompt holds the full text');
  await page.getByTestId('prompt-more').click();
  assert(await page.evaluate(() => !document.querySelector('[data-prompt-box]')!.classList.contains('open')), 'Show less clips the prompt again');
  assert(await page.evaluate(() => {
    const ctl = document.querySelector('.ctl-scroll')!;
    return ctl.scrollWidth <= ctl.clientWidth + 1;
  }), 'no horizontal scroll in the drawer');
  step('the prompt preview fades, expands, and collapses');

  await page.getByTestId('copy').click();
  await page.getByText('Copied!').waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert(clip === prompt, 'clipboard holds the prompt');
  step('copy prompt puts it on the clipboard');
  await page.screenshot({ path: join(ART, '1-prompt.png'), fullPage: true });

  // Before a valid reply: no tabs, Build is showing, Page settings is off
  assert((await page.getByRole('tab').count()) === 0 && (await page.getByRole('tablist').count()) === 0, 'no tabs');
  assert(await drawerOpen(), 'the drawer starts open');
  assert(await page.getByTestId('mode-build').getAttribute('aria-pressed') === 'true', 'Build is shown first');
  assert(!(await page.getByTestId('mode-settings').isDisabled()), 'Page settings is on for an unbuilt case study, so it can be removed');
  assert((await page.getByTestId('remove-case').count()) === 0, 'Remove this case study is not in Build');
  await page.getByTestId('mode-settings').click();
  assert(await page.getByTestId('remove-case').isVisible(), 'Remove this case study lives in Page settings');
  assert((await page.getByTestId('start-over').count()) === 0, 'no Start this page over for an unbuilt page');
  assert((await page.getByTestId('controls').innerText()).includes('Page settings appear here once this case study is built'), 'unbuilt settings explain themselves');
  assert((await page.locator('.stage-title').innerText()).includes('Pocket Loop'), 'the header bar still shows the page name in unbuilt settings');
  await page.getByTestId('mode-build').click();
  assert(!(await page.getByTestId('mode-publish').isDisabled()), 'Publish Site is on before a preview exists');
  // Heading scheme: seg bar first in the ctl head, then the page name alone
  // (no PAGE/SITE eyebrow); the header bar reads "{name} \u00b7 page".
  assert(await page.evaluate(() => document.querySelector('.ctl-head')?.firstElementChild?.classList.contains('seg')), 'the button bar is at the top of the page section');
  assert((await page.locator('.ctl-heading .zone-label').count()) === 0, 'the heading has no eyebrow label');
  assert((await page.locator('.stage-title').innerText()).includes('Pocket Loop'), 'the header bar shows the page name');
  assert((await page.locator('.stage-title').innerText()).replace(/\s+/g, ' ').trim() === 'Pocket Loop (Classic)', 'the header bar reads the page name and theme');
  await publishMode();
  assert((await page.locator('.ctl-name').innerText()) === '4 pages', 'Publish Site heading shows the page count');
  assert((await page.locator('.stage-title').innerText()).replace(/\s+/g, ' ').trim() === 'Pocket Loop (Classic)', 'the header bar still labels the preview in Publish Site mode');
  assert(await page.getByTestId('mode-publish').getAttribute('aria-pressed') === 'true', 'Publish Site is selected');
  assert(await page.locator('[data-testid=drawer] .publish-view').isVisible(), 'the publish form is in the left panel');
  assert(await page.locator('[data-testid=stage] iframe.preview').isVisible(), 'the stage still shows the preview');
  assert((await page.getByTestId('nav-publish').count()) === 0 && (await page.getByTestId('back-to-preview').count()) === 0, 'no Download or publish button or Back button remains');
  await goPage('home');
  assert(await page.getByTestId('mode-settings').isDisabled(), 'Page settings stays off for an unbuilt page that is not a case study');
  assert(await page.getByTestId('mode-publish').getAttribute('aria-pressed') === 'true', 'switching pages stays on Publish Site');
  assert((await page.locator('.ctl-name').innerText()) === '4 pages', 'the page count is not clobbered by switching pages');
  assert((await page.locator('.stage-title').innerText()).replace(/\s+/g, ' ').trim() === 'Home (Classic)', 'the header bar follows the previewed page');
  assert(await page.locator('[data-testid=drawer] .publish-view').isVisible(), 'the publish form stays while the preview page changes');
  await goPage('caseStudy');
  await buildMode();
  assert((await page.locator('.stage-title').innerText()).includes('Pocket Loop'), 'back on Build the header bar is the page name');
  // An unedited page shows its shell in the preview (header, footer, one
  // insert zone) and no instruction text on the page itself.
  const preview0 = page.frameLocator('[data-testid=preview]');
  await preview0.locator('[data-pc-insert]').first().waitFor();
  assert((await preview0.locator('.pc-instructions').count()) === 0, 'no instruction block on the unedited page');
  // The header follows the project name, which refreshes on a debounce after typing.
  await preview0.getByRole('heading', { level: 1, name: 'Pocket Loop' }).waitFor();
  assert((await preview0.getByRole('heading', { level: 1 }).innerText()) === 'Pocket Loop', 'the unedited page header shows the project name');
  assert((await preview0.locator('[data-pc-insert]').count()) === 1, 'the unedited page has one insert zone');
  step('no tabs; Page settings opens for an unbuilt case study but not other unbuilt pages; Publish Site is always available');

  // Paste with no portfolio-page block: a hint, no check, nothing built.
  assert((await page.getByTestId('check').count()) === 0, 'step 3 has no check button; paste activates it');
  await pasteReply('Sure! What tone would you like for this page?');
  await page.getByTestId('reply-hint').waitFor();
  assert((await page.getByTestId('reply-hint').innerText()).includes('Not a draft reply yet'), 'a paste with no block earns a hint');
  assert((await page.getByTestId('errors').count()) === 0 && (await page.getByTestId('ok').count()) === 0, 'no check ran for a paste with no block');
  assert((await page.getByTestId('questions-status').innerText()).toUpperCase() === 'TO ANSWER', 'nothing was built by the hinted paste');
  step('pasting text with no portfolio-page block shows a hint and builds nothing');

  // Bad reply pasted -> friendly errors, page still unbuilt
  const bad = EXAMPLE_REPLIES.caseStudy.replace(/\s*"title": "[^"]*",/, '');
  await pasteReply(bad);
  await page.getByTestId('errors').waitFor();
  assert((await page.getByTestId('errors').innerText()).includes('There is no title.'), 'missing title is reported');
  assert((await page.getByTestId('questions-status').innerText()).toUpperCase() === 'TO ANSWER', 'a bad reply builds nothing');
  step('a pasted reply with a missing field shows a friendly error, no button needed');

  // Good reply pasted -> page built, tabs enabled
  await pasteReply(caseStudyReplyWithLegacyNewRow());
  await page.getByTestId('ok').waitFor();
  assert(!(await page.locator('.warnings, .errors, .ok').allInnerTexts()).join('\n').includes('newRow'), 'a leftover newRow in the reply is not shown as an error or warning');
  assert(await page.getByTestId('ai-notes').isVisible(), 'AI notes sit in an accordion at the bottom of Build');
  assert(await page.getByTestId('ai-notes-badge').isVisible(), 'unreviewed AI notes carry the warning badge');
  assert(!(await page.getByText('The AI assumed').isVisible()), 'assumptions start collapsed');
  await page.getByTestId('ai-notes').locator('summary').click();
  assert(await page.getByText('The AI assumed').isVisible(), 'expanding shows the assumptions before publishing');
  assert(await page.getByText('Open questions to consider').isVisible(), 'expanding shows the open questions too');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-notes-badge]').length === 0);
  assert((await page.getByTestId('ai-notes-badge').count()) === 0, 'expanding marks the notes reviewed and clears the badge');
  assert(!(await page.getByTestId('mode-settings').isDisabled()), 'Page settings is on');
  await page.frameLocator('[data-testid=preview]').getByRole('heading', { level: 1 }).waitFor();
  step('the sample reply validates, the preview appears on the right, and Page settings turns on');
  // Questions progression: building collapses the section as COMPLETED; Show
  // reveals locked answers; Unlock to Edit enables them; Cancel Edit reverts.
  assert((await page.getByTestId('questions-status').innerText()).toUpperCase() === 'COMPLETED', 'questions read COMPLETED once the page is built');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'false', 'building collapses the questions section');
  assert((await page.getByTestId('questions-toggle').innerText()).includes('Show'), 'the toggle offers Show while collapsed');
  assert(!(await page.getByTestId('questions-body').isVisible()), 'the questions body is hidden after building');
  await showQuestions();
  assert((await page.getByTestId('answers-notice').innerText()).includes('Answers are locked'), 'showing the questions reveals the locked notice');
  assert(await page.locator('[data-form] [name=projectName]').isDisabled(), 'answers are disabled once the page is built');
  assert(await page.locator('[data-form] [name=steering]').isDisabled(), 'the steering note locks with the answers');
  assert((await page.locator('[data-form] [name=steering]').inputValue()) === 'Emphasize the return on investment.', 'the steering note survives the build');
  assert(await page.getByTestId('work-type').isDisabled(), 'the kind-of-work field locks with the answers');
  const outcomeBefore = await page.locator('[data-form] [name=outcome]').inputValue();
  const workTypeBefore = await page.getByTestId('work-type').inputValue();
  await page.getByTestId('unlock-to-edit').click();
  assert((await page.getByTestId('answers-notice').innerText()).includes('Answers are unlocked'), 'unlocking flips the notice to unlocked');
  assert(await page.getByTestId('cancel-edit').isVisible(), 'unlocking swaps the button to Cancel Edit');
  assert(await page.locator('[data-form] [name=outcome]').isEnabled(), 'unlocking makes the answers editable');
  assert(await page.getByTestId('work-type').isEnabled(), 'unlocking makes the kind-of-work field editable');
  await page.locator('[data-form] [name=outcome]').fill(outcomeBefore + ' Cancelled edit.');
  await page.getByTestId('work-type').fill('Something else entirely');
  await page.getByTestId('cancel-edit').click();
  assert((await page.getByTestId('answers-notice').innerText()).includes('Answers are locked'), 'Cancel Edit locks the answers again');
  assert((await page.locator('[data-form] [name=outcome]').inputValue()) === outcomeBefore, 'Cancel Edit reverts the answer');
  assert((await page.getByTestId('work-type').inputValue()) === workTypeBefore, 'Cancel Edit reverts the kind of work');
  assert(await page.locator('[data-form] [name=outcome]').isDisabled(), 'answers are disabled again after Cancel Edit');
  assert((await page.getByTestId('stale').count()) === 0, 'no out-of-date notice after Cancel Edit reverts the change');
  await page.screenshot({ path: join(ART, '1b-questions-locked.png') });
  await page.getByTestId('questions-toggle').click();
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'false', 'Hide collapses the questions section by hand');
  assert(!(await page.getByTestId('questions-body').isVisible()), 'the questions body hides again');
  assert(await page.getByTestId('revise-prompt').isVisible(), 'step 2 becomes Revise the draft');
  // Each page remembers its own open/closed state for the session.
  await goPage('home');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'true', 'the unbuilt home page questions stay expanded');
  await goPage('caseStudy');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'false', 'the case study questions stay collapsed after switching away and back');
  step('questions collapse as COMPLETED after building; Show reveals locked answers; Unlock to Edit and Cancel Edit round-trip');

  // The drawer: toggle by keyboard, label and arrows, Escape, remembered across a reload
  const toggle = page.getByTestId('drawer-toggle');
  const label = async () => (await toggle.getAttribute('aria-label')) ?? '';
  assert(await label() === 'Hide controls', `open, the button is labeled Hide controls (${await label()})`);
  assert(await toggle.getAttribute('aria-controls') === 'pc-drawer', 'the button names the drawer it controls');
  const stageLeftOpen = (await page.getByTestId('preview').boundingBox())!.x;
  await toggle.focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('drawer').waitFor({ state: 'hidden' });
  assert(await toggle.getAttribute('aria-expanded') === 'false', 'closed: aria-expanded is false');
  assert(await label() === 'Show controls', `closed, the button is labeled Show controls (${await label()})`);
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'drawer-toggle', 'focus stays on the button');
  assert((await page.getByTestId('nav-publish').count()) === 0 && await page.getByTestId('site-style').isVisible(), 'Site style stays in the bar with the drawer closed; Publish Site lives in the drawer');
  const tb = (await toggle.boundingBox())!;
  assert(tb.x < 100, `closed, the button sits at the left of the bar, after the page menu (x=${tb.x})`);
  assert((await page.getByTestId('preview').boundingBox())!.x < stageLeftOpen - 200, 'the preview moves left into the room the drawer left');
  await page.reload();
  await page.getByTestId('drawer-toggle').waitFor();
  assert(!(await drawerOpen()) && !(await page.getByTestId('drawer').isVisible()), 'the drawer stays closed after a reload');
  await toggle.focus();
  await page.keyboard.press('Space');
  await page.getByTestId('drawer').waitFor();
  assert(await drawerOpen(), 'Space opens it again');
  await page.keyboard.press('Escape');
  await page.getByTestId('drawer').waitFor({ state: 'hidden' });
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'drawer-toggle', 'Escape closes the drawer and focus goes to its button');
  await page.reload();
  assert(!(await drawerOpen()), 'closed by Escape is remembered too');
  await openDrawer();
  await page.reload();
  assert(await drawerOpen(), 'open is remembered');
  await goPage('caseStudy');
  assert((await page.getByTestId('ai-notes-badge').count()) === 0, 'reviewed AI notes stay reviewed across reloads');
  step('drawer: button by keyboard, Hide/Show label, Escape, Site style reachable when closed, remembered across reloads');

  // Page settings: replace an image (twice: second pick replaces the first in place)
  await settings();
  const png = readFileSync(resolve('scripts/fixtures/hero.png'));
  const png2 = readFileSync(resolve('scripts/fixtures/hero2.png'));
  await page.getByTestId('img-hero').setInputFiles({ name: 'hero.png', mimeType: 'image/png', buffer: png });
  const heroThumb = page.locator('[data-testid=slot-hero] .thumb img');
  await heroThumb.waitFor();
  const src1 = await heroThumb.getAttribute('src');
  await page.getByTestId('img-hero').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: png2 });
  await page.waitForFunction((old) => document.querySelector('[data-testid=slot-hero] .thumb img')?.getAttribute('src') !== old, src1);
  assert((await heroThumb.count()) === 1, 'one image for the hero slot (replaced in place)');
  await settings();
  // Alt text and notes for a visible photo live in the image panel now, not Page settings.
  const frame0 = page.frameLocator('[data-testid=preview]');
  await frame0.locator('[data-pc-figure="0"]').click();
  await page.getByTestId('image-panel').waitFor();
  await page.getByTestId('panel-alt').fill('Pocket Loop on a bag, edited alt');
  await page.getByTestId('panel-description').fill('Notes for me');
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  step('Page settings replaces an image in place; its alt text and notes are edited in the image panel');

  // Preview: placeholders + attached image; edit text in place
  const frame = page.frameLocator('[data-testid=preview]');
  await frame.getByRole('heading', { level: 1 }).filter({ hasText: 'Pocket Loop' }).waitFor();
  assert((await frame.getByRole('heading', { level: 1 }).innerText()) === 'Pocket Loop', 'case study h1 is the project name, not the verbose headline');
  assert((await frame.locator('.pc-subtitle').innerText()) === 'Helion Tools · Product design · 2024', 'details sit in a smaller line under the h1');
  assert((await frame.locator('.pc-hero').count()) === 0, 'no dark header band on a case study');
  assert(await frame.getByText('Image needed').first().isVisible(), 'placeholders visible in preview');
  await frame.locator('img[alt="Pocket Loop on a bag, edited alt"]').waitFor(); // the preview redraws a moment after typing
  assert((await frame.locator('img[alt="Pocket Loop on a bag, edited alt"]').count()) === 1, 'attached hero image with edited alt in preview');
  const previewImages = frame.locator('.pc-figure img, .pc-figure .pc-placeholder, .pc-card img, .pc-card .pc-card-ph');
  const previewOutlined = frame.locator('.pc-img-outline');
  assert(await previewImages.count() > 1, 'preview has more than one image');
  assert(await previewImages.count() === await previewOutlined.count(), 'every preview image is outlined by default');
  const heroImg = frame.locator('img.pc-img-outline').first();
  // Corner radius comes from Benchdog's own CSS; assert it directly.
  const heroBorder = await heroImg.evaluate((el) => {
    const s = getComputedStyle(el);
    return { width: s.borderTopWidth, color: s.borderTopColor, radius: s.borderTopLeftRadius };
  });
  assert(heroBorder.width === '1px' && heroBorder.color !== 'rgba(0, 0, 0, 0)', `default outline is a visible 1px line (${heroBorder.width} ${heroBorder.color})`);
  assert(heroBorder.radius !== '0px', `outline follows the image corner radius (${heroBorder.radius})`);
  assert((await frame.locator('.pc-w-6[data-pc-section="1"], .pc-w-6[data-pc-section="2"]').count()) === 2, 'example starts with a 2-column row');
  assert((await frame.locator('[data-pc-newrow], .pc-newrow').count()) === 0, 'Preview has no New row button or forced-break mark');
  assert((await frame.getByRole('button', { name: 'New row' }).count()) === 0, 'Preview has no button named New row');
  step('preview renders the page with image and placeholders');
  step('no New row control; a leftover newRow in the reply does not force a break');

  const heading = frame.locator('[data-pc-field="heading"][data-pc-section="1"]');
  await heading.fill('Why it mattered');
  await heading.blur();
  const outcome = frame.locator('[data-pc-field="body"][data-pc-section="5"]');
  await outcome.fill('Pocket Loop is in production. **Shipped** in 2024.\n\n- Clips to the bag\n- Holds two leads');
  await outcome.blur();
  await frame.locator('[data-pc-section="5"] strong').filter({ hasText: 'Shipped' }).waitFor();
  await outcome.click();
  await outcome.evaluate((el) => {
    const node = el.firstChild!;
    const text = node.textContent ?? '';
    const start = text.indexOf('production');
    const range = el.ownerDocument.createRange();
    range.setStart(node, start);
    range.setEnd(node, start + 'production'.length);
    const sel = el.ownerDocument.defaultView!.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await frame.getByTestId('format-bar').waitFor();
  await frame.getByTestId('format-italic').click();
  assert((await outcome.innerText()).includes('*production*'), 'selection toolbar italicizes selected body text');
  await outcome.blur();
  assert((await frame.locator('[data-pc-section="5"] li').count()) === 2, 'markdown list rendered after leaving the block');
  // Heading colors: a second selection in the same block, bare hex, an
  // invalid entry corrected and applied, and every way to dismiss the bar.
  const titleField = frame.locator('[data-pc-field="title"]');
  const selectTitleWord = async (word: string) => {
    await titleField.click();
    await titleField.evaluate((el, w) => {
      const node = el.firstChild!;
      const start = (node.textContent ?? '').indexOf(w);
      const range = el.ownerDocument.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + w.length);
      const sel = el.ownerDocument.defaultView!.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
    }, word);
    await frame.getByTestId('format-bar').waitFor();
  };
  await selectTitleWord('Pocket');
  await frame.getByTestId('format-color').click();
  await frame.getByTestId('format-color-value').fill('#0066cc');
  await frame.getByTestId('format-color-apply').click();
  await selectTitleWord('Loop');
  await frame.getByTestId('format-color').click();
  await frame.getByTestId('format-color-value').fill('ee0000');
  await frame.getByTestId('format-color-apply').click();
  assert((await saved()).title === '{color:#0066cc}Pocket{/color} {color:#ee0000}Loop{/color}',
    `bare hex colors the second selection and keeps the first (${(await saved()).title})`);
  await selectTitleWord('Loop');
  await frame.getByTestId('format-color').click();
  await frame.getByTestId('format-color-value').fill('notacolor');
  await frame.getByTestId('format-color-apply').click();
  assert(await frame.getByTestId('format-color-error').isVisible(), 'an invalid color shows its error');
  await frame.getByTestId('format-color-value').fill('#00aa55');
  assert(!(await frame.getByTestId('format-color-error').isVisible()), 'correcting the entry clears the error');
  await frame.getByTestId('format-color-apply').click();
  assert((await saved()).title === '{color:#0066cc}Pocket{/color} {color:#00aa55}Loop{/color}',
    `Apply works after correcting an invalid entry (${(await saved()).title})`);
  await page.keyboard.press('Escape');
  await frame.getByTestId('format-bar').waitFor({ state: 'hidden' });
  await selectTitleWord('Pocket');
  await frame.getByTestId('format-close').click();
  await frame.getByTestId('format-bar').waitFor({ state: 'hidden' });
  await selectTitleWord('Pocket');
  await frame.locator('[data-pc-field="subtitle"]').click();
  await frame.getByTestId('format-bar').waitFor({ state: 'hidden' });
  step('heading colors: second selection, bare hex, corrected entry applies, bar dismisses three ways');
  const titleEl = frame.locator('[data-pc-field="title"]');
  await titleEl.fill('Pocket Loop: edited in place');
  await titleEl.press('Enter');
  step('text edited in place in the preview (heading, markdown body, title)');

  // Widths: Preview bar sets "Made to be molded" (section 4) to 1/3...
  const previewWidth4 = frame.locator('[data-pc-block="text"][data-pc-section="4"] [data-pc-width]');
  assert((await previewWidth4.getAttribute('role')) === 'slider', 'Preview width control is a slider');
  await frame.locator('[data-pc-block="text"][data-pc-section="4"]').hover(); // the toolbar only takes clicks once its block is hovered
  // The mouse crosses the strip on its way to the width slider; the strip must stay
  // visible through the crossing, or it vanishes before the click lands.
  await previewWidth4.hover();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')!.contentDocument;
    const ctl = doc?.querySelector('[data-pc-block="text"][data-pc-section="4"] .pc-wctl');
    return ctl ? getComputedStyle(ctl).opacity === '1' : false;
  });
  await setWidth(previewWidth4, 4);
  await frame.locator('.pc-w-4[data-pc-section="4"]').waitFor();
  assert((await frame.locator('[data-pc-field="heading"][data-pc-section="1"]').innerText()) === 'Why it mattered', 'edit survived the layout reload');
  assert((await widthValue(frame.locator('[data-pc-block="text"][data-pc-section="4"] [data-pc-width]'))) === '4', 'Preview bar shows 1/3 after the click');
  step('width set to 1/3 from the preview bar');
  await page.screenshot({ path: join(ART, '2-preview.png'), fullPage: true });

  // ...and "Outcome" (section 5) to 2/3; the edits are saved and Page settings shows them
  await frame.locator('[data-pc-block="text"][data-pc-section="5"]').hover();
  await setWidth(frame.locator('[data-pc-block="text"][data-pc-section="5"] [data-pc-width]'), 8);
  await frame.locator('.pc-w-8[data-pc-section="5"]').waitFor();
  const prototyping = frame.locator('[data-pc-field="body"][data-pc-section="3"]');
  await prototyping.click();
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
    const el = f?.contentDocument?.querySelector('[data-pc-field="body"][data-pc-section="3"]') as HTMLElement | null;
    return !!el && el.isContentEditable;
  });
  await prototyping.fill('Edited in the **Edit** tab.');
  await prototyping.blur();
  await frame.locator('[data-pc-section="3"] strong').filter({ hasText: 'Edit' }).waitFor();
  let cs = await saved();
  assert(cs.sections[1].heading === 'Why it mattered', 'the in-preview heading edit is saved');
  assert(cs.sections[5].body.includes('**Shipped** in 2024.'), 'the in-preview body edit is saved');
  assert(cs.title === 'Pocket Loop: edited in place', 'the title edit is saved');
  assert(cs.sections[4].width === 4 && cs.sections[5].width === 8, 'both widths set in the preview are saved');
  await settings();
  assert((await page.getByTestId('edit-section-1-heading').count()) === 0, 'a headed block has no heading field in Page settings; it edits on the page');
  assert((await saved()).sections[1].heading === 'Why it mattered', 'the in-preview heading edit is saved');
  assert(await page.getByTestId('site-style').isVisible(), 'Site style button is in the bar with Page settings open');
  assert(!(await page.getByText('Start a new row').count()), 'nothing mentions Start a new row');
  // The outline for a visible photo lives in the image panel now, not Page settings.
  const [outlineChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.locator('[data-pc-empty-image="1"]').click(),
  ]);
  await outlineChooser.setFiles([]); // cancel: panel stays open on the empty image
  await page.getByTestId('image-panel').waitFor();
  assert(await page.getByTestId('panel-outline').isChecked(), 'outline defaults on for the image');
  await page.getByTestId('panel-outline').focus();
  await page.keyboard.press('Space');
  assert(!(await page.getByTestId('panel-outline').isChecked()), 'Outline can be turned off from the keyboard');
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  const van = frame.locator('.pc-placeholder', { hasText: 'A research photo of how an electrician packs a van' });
  await van.waitFor();
  assert(!((await van.getAttribute('class')) ?? '').includes('pc-img-outline'), 'the image turned off has no outline in the preview');
  assert(await frame.locator('img.pc-img-outline').count() >= 1, 'the hero image stays outlined');
  assert(await frame.locator('.pc-placeholder.pc-img-outline').count() >= 1, 'the other images stay outlined');
  const vanBorder = await van.evaluate((el) => getComputedStyle(el).borderTopColor);
  assert(vanBorder !== 'rgb(138, 138, 138)', `turned-off image is not the medium-gray outline (${vanBorder})`);
  step('turning one Outline off updates the preview and leaves the others outlined');
  await settings();
  await page.getByTestId('edit-page-slug').fill('Bad Slug');
  assert((await page.locator('[data-err-for="page:slug"]').innerText()).includes('lowercase'), 'invalid slug is explained, not applied');
  assert((await saved()).slug === 'pocket-loop', 'the invalid slug was not saved');
  await page.getByTestId('edit-page-slug').fill('pocket-loop');
  await page.screenshot({ path: join(ART, '3-settings.png') });
  step('Page settings stays in sync with the preview and validates the slug');

  // Each thing only Page settings can reach (the 8 gaps the preview cannot reach)
  await settings();
  assert(!(await page.getByTestId('slot-cad-render').innerText()).includes('hidden in Preview'), 'gap 1: the optional image is not hidden in Preview');
  const figuresBeforeOptional = await frame.locator('[data-pc-figure]').count();
  await page.getByTestId('img-cad-render').setInputFiles({ name: 'cad.png', mimeType: 'image/png', buffer: png2 });
  await page.waitForFunction((n) => (document.querySelector<HTMLIFrameElement>('iframe.preview')!.contentDocument?.querySelectorAll('[data-pc-figure]').length ?? 0) === n, figuresBeforeOptional);
  step('gap 1: an image for an optional spot is added from Page settings and replaces its placeholder');
  await settings();
  await page.getByTestId('rmimg-cad-render').click();
  await page.waitForFunction((n) => (document.querySelector<HTMLIFrameElement>('iframe.preview')!.contentDocument?.querySelectorAll('[data-pc-figure]').length ?? 0) === n, figuresBeforeOptional);
  await settings();
  assert((await page.getByTestId('slot-cad-render').count()) === 1 && await page.getByTestId('rmimg-cad-render').isDisabled(), 'gap 6: Remove image keeps the frame and offers to add one again');
  step('gap 6: Remove takes the image off and keeps the frame');
  await page.getByTestId('edit-page-navLabel').fill('Pocket Loop caddy');
  await openPageMenu();
  await page.getByTestId('nav-caseStudy').first().getByText('Pocket Loop caddy').waitFor();
  await page.getByTestId('page-menu').click();
  const shot = page.getByTestId('edit-image-1-suggestedShot');
  const oldShot = await shot.inputValue();
  await shot.fill('Van shelves from the back door');
  await frame.getByText('Van shelves from the back door').waitFor();
  await page.getByTestId('edit-page-includeInNav').uncheck();
  cs = await saved();
  assert(cs.navLabel === 'Pocket Loop caddy' && cs.includeInNav === false, 'gap 3: menu label and "show in menu" are saved');
  assert(cs.images[1].suggestedShot === 'Van shelves from the back door', 'gap 7: suggested shot is saved');
  await settings(); // re-render the drawer
  assert((await page.locator('.edited-tag').count()) === 0, 'hand-edited fields carry no "Edited by you" tag');
  await page.getByTestId('edit-page-includeInNav').check();
  await shot.fill(oldShot);
  await page.getByTestId('edit-page-navLabel').fill('Pocket Loop');
  await page.getByTestId('edit-page-slug').fill('pocket-loop-2');
  assert((await saved()).slug === 'pocket-loop-2', 'gap 4: a valid web address is saved');
  await page.getByTestId('edit-page-slug').fill('pocket-loop');
  // Gap 8: a headed block has no heading field in Page settings; clearing its heading on
  // the page makes it heading-less, and then the drawer offers a field to add one back.
  assert((await page.getByTestId('edit-section-2-heading').count()) === 0, 'a headed block has no heading field in Page settings');
  const heading2 = frame.locator('[data-pc-field="heading"][data-pc-section="2"]');
  await heading2.click();
  await heading2.press('ControlOrMeta+a');
  await heading2.press('Backspace');
  await heading2.blur();
  await settings();
  assert((await page.locator('[data-heading-card="2"]').innerText()).includes('no heading yet'), 'a block can lose its heading');
  await page.getByTestId('edit-section-2-heading').fill('Approach');
  await frame.locator('[data-pc-field="heading"][data-pc-section="2"]', { hasText: 'Approach' }).waitFor();
  assert((await saved()).sections[2].heading === 'Approach', 'gap 8: a heading typed into an empty one is saved and shows in Preview');
  await settings();
  assert((await page.getByTestId('edit-section-2-heading').count()) === 0, 'once it has a heading again, the field is gone');
  step('gaps 3, 4, 7, 8: menu label and visibility, web address, suggested shot and a missing heading, all from Page settings');

  // Home page too, so the site has a real home
  await goPage('home');
  await pasteReply(EXAMPLE_REPLIES.home);
  await page.getByTestId('ok').waitFor();
  await frame.getByText('Pocket Loop: edited in place').first().waitFor();
  assert(await frame.locator('.pc-card .pc-img-outline').count() === 1, 'the home-grid image is outlined');
  step('home page lists the case study (with its edited title)');
  await settings();
  assert(!(await page.getByTestId('edit-page-slug').count()), 'Home has no web address field');
  // Gap 2: the search description lives in Page settings on Home (a case study has none).
  await page.getByTestId('edit-page-metaDescription').fill('A search line I wrote myself.');
  assert((await saved('home')).metaDescription === 'A search line I wrote myself.', 'gap 2: Home search text is saved');
  await page.getByTestId('edit-page-metaDescription').fill('Independent industrial designer for small and mid-size hardware companies: research, concepts, CAD, prototypes, and design for manufacturing.');
  if (await drawerOpen()) await page.getByTestId('drawer-toggle').click();
  // Clicking the card opens its panel, like any other image in the preview.
  await frame.locator('.pc-card').first().click();
  await page.getByTestId('image-panel').waitFor();
  assert((await page.getByTestId('image-panel').innerText()).includes('Card: Pocket Loop'), 'clicking a card opens its panel');
  await assertSourceAtTop(page, 'card image');
  const cardSrc = await frame.locator('.pc-card img').first().getAttribute('src');
  await page.getByTestId('panel-card-file').setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction((old) => {
    const img = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument?.querySelector('.pc-card img');
    return !!img && img.getAttribute('src') !== old;
  }, cardSrc);
  await page.getByTestId('panel-card-fit').selectOption('contain');
  await frame.locator('.pc-card img[style*="object-fit:contain"]').first().waitFor();
  assert(await frame.locator('.pc-card img').first().getAttribute('style') === 'object-fit:contain;object-position:center', 'the card crop follows the panel');
  const closeBox = await page.getByTestId('panel-close').boundingBox();
  assert(!!closeBox && Math.abs(closeBox.width - 32) < 1 && Math.abs(closeBox.height - 32) < 1, 'dialog close button is square');
  await page.getByTestId('panel-close').click();
  step('the home-card photo and crop are set from the card panel');
  // The card's title and text edit in place, like any other text in the preview.
  // The title is changed and put back, so later steps still see the edited title.
  const cardTitle = frame.locator('.pc-card .pc-card-title').first();
  await cardTitle.click();
  // The preview rewires its editable fields on load; wait until the title is editable.
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
    const el = f?.contentDocument?.querySelector('.pc-card .pc-card-title') as HTMLElement | null;
    return !!el && el.isContentEditable;
  });
  await cardTitle.press('ControlOrMeta+a');
  await cardTitle.pressSequentially('Pocket Loop 2');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.title === 'Pocket Loop 2');
  // The title change reloads the preview, so re-resolve the card title before editing again.
  const cardTitle2 = frame.locator('.pc-card .pc-card-title').first();
  await cardTitle2.click();
  await cardTitle2.press('ControlOrMeta+a');
  await cardTitle.pressSequentially('Pocket Loop: edited in place');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.title === 'Pocket Loop: edited in place');
  const cardText = frame.locator('.pc-card .pc-card-text').first();
  const metaBefore = (await saved()).metaDescription;
  await cardText.click();
  await cardText.press('ControlOrMeta+a');
  await cardText.pressSequentially(`${metaBefore} — revised.`);
  await page.waitForFunction((before) => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.metaDescription === `${before} — revised.`, metaBefore);
  await cardText.press('ControlOrMeta+a');
  await cardText.pressSequentially(metaBefore);
  await page.waitForFunction((before) => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.metaDescription === before, metaBefore);
  // Changed back by hand, the card text is still tracked as edited, and
  // the card panel offers Undo Edits for it.
  await frame.locator('.pc-card').first().click();
  await page.getByTestId('image-panel').waitFor();
  assert(await page.getByTestId('panel-release').isVisible(), 'hand-edited card text offers Undo Edits in the card panel');
  assert(await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    const cs = p.pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content);
    return cs.editedFields.includes('metaDescription');
  }), 'changed-back card text is still tracked as edited');
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  step('the card title and text edit in place on the card, and Undo Edits is offered for a changed-back field');

  // Site-wide words, a menu label, and a caption edit in place in the preview.
  // Overrides live in settings; the answers stay as they were, so no stale
  // revise notice follows.
  const editPreviewField = async (loc: ReturnType<typeof frame.locator>, value: string) => {
    await loc.scrollIntoViewIfNeeded();
    await loc.click();
    await page.waitForFunction((sel) => {
      const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
      const el = f?.contentDocument?.querySelector(sel) as HTMLElement | null;
      return !!el && el.isContentEditable;
    }, await loc.evaluate((el) => el.getAttribute('data-pc-field') ? `[data-pc-field="${el.getAttribute('data-pc-field')}"]` : ''));
    await loc.press('ControlOrMeta+a');
    await loc.pressSequentially(value);
    await loc.press('Enter');
  };
  await editPreviewField(frame.locator('[data-pc-field="owner-name"]'), 'Dana R.');
  await editPreviewField(frame.locator('[data-pc-field="site-name"]'), 'Reyes Studio');
  await editPreviewField(frame.locator('[data-pc-field="work-heading"]'), 'Selected work');
  await frame.locator('[data-pc-work-menu]').click();
  const navLabel = frame.locator('.pc-dropdown-menu [data-pc-field="nav-label"]').first();
  await navLabel.click();
  await navLabel.press('ControlOrMeta+a');
  await navLabel.pressSequentially('Pocket Loop case');
  await navLabel.press('Enter');
  await openDrawer();
  await goPage('caseStudy');
  const captionFigure = frame.locator('[data-pc-figure="1"]');
  await captionFigure.scrollIntoViewIfNeeded();
  await captionFigure.hover();
  const caption = frame.locator('[data-pc-field="caption"][data-pc-image="1"]');
  assert(await caption.isVisible(), 'hovering an image reveals the add-a-caption line');
  await caption.evaluate((el) => (el as HTMLElement).focus());
  await caption.pressSequentially('A van, packed');
  await caption.press('Enter');
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    const cs = p.pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content);
    return p.settings.ownerName === 'Dana R.' && p.settings.siteName === 'Reyes Studio'
      && p.settings.workHeading === 'Selected work' && cs.content.navLabel === 'Pocket Loop case'
      && cs.content.images[1].caption === 'A van, packed'
      && cs.editedFields.includes('navLabel') && cs.editedFields.includes('images.van-research.caption');
  });
  const afterSiteEdits = await page.evaluate(() => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!));
  const homeAnswers = afterSiteEdits.pages.find((d: { pageType: string }) => d.pageType === 'home').answers;
  assert(homeAnswers.name === 'Dana Reyes' && homeAnswers.siteName === 'Reyes Product Studio', 'site-word edits leave the answers untouched');
  assert((await page.getByTestId('stale').count()) === 0, 'site-word edits raise no stale revise notice');
  const [captionChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    captionFigure.locator('[data-pc-empty-image="1"]').click(),
  ]);
  await captionChooser.setFiles([]);
  await page.getByTestId('image-panel').waitFor();
  assert((await page.getByTestId('panel-caption').inputValue()) === 'A van, packed', 'the image panel caption stays in sync with the in-place edit');
  await page.getByTestId('panel-close').click();
  await goPage('home');
  await frame.locator('[data-pc-field="work-heading"]').waitFor();
  step('brand, site name, work heading, menu label, and caption edit in place in the preview');
  await buildMode();

  // Site style drawer: preset, primary, live preview, reset, Escape, narrow width
  const waitPrimary = (hex: string) => page.waitForFunction((h) => {
    const f = document.querySelector('[data-testid=preview]') as HTMLIFrameElement | null;
    const b = f?.contentDocument?.body;
    return !!b && getComputedStyle(b).getPropertyValue('--pc-primary').trim() === h;
  }, hex);
  // Style changes reload the preview via srcdoc, so wait for the whole
  // document (footer is last) before reading computed styles from it.
  const previewStyle = async () => {
    await page.waitForFunction(() => {
      const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
      return !!doc?.body && !!doc.querySelector('.pc-footer-name') && !!doc.querySelector('style')?.textContent;
    });
    return page.locator('[data-testid=preview]').evaluate((frame: HTMLIFrameElement) => {
      const doc = frame.contentDocument;
      return {
        css: doc?.querySelector('style')?.textContent ?? '',
        bg: doc?.body ? getComputedStyle(doc.body).backgroundColor : '',
        primary: doc?.body ? getComputedStyle(doc.body).getPropertyValue('--pc-primary').trim() : '',
      };
    });
  };
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  await page.waitForFunction(() => {
    const d = document.querySelector('[data-testid=style-drawer]');
    return !!d && (document.activeElement === d || d.contains(document.activeElement));
  });
  await frame.getByRole('heading', { level: 1 }).waitFor();
  step('Site style drawer opens and takes focus');
  assert((await page.getByTestId('style-fonts-note').count()) === 0, 'no CDN note in the style drawer');
  // Fonts and colors only: the gallery replaced the Design tab.
  assert((await page.getByTestId('style-tab-design').count()) === 0, 'Site style has no Design tab');
  assert(await page.getByTestId('style-panel-fonts').isVisible(), 'fonts and colors show at once');
  // Font picker: names preview in their own font, role filtering holds.
  await page.getByTestId('style-heading-font').click();
  const fraunces = page.getByTestId('style-heading-font-option').filter({ hasText: 'Fraunces' });
  await fraunces.waitFor();
  assert((await fraunces.getAttribute('style') ?? '').includes('Fraunces'), 'picker names are set in their own font');
  await fraunces.click();
  let look = await previewStyle();
  assert(look.css.includes('Fraunces'), 'picking Fraunces loads it in the preview');
  assert((await page.getByTestId('style-heading-font').textContent() ?? '').includes('Fraunces'), 'picker button shows the chosen font');
  await page.getByTestId('style-body-font').click();
  await page.getByTestId('style-body-font-option').first().waitFor();
  assert((await page.getByTestId('style-body-font-option').filter({ hasText: 'Fraunces' }).count()) === 0, 'heading-only fonts stay out of the body list');
  await page.keyboard.press('Escape');
  assert(await page.getByTestId('style-drawer').isVisible(), 'Escape closes the font list, not the drawer');
  // Add a Google font starts collapsed.
  assert(!(await page.getByTestId('style-custom-font-name').isVisible()), 'add-a-font starts collapsed');
  await page.locator('.style-add-font summary').click();
  assert(await page.getByTestId('style-custom-font-name').isVisible(), 'add-a-font expands from its summary');
  step('drawer: font picker previews, role filtering, collapsed add-a-font');

  look = await previewStyle();
  assert(look.primary === '#0a58ca', `a new project starts on the blue primary (${look.primary})`);
  assert((await page.getByTestId('mode-light').getAttribute('aria-pressed')) === 'true', 'Light starts pressed');
  await page.getByTestId('mode-dark').click();
  look = await previewStyle();
  assert(look.bg === 'rgb(16, 21, 29)' && look.primary === '#6ea8fe', `Dark applies the design's dark palette (${look.bg}, ${look.primary})`);
  assert(look.css.includes('Fraunces'), 'Dark changes only colors, the heading font stays');
  assert((await page.getByTestId('mode-dark').getAttribute('aria-pressed')) === 'true', 'Dark reads pressed');
  assert((await page.getByTestId('style-hex-primary').inputValue()) === '#6ea8fe', 'Dark updates the hex field beside the swatch');
  await page.getByTestId('mode-light').click();
  look = await previewStyle();
  assert(look.primary === '#0a58ca' && look.css.includes('Fraunces'), 'Light restores the light palette, fonts untouched');
  await page.getByTestId('style-primary').fill('#0b6e4f');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f' && look.css.includes('#0b6e4f'), `primary color updates the preview (${look.primary})`);
  assert((await page.getByTestId('style-hex-primary').inputValue()) === '#0b6e4f', 'swatch change updates the hex field');
  // Typed hex: bare short form on Enter, full form with # and spaces on blur,
  // and an invalid entry that quietly reverts without changing the style.
  await page.getByTestId('style-hex-primary').fill('ABC');
  await page.keyboard.press('Enter');
  look = await previewStyle();
  assert(look.primary === '#aabbcc', `bare short hex applies on Enter (${look.primary})`);
  assert((await page.getByTestId('style-hex-primary').inputValue()) === '#aabbcc', 'hex field normalizes to lowercase #rrggbb');
  assert((await page.getByTestId('style-primary').inputValue()) === '#aabbcc', 'typed hex updates the swatch');
  await page.getByTestId('style-hex-primary').fill(' #0B6E4F ');
  await page.keyboard.press('Tab');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f', `hex with # and spaces applies on blur (${look.primary})`);
  assert((await page.getByTestId('style-hex-primary').inputValue()) === '#0b6e4f', 'hex field normalizes after blur');
  await page.getByTestId('style-hex-primary').fill('not-a-color');
  await page.keyboard.press('Enter');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f', `invalid hex leaves the style unchanged (${look.primary})`);
  assert((await page.getByTestId('style-hex-primary').inputValue()) === '#0b6e4f', 'invalid hex reverts to the current value');
  step('drawer: hex field beside the swatch applies, normalizes, and reverts');
  await page.getByTestId('style-reset').click();
  look = await previewStyle();
  assert(look.css.includes('--pc-primary:#0a58ca') && !look.css.includes('#0b6e4f'), 'reset restores the design light look');
  await page.getByTestId('style-primary').fill('#0b6e4f');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f', 'chosen primary is applied again for the download');
  await page.getByTestId('style-done').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await waitPrimary('#0b6e4f');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f', 'Done keeps the chosen primary');
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'site-style', 'Done closes the drawer and focus returns to the button');
  // Cancel reverts everything changed since the drawer opened.
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  await page.getByTestId('mode-dark').click();
  look = await previewStyle();
  assert(look.primary === '#6ea8fe', 'Dark applies before cancel');
  await page.getByTestId('style-cancel').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await waitPrimary('#0b6e4f');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f' && look.bg !== 'rgb(16, 21, 29)', 'Cancel reverts mode and style at open');
  // Escape reverts too.
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  await page.getByTestId('style-primary').fill('#b45309');
  await page.keyboard.press('Escape');
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await waitPrimary('#0b6e4f');
  look = await previewStyle();
  assert(look.primary === '#0b6e4f', 'Escape reverts to the style at open');
  // A mask click commits like Done (Gary, Dec 31).
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  await page.getByTestId('style-primary').fill('#14532d');
  look = await previewStyle();
  assert(look.primary === '#14532d', 'mask-test primary applies before closing');
  await page.locator('.style-backdrop').click({ position: { x: 4, y: 120 } });
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await waitPrimary('#14532d');
  look = await previewStyle();
  assert(look.primary === '#14532d', 'mask click keeps the chosen primary');
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'site-style', 'mask click closes the drawer and focus returns to the button');
  // Restore the primary the rest of the run expects.
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  await page.getByTestId('style-primary').fill('#0b6e4f');
  await page.getByTestId('style-done').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await waitPrimary('#0b6e4f');
  step('drawer: light/dark, primary, reset, Done and mask keep, Cancel and Escape revert');

  // Design picking: the gallery is the picker on a started site too.
  // Miniatures keep sample content; clicking applies at once (no
  // see-before-committing step) and returns to the real page. Each
  // design shows its own fonts and colors despite Classic
  // customizations; switching back restores Classic's stash. Escape
  // and Close leave the gallery unchanged. Content and hand edits
  // ride along untouched.
  const savedDesign = () => page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return { active: p.activeDesignId, classicPrimary: p.designs?.classic?.tokens?.primary, hasIdentity: 'identity' in p,
      title: p.pages.find((d: { pageType: string; content?: { title: string } }) => d.pageType === 'caseStudy' && d.content)?.content?.title };
  });
  await page.getByTestId('theme-badge').click();
  await page.getByTestId('theme-gallery-empty').waitFor();
  assert((await page.locator('.theme-card').count()) === 6, 'gallery on a started site shows all six designs');
  assert((await page.getByTestId('theme-badge').innerText()) === '(Classic)', 'preview subheader names the current theme on a started site');
  assert((await page.getByTestId('theme-classic').getAttribute('aria-pressed')) === 'true', 'Classic is marked current');
  assert((await page.getByTestId('theme-gallery-empty').innerText()).includes('Maya Chen') === false, 'gallery heading does not leak sample names');
  await page.keyboard.press('Escape');
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'Escape closes the gallery');
  assert((await savedDesign()).active === 'classic', 'Escape leaves the design unchanged');
  await frame.locator('.pc-card').first().waitFor();
  await page.getByTestId('designs').click();
  await page.getByTestId('theme-gallery-empty').waitFor();
  await page.getByTestId('theme-close').click();
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'Close closes the gallery');
  assert((await savedDesign()).active === 'classic', 'Close leaves the design unchanged');
  // Regression (Gary, Dec 31): reopening after Close showed oversized,
  // zoomed miniatures. Geometry must be stable across close/reopen,
  // and toggling the drawer while the gallery is open (stage width
  // and grid columns change, no render) must refit every miniature.
  const thumbGeom = () => page.evaluate(() => [...document.querySelectorAll('.theme-card')].map((c) => {
    const t = c.querySelector('.theme-thumb')!.getBoundingClientRect();
    const f = c.querySelector('iframe')!.getBoundingClientRect();
    return [Math.round(t.width), Math.round(f.width)];
  }));
  const geomFits = (g: number[][]) => g.length === 6 && g.every(([t, f]) => Math.abs(t - f) <= 1);
  await page.getByTestId('designs').click();
  await page.getByTestId('theme-gallery-empty').waitFor();
  const geomBefore = await thumbGeom();
  assert(geomFits(geomBefore), `miniatures fit their cards on reopen (${JSON.stringify(geomBefore)})`);
  await page.getByTestId('theme-close').click();
  await page.getByTestId('designs').click();
  await page.getByTestId('theme-gallery-empty').waitFor();
  assert(JSON.stringify(await thumbGeom()) === JSON.stringify(geomBefore), 'miniature geometry stable across close/reopen');
  await page.getByTestId('drawer-toggle').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.theme-card')].every((c) => {
    const t = c.querySelector('.theme-thumb')!.getBoundingClientRect();
    const f = c.querySelector('iframe')!.getBoundingClientRect();
    return Math.abs(t.width - f.width) <= 1;
  }));
  assert(geomFits(await thumbGeom()), 'miniatures refit when the drawer closes under the open gallery');
  await page.getByTestId('drawer-toggle').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.theme-card')].every((c) => {
    const t = c.querySelector('.theme-thumb')!.getBoundingClientRect();
    const f = c.querySelector('iframe')!.getBoundingClientRect();
    return Math.abs(t.width - f.width) <= 1;
  }));
  assert(JSON.stringify(await thumbGeom()) === JSON.stringify(geomBefore), 'miniatures refit back when the drawer reopens');
  await page.getByTestId('theme-close').click();
  step('design gallery: opens on started site, Escape and Close leave it unchanged');

  await pickDesign('editorial');
  await frame.locator('.pc-index-row').first().waitFor();
  assert((await frame.locator('.pc-index-num').count()) === 0, 'Editorial listing has no decorative numbers');
  assert((await savedDesign()).active === 'editorial', 'picking Editorial applies it at once');
  assert((await savedDesign()).classicPrimary === '#0b6e4f', 'Classic customizations wait in its stash');
  assert(!(await savedDesign()).hasIdentity, 'no identity layer is saved');
  look = await previewStyle();
  assert(look.primary === '#9a3412', `Editorial shows its own colors, not Classic's custom primary (${look.primary})`);
  assert(look.css.includes('Georgia'), 'Editorial shows its own serif, not Classic fonts');
  await pickDesign('classic');
  await frame.locator('.pc-card').first().waitFor();
  await waitPrimary('#0b6e4f');
  assert((await savedDesign()).active === 'classic', 'picking Classic back restores it and its stash');
  assert((await savedDesign()).title === 'Pocket Loop: edited in place', 'hand-edited title intact after switching designs');
  step('design gallery: Editorial applies at once, switch back restores stash');

  await pickDesign('gallery');
  await frame.locator('.pc-gal-item').first().waitFor();
  assert((await savedDesign()).active === 'gallery', 'picking Gallery applies it at once');
  look = await previewStyle();
  assert(look.primary === '#ad3e1c', `Gallery shows its own colors, not Classic's custom primary (${look.primary})`);
  await pickDesign('classic');
  await waitPrimary('#0b6e4f');
  assert((await savedDesign()).active === 'classic', 'switching back restores Classic after Gallery');
  step('design gallery: Gallery offset listing, switch back restores stash');

  await pickDesign('index');
  await frame.locator('.pc-cat-row').first().waitFor();
  assert((await savedDesign()).active === 'index', 'picking Index applies it at once');
  look = await previewStyle();
  assert(look.primary === '#1d4ed8', `Index shows its own colors, not Classic's custom primary (${look.primary})`);
  await pickDesign('classic');
  await waitPrimary('#0b6e4f');
  assert((await savedDesign()).active === 'classic', 'switching back restores Classic after Index');
  step('design gallery: Index catalog table, switch back restores stash');

  await pickDesign('idesign');
  await frame.locator('.pc-id-tile').first().waitFor();
  assert((await savedDesign()).active === 'idesign', 'picking iDesign applies it at once');
  look = await previewStyle();
  assert(look.primary === '#0066cc', `iDesign shows its own colors, not Classic's custom primary (${look.primary})`);
  assert(await frame.locator('.pc-id-pill').first().isVisible(), 'iDesign tile shows its pill action');
  assert((await frame.locator('.pc-id-pill').first().textContent())?.trim() === 'Learn more', 'iDesign pill says Learn more');
  assert((await frame.locator('[data-pc-field="work-heading"]').count()) === 0, 'iDesign hides the Work heading');
  const idGrid = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const tiles = doc?.body?.querySelector('.pc-id-tiles');
    return tiles ? getComputedStyle(tiles).gridTemplateColumns.split(' ').length : -1;
  });
  assert(idGrid === 2, `iDesign tiles form a two-column grid (${idGrid})`);
  const idHomeAlign = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const body = doc?.body?.querySelector('.pc-content .pc-body') ?? doc?.body?.querySelector('.pc-content');
    return body ? getComputedStyle(body).textAlign : '';
  });
  assert(idHomeAlign === 'center', `iDesign home text is centered (${idHomeAlign})`);
  assert((await frame.locator('.pc-id-num').count()) === 0, 'iDesign listing has no decorative numbers');
  const idNav = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const header = doc?.body?.querySelector('.header');
    return header ? Math.round(header.getBoundingClientRect().height) : -1;
  });
  assert(idNav === 44, `iDesign nav bar is 44px (${idNav})`);
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#161617', 'iDesign header hex names the near-black nav, not #ffffff');
  assert((await page.getByTestId('style-header').inputValue()) === '#161617', 'iDesign header swatch matches the hex');
  assert((await page.getByTestId('radius-round').getAttribute('aria-pressed')) === 'true', 'iDesign corners read round on open');
  await page.getByTestId('mode-dark').click();
  look = await previewStyle();
  assert(look.bg === 'rgb(0, 0, 0)' && look.css.includes('--pc-tile-dark-bg:#f5f5f7'), 'iDesign Dark inverts page and tile fields');
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#161617', 'iDesign Dark header hex still names the nav');
  await page.getByTestId('mode-light').click();
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#161617', 'iDesign Light header hex still names the nav');
  await page.getByTestId('style-done').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await pickDesign('classic');
  await waitPrimary('#0b6e4f');
  assert((await savedDesign()).active === 'classic', 'switching back restores Classic after iDesign');
  assert((await savedDesign()).title === 'Pocket Loop: edited in place', 'hand-edited title intact after iDesign');
  step('design gallery: iDesign tiles, switch back restores stash');

  await pickDesign('darkroom');
  await frame.locator('.pc-dr-tile').first().waitFor();
  assert((await savedDesign()).active === 'darkroom', 'picking Darkroom applies it at once');
  look = await previewStyle();
  assert(look.primary === '#9b2226', `Darkroom shows its own colors, not Classic's custom primary (${look.primary})`);
  const drGrid = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const grid = doc?.body?.querySelector('.pc-dr-grid');
    const tile = doc?.body?.querySelector('.pc-dr-tile');
    const main = doc?.body?.querySelector('.pc-dr-main');
    if (!grid || !tile || !main) return null;
    const gs = getComputedStyle(grid);
    return { gap: gs.columnGap, rowGap: gs.rowGap, cols: gs.gridTemplateColumns.split(' ').length,
      mainOpacity: getComputedStyle(main).opacity,
      tileBg: getComputedStyle(tile).backgroundColor,
      pageBg: getComputedStyle(doc!.body).backgroundColor,
      tileW: tile.getBoundingClientRect().width, gridW: grid.getBoundingClientRect().width,
      headline: getComputedStyle(doc!.body.querySelector('.pc-headline')!).color };
  });
  assert(!!drGrid && drGrid.gap === '2px' && drGrid.rowGap === '2px', `Darkroom grid seams are 2px (${JSON.stringify(drGrid)})`);
  assert(!!drGrid && drGrid.mainOpacity === '0', `Darkroom tile text hidden at rest (${drGrid?.mainOpacity})`);
  assert(!!drGrid && drGrid.headline === 'rgb(143, 29, 34)', `Darkroom headline paints brand color (${drGrid?.headline})`);
  // Tile background is the page background, not brand, so a transparent
  // image reads as page.
  assert(!!drGrid && drGrid.tileBg === drGrid.pageBg && drGrid.tileBg !== drGrid.headline,
    `Darkroom tile background is page, not brand (${drGrid?.tileBg} vs page ${drGrid?.pageBg})`);
  // A tile with no image is a solid brand field with white text showing
  // at rest. Exercise the empty-tile CSS on a clone in the preview DOM.
  const drEmpty = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const tile = doc?.body?.querySelector('.pc-dr-tile');
    if (!doc?.body || !tile) return null;
    const clone = tile.cloneNode(true) as HTMLElement;
    clone.classList.add('pc-dr-empty');
    clone.querySelector('img')?.remove();
    doc.body.appendChild(clone);
    const main = clone.querySelector('.pc-dr-main');
    const title = clone.querySelector('.pc-dr-title');
    const out = { bg: getComputedStyle(clone).backgroundColor,
      mainOpacity: main ? getComputedStyle(main).opacity : '',
      titleColor: title ? getComputedStyle(title).color : '' };
    clone.remove();
    return out;
  });
  assert(!!drEmpty && drEmpty.mainOpacity === '1' && drEmpty.titleColor === 'rgb(255, 255, 255)'
    && drEmpty.bg !== drGrid?.pageBg,
    `Darkroom no-image tile shows white text on brand field at rest (${JSON.stringify(drEmpty)})`);
  // Hover reveals the white title and card text over the darkened tile.
  await frame.locator('.pc-dr-tile').first().hover();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const main = doc?.body?.querySelector('.pc-dr-main');
    const shade = doc?.body?.querySelector('.pc-dr-shade');
    return !!main && !!shade && getComputedStyle(main).opacity === '1'
      && Number(getComputedStyle(shade).opacity) >= 0.8;
  });
  // Keyboard focus reveals it too, without hover.
  await page.mouse.move(0, 0);
  await frame.locator('.pc-dr-tile').first().focus();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const main = doc?.body?.querySelector('.pc-dr-main');
    return !!main && getComputedStyle(main).opacity === '1';
  });
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#8f1d22', 'Darkroom brand hex is the deep red');
  await page.getByTestId('mode-dark').click();
  look = await previewStyle();
  assert(look.bg === 'rgb(16, 16, 16)', `Darkroom Dark page is near-black (${look.bg})`);
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#ff9d8a', 'Darkroom Dark brand lightens');
  await page.getByTestId('mode-light').click();
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#8f1d22', 'Darkroom Light brand returns');
  await page.getByTestId('style-done').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await pickDesign('classic');
  await waitPrimary('#0b6e4f');
  assert((await savedDesign()).active === 'classic', 'switching back restores Classic after Darkroom');
  assert((await savedDesign()).title === 'Pocket Loop: edited in place', 'hand-edited title intact after Darkroom');
  step('design gallery: Darkroom photo grid, hover/focus reveal, light/dark, switch back restores stash');

  // Brand color shows in every design and paints something in each:
  // Classic band value here, Editorial wordmark below.
  await page.getByTestId('site-style').click();
  await page.getByTestId('style-drawer').waitFor();
  assert(await page.getByTestId('style-drawer').getByText('Brand color').isVisible(), 'Classic Site Style labels it Brand color');
  assert((await page.getByTestId('style-hex-header').inputValue()) === '#001e57', 'Classic brand hex is the band navy');
  // Brand as a field never warns, however light: letters on it adapt.
  await page.getByTestId('style-hex-header').fill('#f2c94c');
  await page.getByTestId('style-hex-header').press('Enter');
  assert(!(await page.getByTestId('style-warning-header').isVisible()),
    'Classic brand field shows no contrast warning');
  await page.getByTestId('style-hex-header').fill('#001e57');
  await page.getByTestId('style-hex-header').press('Enter');
  await page.getByTestId('style-done').click();
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  for (const id of ['editorial', 'gallery', 'index'] as const) {
    await pickDesign(id);
    await page.getByTestId('site-style').click();
    await page.getByTestId('style-drawer').waitFor();
    assert(await page.getByTestId('style-drawer').getByText('Brand color').isVisible(), `${id} Site Style shows Brand color`);
    assert(await page.getByTestId('style-hex-header').isVisible(), `${id} brand field is present`);
    if (id === 'editorial') {
      assert((await page.getByTestId('style-hex-header').inputValue()) === '#7c2d12', 'Editorial brand defaults to deep rust-brown');
      await page.getByTestId('style-hex-header').fill('#14532d');
      await page.getByTestId('style-hex-header').press('Enter');
      // Enter reloads the preview via srcdoc; the wordmark parses first
      // and the footer last, so wait until both paint the new brand color
      // instead of reading a half-parsed document.
      await page.waitForFunction(() => {
        const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
        const brand = doc?.body?.querySelector('.pc-brand');
        const footer = doc?.body?.querySelector('.pc-footer-name');
        return !!brand && !!footer
          && getComputedStyle(brand).color === 'rgb(20, 83, 45)'
          && getComputedStyle(footer).color === 'rgb(20, 83, 45)';
      });
      const brandPaint = await page.evaluate(() => {
        const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
        const brand = doc?.body?.querySelector('.pc-brand');
        const footer = doc?.body?.querySelector('.pc-footer-name');
        return {
          brand: brand ? getComputedStyle(brand).color : '',
          footer: footer ? getComputedStyle(footer).color : '',
        };
      });
      assert(brandPaint.brand === 'rgb(20, 83, 45)', `Editorial brand color paints the wordmark (${brandPaint.brand})`);
      assert(brandPaint.footer === 'rgb(20, 83, 45)', `Editorial brand color paints the footer name (${brandPaint.footer})`);
      // A light brand color paints exactly as chosen, never darkened
      // behind the user's back; the drawer warns beside the field.
      await page.getByTestId('style-hex-header').fill('#f2c94c');
      await page.getByTestId('style-hex-header').press('Enter');
      const brandWarn = page.getByTestId('style-warning-header');
      await brandWarn.waitFor();
      assert(await brandWarn.isVisible(), 'light brand color shows a warning beside its field');
      assert((await brandWarn.locator('svg').count()) === 1, 'brand warning carries an icon');
      const warnText = await brandWarn.innerText();
      assert(warnText.includes('Brand contrast is too low against colors in light mode. Consider #'),
        `brand ink warning recommends with mode named (${warnText})`);
      const brandChip = page.getByTestId('style-suggestion-header');
      assert(await brandChip.isVisible(), 'brand warning offers a suggestion chip');
      const brandSuggested = (await brandChip.innerText()).trim();
      assert(/^#[0-9a-f]{6}$/.test(brandSuggested), `brand chip carries a hex (${brandSuggested})`);
      const brandChipPaint = await brandChip.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, color: cs.color, height: el.getBoundingClientRect().height };
      });
      const rgbOf = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
      assert(brandChipPaint.bg === rgbOf(brandSuggested),
        `chip background is the suggested color (${brandChipPaint.bg})`);
      assert(brandChipPaint.color === 'rgb(250, 246, 239)',
        `chip hex paints in the checked-against surface color (${brandChipPaint.color})`);
      assert(brandChipPaint.height < 24, `chip is highlight-sized (${brandChipPaint.height}px)`);
      await page.waitForFunction(() => {
        const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
        const brand = doc?.body?.querySelector('.pc-brand');
        return !!brand && getComputedStyle(brand).color === 'rgb(242, 201, 76)';
      });
      // Primary warning is short and actionable: the chip carries the
      // nearest passing color and clicking it applies and clears.
      await page.getByTestId('style-hex-primary').fill('#e8b4b8');
      await page.getByTestId('style-hex-primary').press('Enter');
      const primaryWarn = page.getByTestId('style-warning-primary');
      await primaryWarn.waitFor();
      assert((await primaryWarn.innerText()).includes('Primary contrast is too low against colors in light mode. Consider #'),
        'primary warning is short and names light mode');
      const chip = page.getByTestId('style-suggestion-primary');
      assert(await chip.isVisible(), 'primary warning shows a suggestion chip');
      const suggested = (await chip.innerText()).trim();
      assert(/^#[0-9a-f]{6}$/.test(suggested), `chip carries a hex (${suggested})`);
      await page.screenshot({ path: join(ART, 'contrast-warning.png') });
      await chip.click();
      assert((await page.getByTestId('style-hex-primary').inputValue()) === suggested,
        'clicking the chip applies the suggested color');
      assert(!(await primaryWarn.isVisible()), 'primary warning clears after applying suggestion');
      // Toggling mode reassesses: a color too dark for Dark warns in Dark.
      await page.getByTestId('mode-dark').click();
      await page.getByTestId('style-hex-primary').fill('#123456');
      await page.getByTestId('style-hex-primary').press('Enter');
      await primaryWarn.waitFor();
      assert((await primaryWarn.innerText()).includes('too low against colors in dark mode'),
        'primary warning reassesses and names dark mode');
      await page.getByTestId('style-suggestion-primary').click();
      assert(!(await primaryWarn.isVisible()), 'dark suggestion clears the warning');
      await page.getByTestId('style-reset').click();
      assert((await page.getByTestId('style-hex-header').inputValue()) === '#7c2d12', 'Editorial reset restores brand default');
      assert(!(await page.getByTestId('style-warning-header').isVisible()), 'brand warning disappears at AA');
    }
    await page.getByTestId('style-done').click();
    await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  }
  await pickDesign('classic');
  await waitPrimary('#0b6e4f');
  step('site style: Brand color in every design, paints wordmark and footer name');

  // Inspector: selecting a text block replaces the left panel; size and
  // color apply live and persist in Classic's stash; Editorial does not
  // see them; switching back restores them; Reset all clears them.
  await goPage('caseStudy');
  const inspBlock = frame.locator('[data-pc-block="text"][data-pc-section="1"]');
  await inspBlock.hover();
  await inspBlock.locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
  await page.getByTestId('image-panel').waitFor();
  assert(await page.locator('[data-testid=drawer] [data-testid=image-panel]').isVisible(), 'inspector replaces the left panel');
  assert(await page.getByTestId('insp-fontSize').isVisible(), 'inspector shows text size');
  await page.getByTestId('insp-fontSize').fill('22');
  await page.getByTestId('insp-color').fill('#7c2d12');
  await frame.locator('[data-pc-section="1"] .pc-body[style*="font-size:22px"]').waitFor();
  const savedElements = (design: string) => page.evaluate((d) => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return Object.values(p.designs?.[d]?.elements ?? {}) as { fontSize?: number; color?: string }[];
  }, design);
  assert((await savedElements('classic')).some((o) => o.fontSize === 22 && o.color === '#7c2d12'), 'inspector edits persist in Classic stash');
  await page.screenshot({ path: join(ART, 'inspector-text.png') });
  await page.getByTestId('panel-back').click();
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  assert(await page.getByTestId('mode-build').isVisible(), 'Back restores the left panel');
  await pickDesign('editorial');
  await frame.locator('body.pc-design-editorial').waitFor();
  assert((await frame.locator('[data-pc-section="1"] .pc-body[style*="font-size:22px"]').count()) === 0, 'Classic fiddle is gone in Editorial');
  await pickDesign('classic');
  await frame.locator('[data-pc-section="1"] .pc-body[style*="font-size:22px"]').waitFor();
  await inspBlock.hover();
  await inspBlock.locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
  await page.getByTestId('image-panel').waitFor();
  assert((await page.getByTestId('insp-fontSize').inputValue()) === '22', 'switching back restores the fiddle in the inspector');
  await page.getByTestId('insp-reset-all').click();
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return !(Object.values(p.designs?.classic?.elements ?? {}) as { fontSize?: number }[]).some((o) => o.fontSize === 22);
  });
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  await goPage('home');
  step('inspector: live size+color in left panel, stash per design, Back restores, Reset all clears');

  // Header section: headline is a block like the body (hover controls,
  // width, full inspector), an image joins the header row, body blocks
  // stay below it, and header fiddles stash per design.
  {
    const headBlock = frame.locator('[data-pc-block="head"][data-pc-head-field="headline"]');
    await headBlock.hover();
    await headBlock.locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
    await page.getByTestId('image-panel').waitFor();
    assert(await page.getByTestId('insp-background').isVisible(), 'header inspector shows background');
    assert(await page.getByTestId('insp-spaceBefore').isVisible(), 'header inspector shows space');
    assert(await page.getByTestId('insp-bleed').isVisible(), 'header inspector shows bleed');
    await page.getByTestId('insp-background').fill('#fff7ed');
    await frame.locator('[data-pc-head-field="headline"][style*="background:#fff7ed"]').waitFor();
    await page.getByTestId('panel-back').click();
    await page.getByTestId('image-panel').waitFor({ state: 'detached' });
    // The headline text fills its block (no hidden inner measure), and
    // widening the block widens the text and changes its line breaks.
    await page.setViewportSize({ width: 2200, height: 1000 });
    await frame.locator('body').evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    const measure = () => frame.locator('body').evaluate((body: HTMLElement) => {
      const blockEl = body.querySelector('[data-pc-head-field="headline"]') as HTMLElement;
      const cs = getComputedStyle(blockEl);
      const block = { width: blockEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
      const h1 = body.querySelector('[data-pc-head-field="headline"] h1')!;
      const range = document.createRange();
      range.selectNodeContents(h1);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      return { block: block.width, text: h1.getBoundingClientRect().width, lines };
    });
    const before = await measure();
    assert(Math.abs(before.block - before.text) < 2, `headline text fills its block (${before.text} of ${before.block})`);
    await headBlock.focus();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight');
      await frame.locator('[data-pc-head-field="headline"]').waitFor();
    }
    await page.waitForFunction(() => {
      const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
      const home = p.pages.find((d: { pageType: string }) => d.pageType === 'home');
      return home?.content?.header?.widths?.headline === 9;
    });
    const wider = await measure();
    assert(wider.text > before.text + 100, `widening the block widens the headline text (${before.text} to ${wider.text})`);
    assert(wider.lines < before.lines, `widening changes headline line breaks (${before.lines} to ${wider.lines} lines)`);
    await page.screenshot({ path: join(ART, 'headline-measure-wide.png') });
    // Back to half width for the image beside it.
    await headBlock.focus();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowLeft');
      await frame.locator('[data-pc-head-field="headline"]').waitFor();
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(() => {
      const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
      const home = p.pages.find((d: { pageType: string }) => d.pageType === 'home');
      return home?.content?.header?.widths?.headline === 6;
    });
    // Add an image into the header row.
    const headInsert = frame.locator('.pc-head-insert');
    await headInsert.hover();
    await headInsert.locator('[data-pc-insert-btn]').evaluate((el: HTMLElement) => el.click());
    await frame.locator('[data-pc-add-header="image"]').waitFor({ state: 'visible' });
    await frame.locator('[data-pc-add-header="image"]').evaluate((el: HTMLElement) => el.click());
    await page.getByTestId('image-panel').waitFor();
    await page.getByTestId('panel-back').click();
    await page.getByTestId('image-panel').waitFor({ state: 'detached' });
    const headerState = await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
      const home = p.pages.find((d: { pageType: string }) => d.pageType === 'home');
      return home?.content?.header?.items?.map((i: { kind: string; field?: string }) => i.kind === 'field' ? `field:${i.field}` : i.kind) ?? [];
    });
    assert(headerState.includes('image'), `image joined the header row (${headerState.join(',')})`);
    assert(await frame.locator('.pc-head-row [data-pc-block="image"]').count() === 1, 'header row holds the image block');
    const geometry = await frame.locator('body').evaluate((body: HTMLElement) => {
      const row = body.querySelector('.pc-head-row')?.getBoundingClientRect();
      const firstBody = body.querySelector('.pc-rowwrap [data-pc-block], .pc-content [data-pc-block="text"]')?.getBoundingClientRect();
      return { rowBottom: row?.bottom ?? 0, bodyTop: firstBody?.top ?? 0 };
    });
    assert(geometry.bodyTop >= geometry.rowBottom - 1, 'body blocks do not wrap onto the header row');
    await page.screenshot({ path: join(ART, 'header-section-classic.png') });
    // Design switch: header structure carries, the Classic background fiddle stashes.
    await pickDesign('idesign');
    await frame.locator('body.pc-design-idesign').waitFor();
    assert(await frame.locator('.pc-head-row [data-pc-block="image"]').count() === 1, 'header image carries to iDesign');
    assert((await frame.locator('[data-pc-head-field="headline"][style*="background:#fff7ed"]').count()) === 0, 'Classic header fiddle stashed in iDesign');
    await page.screenshot({ path: join(ART, 'header-section-idesign.png') });
    await pickDesign('classic');
    await frame.locator('[data-pc-head-field="headline"][style*="background:#fff7ed"]').waitFor();
    step('header section: full inspector, width, add image to header row, stash per design');
  }

  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByTestId('site-style').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid=style-drawer]');
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 200 && r.left >= -1 && r.right <= window.innerWidth + 1;
  });
  await page.locator('.style-backdrop').click({ position: { x: 4, y: 120 } });
  await page.getByTestId('style-drawer').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 1280, height: 900 });
  step('drawer fits a narrow screen and closes when you click outside');

  // Download zip from Publish Site in the left panel, and check the built output.
  // The preview never leaves the stage.
  await publishMode();
  assert(await page.locator('[data-testid=drawer] .publish-view').isVisible(), 'the publish form is in the left panel');
  assert(await page.locator('[data-testid=stage] iframe.preview').isVisible(), 'the stage still shows the preview while publishing');
  const cdnNote = await page.getByTestId('publish-cdn-note').textContent() ?? '';
  assert(cdnNote.includes('self-contained'), 'publish panel carries the calm self-contained note');
  await page.locator('[data-setting=siteUrl]').fill('https://dana-example.github.io');
  assert(await page.getByTestId('show-credit').isChecked(), 'footer credit starts on');
  await page.getByTestId('show-credit').uncheck();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('iframe.preview')?.contentDocument;
    return !!doc?.body && !doc.body.innerText.includes('Built with Benchdog Works');
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('zip').click()]);
  const zipPath = join(ART, 'portfolio-site.zip');
  await dl.saveAs(zipPath);
  const list = execFileSync('unzip', ['-Z1', zipPath]).toString();
  for (const f of ['site/index.html', 'site/work/pocket-loop/index.html', 'site/images/pocket-loop/hero.png', 'site/sitemap.xml'])
    assert(list.includes(f), `zip contains ${f}`);
  execFileSync('unzip', ['-q', '-o', zipPath, '-d', ART]);
  assert(readFileSync(join(ART, 'site/sitemap.xml'), 'utf8').includes('https://dana-example.github.io/work/pocket-loop/'), 'sitemap uses site URL');
  const built = readFileSync(join(ART, 'site/work/pocket-loop/index.html'), 'utf8');
  assert(built.includes('<h2>Why it mattered</h2>'), 'built page has the edited heading');
  assert(built.includes('<strong>Shipped</strong> in 2024.') && built.includes('<li>Holds two leads</li>'), 'built page has the edited body as HTML');
  assert(built.includes('Edited in the <strong>Edit</strong> tab.'), 'built page has the Edit-tab text');
  assert(built.includes('<title>Pocket Loop: edited in place | Reyes Studio</title>'), 'built page has the edited title and site-name override');
  assert(built.includes('alt="Pocket Loop on a bag, edited alt"'), 'built page has the edited alt text');
  assert(/<div class="pc-row">\s*<div class="pc-layout-col">\s*<div class="pc-col pc-w-6 pc-block">\s*<div class="pc-text">\s*<h2>Why it mattered<\/h2>[\s\S]*?<div class="pc-layout-col">\s*<div class="pc-col pc-w-6 pc-block">\s*<div class="pc-text">\s*<h2>Approach<\/h2>/.test(built), 'built page: half + half still share a row');
  assert(!/pc-newrow|data-pc-newrow|New row/.test(built), 'built page has no new-row markup');
  assert(/<div class="pc-row">\s*<div class="pc-layout-col">\s*<div class="pc-col pc-w-4 pc-block">[\s\S]*?<h2>Made to be molded<\/h2>[\s\S]*?<div class="pc-layout-col">\s*<div class="pc-col pc-w-8 pc-block">[\s\S]*?<h2>Outcome<\/h2>/.test(built), 'built page has a 1/3 + 2/3 row set from Preview + Edit');
  assert(/pc-head-row[\s\S]*<h1 class="pc-display-page pc-headline">Pocket Loop: edited in place<\/h1>[\s\S]*<p class="pc-subtitle[^"]*">Helion Tools · Product design · 2024<\/p>/.test(built), 'built case study: headline-only h1 with the details below');
  assert(!built.includes('pc-hero"') && readFileSync(join(ART, 'site/index.html'), 'utf8').includes('pc-hero'), 'dark header band only on home');
  assert(!/data-pc-|contenteditable|pc-wctl|tabindex/.test(built), 'built page has no editing markup');
  const builtCss = readFileSync(join(ART, 'site/assets/site.css'), 'utf8');
  assert(builtCss.includes('#0b6e4f'), 'downloaded zip CSS contains the chosen primary');
  assert(builtCss.includes('--pc-primary:#0b6e4f'), 'downloaded zip writes the primary into the shared stylesheet');
  assert(/--pc-image-outline:[^;}]+/.test(builtCss), 'downloaded zip CSS defines the image outline color');
  assert(builtCss.includes('.pc-img-outline{border:1px solid var(--pc-image-outline)}'), 'downloaded zip CSS has the image outline rule');
  assert(builtCss.includes('@media (min-width:1200px){.pc-container{max-width:1140px}}'), 'downloaded zip CSS caps the wide measure at 1140px');
  assert(builtCss.includes('.pc-content{max-width:960px;margin:0 auto}'), 'downloaded zip CSS caps content at the 960px text measure');
  assert(builtCss.includes('.pc-pager{max-width:960px;margin:3rem auto;display:flex'), 'downloaded zip CSS aligns the pager with the text measure');
  assert(built.includes('class="pc-img pc-img-outline"'), 'zip HTML outlines the hero image');
  assert(built.includes('pc-placeholder pc-img-outline'), 'zip HTML still outlines the other images');
  assert(/<div class="pc-placeholder" role="img"[^>]*><span class="pc-placeholder-tag">Image needed<\/span><span>A research photo of how an electrician packs a van/.test(built), 'zip HTML leaves the outline off the image that was turned off');
  const builtHome = readFileSync(join(ART, 'site/index.html'), 'utf8');
  assert(builtHome.includes('pc-card-img pc-img-outline'), 'zip home grid outlines its image');
  assert(builtHome.includes('<span class="pc-brand-owner">Dana R.</span>') && /&copy; \d{4} Dana R./.test(builtHome), 'zip home brand and footer carry the owner override');
  assert(builtHome.includes('<span class="pc-brand-studio"><span aria-hidden="true">&middot;</span> <span>Reyes Studio</span></span>') && !builtHome.includes('pc-site-name'), 'zip home brand carries the studio name beside the owner, no eyebrow line');
  assert(builtHome.includes('<h2>Selected work</h2>') && builtHome.includes('>Selected work</a>'), 'zip home work heading and menu follow the override');
  assert(builtHome.includes('>Pocket Loop case</a>'), 'zip nav carries the hand-edited menu label');
  assert(!builtHome.includes('Built with Benchdog Works') && builtHome.includes('<meta name="generator" content="Benchdog Works v0.9">'), 'zip footer credit hidden, generator metadata stays');
  assert(JSON.parse(readFileSync(join(ART, 'site/benchdog-works.json'), 'utf8')).generator === 'benchdog-works', 'zip manifest generator stays');
  assert(built.includes('<figcaption class="pc-caption">A van, packed</figcaption>'), 'zip case study carries the in-place caption');
  assert(!/data-pc-|contenteditable/.test(builtHome), 'zip home has no editing markup');
  step('download zip from Publish Site: edited text, edited alt, 1/3 + 2/3 row and clean h1 are in the built site');

  // Publish without a token must not call GitHub
  await page.getByTestId('publish').click();
  await page.getByText('Fill in your GitHub username').waitFor();
  step('publish refuses to run without credentials (no network call made)');
  await page.getByTestId('drawer-toggle').click();
  await page.getByTestId('drawer').waitFor({ state: 'hidden' });

  // Open the downloaded site from disk and follow the nav
  const site = await ctx.newPage();
  await site.goto('file://' + join(ART, 'site/index.html'));
  await site.getByRole('heading', { level: 1 }).waitFor();
  // Two measures at a wide viewport: header, hero, work, and footer stop at
  // 1140px; content stops at 960px. Own CSS, no CDN, so assert always.
  const measures = async () => site.evaluate(() => {
    const w = (sel: string) => document.querySelector(sel)?.getBoundingClientRect().width ?? null;
    return { header: w('.header .pc-container'), hero: w('.pc-hero .pc-container'), work: w('#work'), footer: w('.site-footer .pc-container'), content: w('.pc-content'), pager: w('.pc-pager') };
  });
  await site.setViewportSize({ width: 1600, height: 900 });
  const homeWide = await measures();
  for (const [name, width] of [['header', homeWide.header], ['hero', homeWide.hero], ['work', homeWide.work], ['footer', homeWide.footer]] as const) {
    assert(width !== null && Math.abs(width - 1140) < 1, `wide viewport: ${name} stops at the 1140px wide measure (${width})`);
  }
  assert(homeWide.content !== null && Math.abs(homeWide.content - 960) < 1, `wide viewport: home content stops at the 960px text measure (${homeWide.content})`);
  await site.setViewportSize({ width: 1280, height: 900 });
  await site.screenshot({ path: join(ART, '4-site-home.png'), fullPage: true });
  await site.locator('a.pc-card[href^="work/pocket-loop/"]').click();
  await site.waitForURL(/work\/pocket-loop\/(index\.html)?$/);
  assert((await site.title()).startsWith('Pocket Loop: edited in place'), 'case study has its own (edited) title');
  // Long page: content pushes the footer below the fold instead of pinning it.
  await site.setViewportSize({ width: 1280, height: 600 });
  const longFooter = await site.evaluate(() => {
    const footer = document.querySelector('.site-footer')!.getBoundingClientRect();
    return { top: footer.top + window.scrollY, inner: window.innerHeight, scroll: document.documentElement.scrollHeight };
  });
  assert(longFooter.scroll > longFooter.inner && longFooter.top > longFooter.inner, `long page footer is below the fold (${JSON.stringify(longFooter)})`);
  await site.setViewportSize({ width: 1280, height: 900 });
  const splitRow = site.locator('.pc-row').filter({ has: site.getByRole('heading', { name: 'Made to be molded' }) });
  const [a, b] = await Promise.all([splitRow.locator('.pc-block').nth(0).boundingBox(), splitRow.locator('.pc-block').nth(1).boundingBox()]);
  assert(a && b && Math.abs(a.y - b.y) < 2 && b.x > a.x + a.width - 1, 'the 1/3 and 2/3 blocks sit side by side on desktop');
  assert(Math.abs(b.width / a.width - 2) < 0.25, `the 2/3 block is about twice as wide as the 1/3 block (${a.width} vs ${b.width})`);
  await site.screenshot({ path: join(ART, '5-site-case-study.png'), fullPage: true });
  await site.setViewportSize({ width: 1600, height: 900 });
  const caseWide = await measures();
  assert(caseWide.header !== null && Math.abs(caseWide.header - 1140) < 1, `wide viewport: case study header stops at 1140px (${caseWide.header})`);
  assert(caseWide.content !== null && Math.abs(caseWide.content - 960) < 1, `wide viewport: case study content stops at 960px (${caseWide.content})`);
  if (caseWide.pager !== null) {
    assert(Math.abs(caseWide.pager - 960) < 1, `wide viewport: pager aligns with the 960px text measure (${caseWide.pager})`);
  }
  await site.setViewportSize({ width: 390, height: 800 });
  const [m1, m2] = await Promise.all([splitRow.locator('.pc-block').nth(0).boundingBox(), splitRow.locator('.pc-block').nth(1).boundingBox()]);
  assert(m1 && m2 && m2.y > m1.y + m1.height - 1, 'the same blocks stack on a phone');
  await site.close();
  step('downloaded site: 1/3 + 2/3 on desktop, stacked on a phone');

  // Edits survive a reload
  await page.reload();
  assert(!(await drawerOpen()), 'the drawer is still closed after the reload');
  await openDrawer();
  await goPage('caseStudy');
  assert((await page.locator('.stage-title').innerText()).includes('Pocket Loop'), 'the edited case study is listed and opens after reload');
  await settings();
  assert((await saved()).sections[1].heading === 'Why it mattered', 'edit persisted');
  assert((await widthValue(frame.locator('[data-pc-block="text"][data-pc-section="5"] [data-pc-width]'))) === '8', 'width persisted');
  assert((await saved()).images[1].outline === false, 'outline choice persisted');
  assert((await saved()).images[0].outline !== false, 'the other outlines stayed on after reload');
  step('edits and widths are saved in the browser across reloads');

  // Move a text block up from its Options panel: the heading, body and width
  // move together, its photos move with it, and the intro stays put.
  const moveBlock = (i: number) => frame.locator(`[data-pc-block="text"][data-pc-section="${i}"]`);
  const headings = () => frame.locator('[data-pc-field="heading"]').allInnerTexts();
  await moveBlock(4).hover();
  await moveBlock(4).locator('[data-pc-open]').click();
  await page.getByTestId('image-panel').waitFor();
  assert(await page.getByTestId('panel-move-up').isEnabled(), 'Move up is offered for a block below the intro');
  assert(await page.getByTestId('panel-move-down').isEnabled(), 'Move down is offered for a block above the last');
  await page.getByTestId('panel-move-up').click();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')!.contentDocument;
    // The intro has no heading field, so this list holds sections 1 to 5.
    const hs = [...doc!.querySelectorAll('[data-pc-field="heading"]')].map((h) => h.textContent);
    return hs[2] === 'Made to be molded' && hs[3] === 'Prototyping';
  });
  assert((await headings()).join('|') === 'Why it mattered|Approach|Made to be molded|Prototyping|Outcome', 'moving a block up swaps it with the one above');
  assert(await page.getByTestId('panel-move-down').isEnabled(), 'the moved block can move back down');
  await page.keyboard.press('Escape');
  cs = await saved();
  assert(cs.sections.map((s) => s.heading).join('|') === '|Why it mattered|Approach|Made to be molded|Prototyping|Outcome', 'the moved order is saved');
  assert(cs.sections[3].width === 4 && cs.sections[3].heading === 'Made to be molded', 'the width moved with its block');
  assert(cs.images.find((im) => im.id === 'prototype')!.sectionIndex === 4, 'the photo on Prototyping moved with it');
  assert(cs.images.find((im) => im.id === 'van-research')!.sectionIndex === 2, 'the photos on Approach stayed with it');
  // The intro cannot move, and nothing can move above it.
  await moveBlock(1).hover();
  await moveBlock(1).locator('[data-pc-open]').click();
  await page.getByTestId('image-panel').waitFor();
  assert(await page.getByTestId('panel-move-up').isDisabled(), 'the block under the intro cannot move up');
  await page.keyboard.press('Escape');
  await page.reload();
  await goPage('caseStudy');
  await moveBlock(3).locator('[data-pc-field="heading"]').waitFor();
  assert((await saved()).sections.map((s) => s.heading).join('|') === '|Why it mattered|Approach|Made to be molded|Prototyping|Outcome', 'the moved order survives a reload');
  step('Move up/down in Options moves a text block with its width and photos; the intro stays put');

  // Revise the draft: unlock answers, change one, revise, and merge without losing hand edits
  await buildMode();
  await showQuestions();
  assert((await page.getByTestId('answers-notice').innerText()).includes('Answers are locked'), 'answers are locked before the revise');
  await page.getByTestId('unlock-to-edit').click();
  assert(await page.locator('[data-form] [name=outcome]').isEnabled(), 'unlocking makes the answers editable');
  const outcomeField = page.locator('[data-form] [name=outcome]');
  const oldOutcome = await outcomeField.inputValue();
  await outcomeField.fill(oldOutcome + ' It now ships in two colors.');
  await page.getByTestId('stale').waitFor();
  assert((await page.getByTestId('stale').innerText()).includes('Answers changed'), 'changing an answer shows a gentle out-of-date notice');
  assert(await page.locator('.subbar-right [data-testid=goto-revise]').isVisible(), 'the revise prompt is in the subbar, visible with the drawer closed');
  assert(await page.evaluate(() => {
    const stage = document.querySelector('[data-testid=stage]')!;
    return stage.children.length === 1 && !!stage.querySelector('.preview-shell > iframe.preview')
      && !stage.querySelector('.preview-wrap, .stage-hint, .revise-bar');
  }), 'the stage contains only the preview shell, with no hint or revise bar around it');
  assert((await page.getByTestId('revise-notes').count()) === 0, 'the Revise step has no What should change field');
  await page.locator('[data-form] [name=steering]').fill('Mention the two colors in the outcome.');
  const revise = await page.getByTestId('revise-prompt').inputValue();
  assert(revise.includes('"title": "Pocket Loop: edited in place"'), 'revise prompt carries the hand-edited page');
  assert(/Fields the person edited by hand:[\s\S]*Headline \(title\)/.test(revise), 'revise prompt lists hand-edited fields');
  assert(revise.includes('Now: ' + oldOutcome + ' It now ships in two colors.'), 'revise prompt shows the changed answer');
  assert(revise.includes('Guidance for the AI (emphasize, include, or avoid; do not publish) (optional): Mention the two colors in the outcome.'), 'revise prompt includes the steering guidance');
  assert(!revise.includes('Instructions from the person'), 'revise prompt has no separate instructions section');
  await page.getByTestId('copy-revise').click();
  assert((await page.evaluate(() => navigator.clipboard.readText())) === revise, 'Copy revise prompt puts it on the clipboard');
  step('unlocked answers, changed one; out-of-date notice and a revise prompt with edits, changes and steering guidance');

  // Built step 2: revise prompt preview only. The original-prompt copy
  // action, Remove page copy, and the Page settings link are gone.
  assert(await page.getByTestId('revise-prompt-more').isVisible(), 'the revise prompt preview offers Show more');
  assert((await page.locator('details.orig').count()) === 0, 'no collapsed original-prompt textarea remains');
  assert((await page.getByTestId('copy-original').count()) === 0, 'no Copy the original prompt button in the built state');
  assert((await page.getByTestId('clear-content').count()) === 0, 'no Remove page copy button in the built state');
  assert((await page.getByTestId('open-settings').count()) === 0, 'no Page settings link in step 3');
  assert((await page.getByTestId('start-over').count()) === 0, 'no Start this page over in the Build panel; it lives in Page settings');
  step('built panel has no original-prompt, remove-copy, or settings-link buttons');

  const aiPage = JSON.parse(/```portfolio-page\n([\s\S]*?)\n```/.exec(EXAMPLE_REPLIES.caseStudy)![1]);
  aiPage.title = 'Pocket Loop: revised by AI';
  aiPage.sections[2].body = 'AI revised the approach.';
  aiPage.metaDescription = 'AI revised description.';
  // The reply carries no section ids, so stamp the saved ones on it: match by
  // heading, or by body where the heading was edited (section 1) or the body
  // was edited (section 3). Without them the merge cannot tell the moved
  // blocks apart from the AI's order.
  const beforeRevise = await saved();
  for (const s of aiPage.sections) {
    const match = beforeRevise.sections.find((c) => c.heading === s.heading)
      ?? beforeRevise.sections.find((c) => c.body === s.body);
    if (match?.id) s.id = match.id;
  }
  await pasteReply('Here you go:\n```portfolio-page\n' + JSON.stringify(aiPage, null, 2) + '\n```');
  await page.getByTestId('ok').waitFor();
  assert((await page.getByTestId('confirm-modal').count()) === 0, 'no overwrite warning: the reply is merged instead');
  assert((await page.getByTestId('ok').innerText()).includes('you edited by hand'), 'merge says hand edits were kept');
  await page.getByTestId('conflicts').waitFor();
  await page.screenshot({ path: join(ART, '6-revise-conflicts.png'), fullPage: true });
  const titleConflict = page.locator('[data-testid^="conflict-"]').filter({ hasText: 'Headline' });
  assert((await titleConflict.innerText()).includes('Pocket Loop: revised by AI'), 'conflict shows the AI\'s headline next to mine');
  await titleConflict.getByRole('button', { name: "Use AI's" }).click();
  await page.getByTestId('keep-all').click();
  assert((await page.getByTestId('conflicts').count()) === 0, 'review list closes once everything is decided');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'false', 'accepting the revision collapses the questions again');
  await showQuestions();
  assert((await page.getByTestId('answers-notice').innerText()).includes('Answers are locked'), 'answers lock again after accepting the revision');
  assert(await page.locator('[data-form] [name=outcome]').isDisabled(), 'answers are disabled again after accepting the revision');
  cs = await saved();
  assert(cs.title === 'Pocket Loop: revised by AI', 'taking the AI\'s value for one field applies it');
  assert(cs.sections[1].heading === 'Why it mattered', 'keep mine: the hand-edited heading survived');
  assert(cs.sections[5].body.includes('**Shipped** in 2024.'), 'the hand-edited outcome survived');
  assert(cs.sections[2].body === 'AI revised the approach.', 'an untouched field took the AI\'s new text');
  assert(cs.sections.map((s) => s.heading).join('|') === '|Why it mattered|Approach|Made to be molded|Prototyping|Outcome', 'the moved order survived the revise, not the AI\'s order');
  assert(cs.sections[3].width === 4, 'hand-set width survived at the moved index');
  assert(cs.images[1].outline === false, 'hand-set outline survived the revise');
  step('revised reply merged: hand edits kept, untouched fields updated, conflicts resolved one by one and all at once');

  // Move the block back down, so the later removal tests see the original order.
  await moveBlock(3).hover();
  // The strip hangs above the block and can land under the fixed site header
  // after scrolling, so a synthetic click times out on interception. A real
  // Options click is already covered above; dispatch this one directly.
  await moveBlock(3).locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
  await page.getByTestId('image-panel').waitFor();
  await page.getByTestId('panel-move-down').click();
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')!.contentDocument;
    const hs = [...doc!.querySelectorAll('[data-pc-field="heading"]')].map((h) => h.textContent);
    return hs[2] === 'Prototyping' && hs[3] === 'Made to be molded';
  });
  await page.keyboard.press('Escape');
  cs = await saved();
  assert(cs.sections.map((s) => s.heading).join('|') === '|Why it mattered|Approach|Prototyping|Made to be molded|Outcome', 'moving the block back down restores the original order');
  assert(cs.sections[4].width === 4, 'the width moved back with its block');
  step('Move down restores the original order');

  // Click an image in Preview: caption, alt, outline and upload, mirrored in Page settings
  const imgFigure = (i: number) => frame.locator(`[data-pc-figure="${i}"]`);
  await imgFigure(1).waitFor();
  const panelBox = page.getByTestId('image-panel');
  assert((await imgFigure(1).evaluate((el) => getComputedStyle(el).cursor)) === 'pointer', 'images show a pointer cursor in Preview');
  await imgFigure(1).hover();
  assert((await imgFigure(1).evaluate((el) => getComputedStyle(el).outlineStyle)) === 'dotted', 'hovering an image shows a dotted outline');
  const [imageChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    imgFigure(1).locator('[data-pc-empty-image="1"]').click(),
  ]);
  await imageChooser.setFiles('scripts/fixtures/hero2.png');
  await panelBox.waitFor();
  await frame.locator('[data-pc-figure="1"] img').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="image-panel"]')?.textContent?.includes('Replace'));
  assert((await panelBox.innerText()).includes('van-research'), 'clicking an image opens its panel');
  await page.getByTestId('panel-caption').fill('A van, packed');
  await page.getByTestId('panel-alt').fill('');
  assert((await panelBox.locator('[data-err-for=alt]').innerText()).includes('cannot be empty'), 'empty alt text is explained, not applied');
  await page.getByTestId('panel-alt').fill('Van shelves, edited in Preview');
  await page.getByTestId('panel-outline').check();
  await frame.locator('[data-pc-figure="1"] figcaption', { hasText: 'A van, packed' }).waitFor();
  await frame.locator('[data-pc-figure="1"] img[alt="Van shelves, edited in Preview"].pc-img-outline').waitFor();
  step('clicking an image opens a panel; caption, alt text and outline update the preview live');
  await page.screenshot({ path: join(ART, '7-preview-image-panel.png'), fullPage: true });

  await frame.locator('[data-pc-figure="1"] img[alt="Van shelves, edited in Preview"]').waitFor();
  await page.getByTestId('panel-file').waitFor();
  assert((await panelBox.innerText()).includes('Replace'), 'after an upload the panel offers Replace');
  step('clicking the empty image opened the picker and turned the placeholder into the photo');

  const vanSlot = page.getByTestId('slot-van-research');
  if ((await vanSlot.count()) > 0) assert(!(await vanSlot.evaluate((el) => el.classList.contains('is-target'))), 'clicking an image does not jump the drawer');
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  await settings();
  cs = await saved();
  assert(cs.images[1].caption === 'A van, packed', 'the caption set in Preview is saved');
  assert(cs.images[1].alt === 'Van shelves, edited in Preview', 'the alt text set in Preview is saved');
  assert(cs.images[1].outline !== false, 'the outline set in Preview is saved');
  assert((await page.getByTestId('edit-image-1-caption').count()) === 0, 'a visible photo has no caption field in Page settings; it lives in the panel');
  step('the caption, alt text and outline set in Preview are saved; Page settings keeps only the suggested shot for a visible photo');

  // Opening and closing: Escape, click outside, keyboard. A click into the
  // scaled preview can be eaten if the frame shifts or reloads between
  // mousedown and mouseup (seen on Gary's Mac: second click after Escape
  // never opened the panel), so retry the gesture once before waiting.
  const openPanel = async (gesture: () => Promise<void>) => {
    await gesture();
    try {
      await panelBox.waitFor({ timeout: 3000 });
    } catch {
      await gesture();
      await panelBox.waitFor();
    }
  };
  await openPanel(() => imgFigure(1).click());
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  await openPanel(() => imgFigure(1).click());
  await page.locator('.stage-title').click();
  await panelBox.waitFor({ state: 'detached' });
  await openPanel(() => imgFigure(1).click());
  await page.getByTestId('panel-close').click();
  await panelBox.waitFor({ state: 'detached' });
  await openPanel(async () => {
    await frame.locator('[data-pc-block="image"][data-pc-image="1"]').focus();
    await page.keyboard.press('Enter');
  });
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  step('panel closes with Escape, a click outside, and the X; Enter on a focused image opens it');

  // Remove an image and a text block through the confirmation
  const figures = await frame.locator('[data-pc-figure]').count();
  await openPanel(() => imgFigure(1).click());
  await page.getByTestId('panel-remove').click();
  const modal = page.getByTestId('confirm-remove');
  await modal.waitFor();
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'confirm-cancel', 'Cancel has focus in the confirmation');
  assert((await modal.innerText()).includes("You can't undo this."), 'the confirmation says it cannot be undone');
  await page.screenshot({ path: join(ART, '8-preview-remove-confirm.png') });
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  await panelBox.waitFor();
  await page.getByTestId('panel-remove').click();
  await page.getByTestId('confirm-cancel').click();
  await modal.waitFor({ state: 'detached' });
  assert((await frame.locator('[data-pc-figure]').count()) === figures, 'Cancel leaves the image in place');
  await page.getByTestId('panel-remove').click();
  await page.getByTestId('confirm-ok').click();
  await panelBox.waitFor({ state: 'detached' });
  await frame.locator('[data-pc-figure]').nth(figures - 2).waitFor();
  await page.waitForFunction((n) => (document.querySelector<HTMLIFrameElement>('iframe.preview')!.contentDocument?.querySelectorAll('[data-pc-figure]').length ?? n) === n - 1, figures);
  step('Cancel and Escape leave the image alone; Remove takes it off the page');

  const approach = frame.locator('[data-pc-field="heading"]', { hasText: 'Approach' });
  await approach.waitFor();
  const sectionsBeforeRemoval = (await saved()).sections.length;
  await settings();
  assert((await page.getByTestId('slot-van-research').count()) === 0, 'Page settings no longer lists the removed image');
  await frame.locator('[data-pc-block="text"][data-pc-section="2"]').hover(); // the toolbar only takes clicks once its block is hovered
  await frame.locator('[data-pc-block="text"][data-pc-section="2"] [data-pc-open]').click({ force: true });
  await page.getByTestId('panel-remove').click();
  await page.getByTestId('confirm-ok').waitFor();
  await page.getByTestId('confirm-cancel').click();
  await approach.waitFor();
  await page.getByTestId('panel-remove').click();
  await page.getByTestId('confirm-ok').click();
  await approach.waitFor({ state: 'detached' });
  // The preview reloads by replacing the frame document, so wait for the new
  // one to carry the images before counting: a bare count() right after the
  // detach can read the frame mid-reload and see 0.
  await page.waitForFunction((n) => (document.querySelector<HTMLIFrameElement>('iframe.preview')!.contentDocument?.querySelectorAll('[data-pc-figure]').length ?? 0) >= n, 3);
  assert((await frame.locator('[data-pc-figure]').count()) >= 3, 'images that sat on the removed text block stay on the page');
  await settings();
  assert((await saved()).sections.length === sectionsBeforeRemoval - 1, 'Page settings has one text block fewer');
  cs = await saved();
  assert(cs.sections[2].body === 'Edited in the **Edit** tab.', 'a hand edit after the removed block stayed on its block');
  assert(cs.sections[4].body.includes('**Shipped** in 2024.'), 'the hand-edited outcome moved up with its block');
  assert(cs.sections[4].width === 8, 'its hand-set width moved with it');
  step('removing a text block keeps later hand edits on the right blocks');

  await page.reload();
  await goPage('caseStudy');
  await frame.locator('[data-pc-field="heading"]', { hasText: 'Why it mattered' }).waitFor();
  assert((await frame.locator('[data-pc-field="heading"]', { hasText: 'Approach' }).count()) === 0, 'the removed text block stays gone after a reload');
  assert((await frame.locator('[data-pc-figure]').count()) === figures - 1, 'the removed image stays gone after a reload');
  step('removals persist across a reload');

  // Revise the draft brings both back in its reply: they stay removed, hand edits stay put
  await buildMode();
  await pasteReply('```portfolio-page\n' + JSON.stringify(aiPage, null, 2) + '\n```');
  await page.getByTestId('ok').waitFor();
  assert((await page.locator('.warnings').innerText()).includes('brought back something you removed'), 'the revise says the removed parts were left out again');
  await settings();
  assert((await saved()).sections.length === sectionsBeforeRemoval - 1, 'a revised reply does not bring the removed text block back');
  assert((await page.getByTestId('slot-van-research').count()) === 0, 'a revised reply does not bring the removed image back');
  cs = await saved();
  assert(cs.sections[4].body.includes('**Shipped** in 2024.'), 'hand edits still sit on the right block after the revise');
  assert(cs.sections[2].body === 'Edited in the **Edit** tab.', 'the earlier text edit still sits on its own block after the revise');
  step('Revise the draft keeps removed parts removed and hand edits on the right blocks');

  // Style picker: change a heading to H3 and its body to Lead in Preview; Preview, the saved page and the built page agree
  const textBlock = (i: number) => frame.locator(`[data-pc-block="text"][data-pc-section="${i}"]`);
  await textBlock(1).waitFor();
  await openPanel(async () => { await textBlock(1).hover(); await textBlock(1).locator('[data-pc-open]').click(); });
  assert(await page.getByTestId('panel-headingLevel-2').isChecked(), 'the style picker starts at H2');
  assert(await page.getByTestId('panel-headingLevel-3').isDisabled(), 'the first heading cannot be H3: no level is skipped');
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  assert((await textBlock(2).locator('h2').count()) === 1, 'the second block starts with an H2');
  await openPanel(async () => { await textBlock(2).hover(); await textBlock(2).locator('[data-pc-open]').click(); });
  assert((await panelBox.innerText()).includes('Style'), 'a text block panel has a Style section');
  await page.screenshot({ path: join(ART, 'style-picker-panel.png'), fullPage: false });
  await page.getByTestId('panel-headingLevel-3').check();
  await textBlock(2).locator('h3.pc-h5[data-pc-field="heading"]').waitFor();
  await page.getByTestId('panel-bodyStyle-lead').check();
  await textBlock(2).locator('.pc-body.pc-lead').waitFor();
  assert((await textBlock(2).locator('h2').count()) === 0, 'the H2 became an H3 in Preview');
  assert((await frame.locator('h1').count()) === 1, 'the page headline is still the only H1');
  await panelBox.waitFor();
  assert(await page.getByTestId('panel-headingLevel-3').isChecked(), 'the panel shows H3 after the change');
  await page.screenshot({ path: join(ART, 'style-picker-after.png'), fullPage: false });
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  cs = await saved();
  assert(cs.sections[2].headingLevel === 3 && cs.sections[2].bodyStyle === 'lead', 'the saved page has H3 and Lead for that block');
  await openPanel(async () => { await textBlock(3).focus(); await page.keyboard.press('Enter'); }); // by keyboard
  assert(await page.getByTestId('panel-headingLevel-4').isEnabled(), 'H4 is allowed right after an H3');
  await page.getByTestId('panel-bodyStyle-small').check(); // and Small on the next block
  await textBlock(3).locator('.pc-body.pc-small').waitFor();
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  assert((await frame.locator('[data-pc-block="text"][data-pc-section="0"] [data-pc-open]').count()) === 0 || !(await page.getByTestId('panel-headingLevel-2').count()), 'the intro has no style picker');
  await page.reload();
  await goPage('caseStudy');
  await textBlock(2).locator('h3.pc-h5').waitFor();
  await textBlock(2).locator('.pc-body.pc-lead').waitFor();
  await textBlock(3).locator('.pc-body.pc-small').waitFor();
  step('Style picker: H3, Lead and Small set in Preview are saved and survive a reload');

  // Remove a heading and a body text: Hide in the panel hides the heading but
  // keeps its words; the × on a field hides the body. Both come back.
  // (The "Approach" block was removed earlier in the flow, so read the heading
  // that is actually on section 2 instead of assuming its text.)
  const headingText2 = await textBlock(2).locator('[data-pc-field="heading"]').innerText();
  await openPanel(async () => { await textBlock(2).hover(); await textBlock(2).locator('[data-pc-open]').click(); });
  assert(!(await page.getByTestId('panel-headingLevel-none').isChecked()), 'the heading is shown before it is removed');
  await page.getByTestId('panel-headingLevel-none').check();
  await textBlock(2).locator('[data-pc-field="heading"]').waitFor({ state: 'detached' });
  assert((await textBlock(2).locator('h2, h3, h4').count()) === 0, 'Hide in the panel takes the heading off the page in Preview');
  cs = await saved();
  assert(cs.sections[2].headingLevel === 'none' && cs.sections[2].heading === headingText2, 'the removed heading keeps its words in the saved page');
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  await publishMode();
  const [dlH] = await Promise.all([page.waitForEvent('download'), page.getByTestId('zip').click()]);
  const zipH = join(ART, 'portfolio-site-no-heading.zip');
  await dlH.saveAs(zipH);
  execFileSync('unzip', ['-q', '-o', zipH, '-d', join(ART, 'no-heading')]);
  const noHeading = readFileSync(join(ART, 'no-heading/site/work/pocket-loop/index.html'), 'utf8');
  assert(!noHeading.includes(`>${headingText2}</h`), 'the built page has no heading for that block');
  assert(!/data-pc-|contenteditable|pc-field-remove/.test(noHeading), 'the built page has no editing markup');
  await buildMode();
  await openPanel(async () => { await textBlock(2).hover(); await textBlock(2).locator('[data-pc-open]').click(); });
  assert(await page.getByTestId('panel-headingLevel-none').isChecked(), 'the panel shows Hide while the heading is removed');
  await page.getByTestId('panel-headingLevel-3').check();
  await textBlock(2).locator('h3.pc-h5[data-pc-field="heading"]').waitFor();
  assert((await textBlock(2).locator('[data-pc-field="heading"]').innerText()) === headingText2, 'picking a level brings the heading back with its words');
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  const body3 = textBlock(3).locator('[data-pc-field="body"]');
  await body3.hover();
  await textBlock(3).locator('[data-pc-remove-field="body"]').click();
  await textBlock(3).locator('[data-pc-field="body"]').waitFor({ state: 'detached' });
  assert((await textBlock(3).locator('.pc-body').count()) === 0, 'the remove button takes the body text off the page in Preview');
  cs = await saved();
  assert(cs.sections[3].bodyStyle === 'none', 'the removed body is saved as Hide');
  await page.reload();
  await goPage('caseStudy');
  await textBlock(2).locator('h3.pc-h5').waitFor();
  assert((await textBlock(3).locator('.pc-body').count()) === 0, 'the removed body stays removed after a reload');
  assert((await textBlock(3).locator('h2, h3, h4').count()) === 1, 'the block keeps its heading while its body is removed');
  await openPanel(async () => { await textBlock(3).hover(); await textBlock(3).locator('[data-pc-open]').click(); });
  assert(await page.getByTestId('panel-bodyStyle-none').isChecked(), 'the panel shows Hide while the body is removed');
  await page.getByTestId('panel-bodyStyle-small').check();
  await textBlock(3).locator('.pc-body.pc-small').waitFor();
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  step('Remove heading and body: Hide takes them off the page but keeps the words; both come back');

  // Break: the insert menu at a row boundary adds one; marker shows on
  // hover; zip carries no break markup; marker and menu remove it.
  await frame.locator('.pc-row').first().waitFor();
  const rowCount = () => frame.locator('.pc-row').count();
  const rowsBefore = await rowCount();
  const shared = await frame.locator('.pc-row').evaluateAll((rows) => {
    for (const r of rows.slice(1)) {
      const first = r.querySelector('.pc-block');
      if (first?.getAttribute('data-pc-block') === 'text') return first.getAttribute('data-pc-section');
    }
    return null;
  });
  assert(shared !== null, 'a later row starts with a text block to put a break before');
  const target = frame.locator(`[data-pc-block="text"][data-pc-section="${shared}"]`);
  const marker = frame.locator('.pc-break');
  assert((await marker.count()) === 0, 'no break marker before one is added');
  const addBreak = async () => {
    const zone = frame.locator(`.pc-insert:has([data-pc-break-toggle="add"][data-pc-break-section="${shared}"])`);
    await zone.hover();
    await zone.locator('[data-pc-insert-btn]').click();
    await zone.locator('[data-pc-break-toggle="add"]').click();
    await marker.waitFor();
  };
  await addBreak();
  assert((await rowCount()) === rowsBefore, 'a break at a row boundary keeps the row count');
  assert((await marker.count()) === 1, 'the break marker is in the row gap');
  await page.mouse.move(10, 400);
  await target.hover();
  assert((await marker.evaluate((el) => getComputedStyle(el).opacity)) === '1', 'hovering the row shows the break marker');
  step('Break: insert menu adds it; marker is a hover-only gap overlay');

  await publishMode();
  const [dlb] = await Promise.all([page.waitForEvent('download'), page.getByTestId('zip').click()]);
  const zipB = join(ART, 'portfolio-site-break.zip');
  await dlb.saveAs(zipB);
  execFileSync('unzip', ['-q', '-o', zipB, '-d', join(ART, 'break')]);
  const broken = readFileSync(join(ART, 'break/site/work/pocket-loop/index.html'), 'utf8');
  assert((broken.match(/<div class="pc-row">/g) ?? []).length > 0, 'the built page has rows');
  assert(!/pc-break|data-pc-|contenteditable|Remove break/.test(broken), 'the built page has no break marker or editing markup');
  step('Break: the zip page has none of the editing markup');
  await buildMode();
  await marker.waitFor();

  await marker.getByRole('button', { name: /^Remove row break before/ }).focus();
  assert((await marker.getByRole('button').getAttribute('aria-label'))!.startsWith('Remove row break before '), 'the icon button has an aria-label naming the block');
  await page.keyboard.press('Enter');
  await marker.waitFor({ state: 'detached' });
  await page.waitForFunction((sec) => {
    const frame = document.querySelector<HTMLIFrameElement>('iframe.preview');
    return frame?.contentDocument?.activeElement?.getAttribute('data-pc-section') === sec;
  }, shared);
  step('Break: the marker icon button (by keyboard, no confirm) undoes it');

  await addBreak();
  assert((await saved()).sections[Number(shared)].breakBefore === true, 'the break is saved');
  await page.reload();
  await goPage('caseStudy');
  await marker.waitFor();
  await marker.getByRole('button').click();
  await marker.waitFor({ state: 'detached' });
  step('Break: saved, and it survives a reload');

  // Options opens the inspector in the left panel, headed block or not;
  // Escape and Back restore the panel (and the drawer) as they were.
  await page.getByTestId('drawer-toggle').click();
  await page.getByTestId('drawer').waitFor({ state: 'hidden' });
  await textBlock(2).locator('[data-pc-field="heading"]').click();
  assert(!(await drawerOpen()), 'clicking text in the preview leaves the drawer closed');
  await textBlock(2).locator('[data-pc-field="heading"]').blur();
  await textBlock(2).hover();
  // Click Options in the DOM rather than moving the mouse to it: the mouse path from the
  // block to the toolbar can cross the insert zone and hide the toolbar before the click lands.
  await textBlock(2).locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
  await panelBox.waitFor();
  assert(await page.locator('[data-testid=drawer] [data-testid=image-panel]').isVisible(), 'Options opens the inspector in the left panel');
  await page.keyboard.press('Escape');
  await panelBox.waitFor({ state: 'detached' });
  assert(!(await drawerOpen()), 'Escape restores the closed drawer');
  const optHeading = textBlock(2).locator('[data-pc-field="heading"]');
  const optHeadingText = await optHeading.innerText();
  await optHeading.click();
  await optHeading.press('ControlOrMeta+a');
  await optHeading.press('Backspace');
  await optHeading.blur();
  await textBlock(2).hover();
  await textBlock(2).locator('[data-pc-open]').evaluate((el: HTMLElement) => el.click());
  await panelBox.waitFor();
  assert(await page.getByTestId('insp-fontSize').isVisible(), 'heading-less block inspector shows type controls');
  await page.screenshot({ path: join(ART, 'options-opens-inspector.png') });
  await page.getByTestId('panel-back').click();
  await panelBox.waitFor({ state: 'detached' });
  assert(!(await drawerOpen()), 'Back restores the closed drawer');
  // Put the heading back through Page settings.
  await page.getByTestId('drawer-toggle').click();
  await settings();
  await page.getByTestId('edit-section-2-heading').fill(optHeadingText);
  await frame.locator('[data-pc-field="heading"][data-pc-section="2"]', { hasText: optHeadingText }).waitFor();
  step('Options opens the inspector in the left panel; Escape and Back restore what was there');

  await publishMode();
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByTestId('zip').click()]);
  const zip2 = join(ART, 'portfolio-site-style.zip');
  await dl2.saveAs(zip2);
  execFileSync('unzip', ['-q', '-o', zip2, '-d', join(ART, 'style')]);
  const styled = readFileSync(join(ART, 'style/site/work/pocket-loop/index.html'), 'utf8');
  assert(/<h3 class="pc-h5">Prototyping<\/h3>/.test(styled), 'built page has the H3');
  assert(/<h3 class="pc-h5">Prototyping<\/h3>\s*<div class="pc-body pc-lead">/.test(styled), 'built page has the Lead body under it');
  assert(/<div class="pc-body pc-small">/.test(styled), 'built page has the Small body set in Preview');
  assert((styled.match(/<h1[ >]/g) ?? []).length === 1 && !/data-pc-|contenteditable/.test(styled), 'built page keeps one H1 and no editing markup');
  step('the built zip page matches the Preview: H3 with a Lead body');

  // Insert a text block from the preview, and an image block, then a blank page
  await buildMode();
  await frame.locator('[data-pc-insert]').first().waitFor();
  const sectionsBefore = (await saved()).sections.length;
  const zonesBefore = await frame.locator('[data-pc-insert]').count();
  const lastZone = frame.locator('[data-pc-insert]').last();
  await lastZone.hover();
  await lastZone.locator('[data-pc-insert-btn]').click();
  await lastZone.locator('[data-pc-add="text"]').waitFor({ state: 'visible' });
  assert(await lastZone.locator('[data-pc-add="text"]').isVisible(), 'clicking the insert button opens the menu');
  await lastZone.locator('[data-pc-add="text"]').click();
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.sections.length === n, sectionsBefore + 1);
  const addedBody = frame.locator(`[data-pc-field="body"][data-pc-section="${sectionsBefore}"]`);
  await addedBody.waitFor();
  // The preview rewires its editable fields on the iframe load event, which
  // can lag the localStorage update, so wait until the field is editable.
  await page.waitForFunction((sel) => {
    const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
    const el = f?.contentDocument?.querySelector(sel) as HTMLElement | null;
    return !!el && el.isContentEditable;
  }, `[data-pc-field="body"][data-pc-section="${sectionsBefore}"]`);
  await addedBody.fill('A block I added by hand.');
  await addedBody.blur();
  cs = await saved();
  assert(cs.sections.length === sectionsBefore + 1, 'inserting a text block adds a section');
  assert(cs.sections[sectionsBefore].body === 'A block I added by hand.', 'the inserted block keeps the typed text');
  assert(cs.sections[sectionsBefore].handAdded === true, 'the inserted block is marked hand-added');
  assert((await frame.locator('[data-pc-insert]').count()) === zonesBefore + 1, 'one more insert zone after the insert');
  step('insert a text block from the preview and type in it');

  const imagesBefore = (await saved()).images.length;
  const lastZone2 = frame.locator('[data-pc-insert]').last();
  await lastZone2.hover();
  await lastZone2.locator('[data-pc-insert-btn]').click();
  await lastZone2.locator('[data-pc-add="image"]').click();
  await page.getByTestId('image-panel').waitFor();
  assert((await page.getByTestId('image-panel').innerText()).includes('added-'), 'inserting an image opens its panel for the new image');
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem('benchdog-works.project.v1')!).pages.find((d: { pageType: string; content?: unknown }) => d.pageType === 'caseStudy' && d.content).content.images.length === n, imagesBefore + 1);
  await frame.locator('.pc-placeholder', { hasText: 'Add a photo' }).waitFor();
  cs = await saved();
  assert(cs.images.length === imagesBefore + 1, 'inserting an image adds a spot');
  assert(cs.images.at(-1)!.handAdded === true && cs.images.at(-1)!.purpose === 'inline', 'the inserted image is a hand-added inline spot');
  await assertSourceAtTop(page, 'image file');
  assert((await page.getByTestId('panel-source').innerText()).includes('Image file'), 'image panel source is the image file control');
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  const emptyInserted = frame.locator('[data-pc-empty-image]').last();
  // Enter opens the picker; the chooser event occasionally never lands
  // in headless Chrome, so close the panel and retry the same gesture.
  let insertedChooser = null;
  for (let attempt = 0; attempt < 3 && !insertedChooser; attempt++) {
    await emptyInserted.focus();
    const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
    await page.keyboard.press('Enter');
    insertedChooser = await chooser;
    if (!insertedChooser) {
      await page.keyboard.press('Escape');
      await page.getByTestId('image-panel').waitFor({ state: 'detached' }).catch(() => {});
    }
  }
  assert(insertedChooser, 'Enter on the empty image block opens the picker');
  await insertedChooser.setFiles([]);
  await page.getByTestId('image-panel').waitFor();
  await page.keyboard.press('Escape');
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  step('insert an image block; source at sidebar top, Enter on empty block opens the picker');

  // WYSIWYG: the edit chrome adds no height. The gap between two rows in the editable
  // preview is the row margin alone (2rem = 32px), the same as the built site, and the
  // insert zones are absolutely positioned over that gap. The block toolbar sits above
  // its block, in that gap, not beside it.
  const gap = await frame.locator('body').evaluate(() => {
    const rows = [...document.querySelectorAll('.pc-row')];
    if (rows.length < 2) return null;
    const a = rows[0].getBoundingClientRect();
    const b = rows[1].getBoundingClientRect();
    const zone = document.querySelector('.pc-insert')!;
    return { gap: b.top - a.bottom, zonePosition: getComputedStyle(zone).position, zoneHeight: zone.getBoundingClientRect().height };
  });
  assert(gap !== null, 'the preview has at least two rows to measure');
  assert(Math.abs(gap.gap - 32) < 1.5, `the gap between rows in the editable preview is the 32px row margin, not extra zone height (got ${gap.gap})`);
  assert(gap.zonePosition === 'absolute', 'the insert zone is absolutely positioned');
  assert(Math.abs(gap.zoneHeight - 32) < 1.5, 'the insert zone spans the 32px gap');
  const firstBlock = frame.locator('[data-pc-block="text"]').first();
  const restOutline = await firstBlock.evaluate((blk) => getComputedStyle(blk).outlineStyle);
  assert(restOutline === 'none', `a block has no persistent outline at rest (got ${restOutline})`);
  await firstBlock.hover();
  const hoverOutline = await firstBlock.evaluate((blk) => {
    const t = blk.querySelector('.pc-text');
    return t ? getComputedStyle(t).outlineStyle : 'no pc-text';
  });
  assert(hoverOutline === 'dotted', `hovering a text block shows a dotted outline (got ${hoverOutline})`);
  // The toolbar fades in over 0.1s; wait until it is fully shown.
  await firstBlock.locator('.pc-wctl').evaluate((el) => new Promise((res) => {
    const done = () => { if (getComputedStyle(el).opacity === '1') res(true); else requestAnimationFrame(done); };
    done();
  }));
  const ctl = await firstBlock.evaluate((blk) => {
    const c = blk.querySelector('.pc-wctl')!;
    const cs = getComputedStyle(c);
    const cr = c.getBoundingClientRect();
    const b = blk.getBoundingClientRect();
    return { opacity: cs.opacity, ctlLeft: cr.left, ctlWidth: cr.width, ctlHeight: cr.height, ctlBottom: cr.bottom, blockLeft: b.left, blockTop: b.top };
  });
  assert(ctl.opacity === '1', 'hovering a block reveals its toolbar');
  assert(Math.abs(ctl.ctlLeft - ctl.blockLeft) < 1.5, 'the toolbar is left-aligned to its block');
  assert(ctl.ctlBottom <= ctl.blockTop + 1 && ctl.blockTop - ctl.ctlBottom < 8, `the toolbar sits just above the block, in the row gap (bottom ${ctl.ctlBottom}, block top ${ctl.blockTop})`);
  assert(ctl.ctlWidth > 100 && ctl.ctlHeight < 45, `the toolbar is a horizontal strip (got ${ctl.ctlWidth}x${ctl.ctlHeight})`);
  step('WYSIWYG: the row gap in the editable preview is the 32px row margin, and the block toolbar sits above its block');

  // A new case study shows its shell and the empty-state message, and a
  // block added by hand creates it
  await openDrawer();
  await addCase();
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'new case study on a started site shows no gallery');
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('copypasta mode'), 'the message leaves Copypasta mode in place');
  await frame.locator('[data-pc-insert]').first().waitFor();
  assert((await frame.getByRole('heading', { level: 1 }).innerText()) === 'New case study', 'a new case study starts with its name in the header');
  assert((await frame.locator('.pc-instructions').count()) === 0, 'the unedited page has no instruction block');
  assert((await frame.locator('[data-pc-insert]').count()) === 1, 'an unedited page has one insert zone');
  assert((await frame.locator('[data-pc-add-fact]').count()) === 0, 'no Add Fact control; the facts row is gone');
  const newDraft = await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.find((x: { pageType: string; content?: unknown }) => x.pageType === 'caseStudy' && !x.content);
  }) as { pageType: string; content?: unknown } | undefined;
  assert(newDraft !== undefined, 'the new case study has no content yet');
  const blankZone = frame.locator('[data-pc-insert]').first();
  await blankZone.hover();
  await blankZone.locator('[data-pc-insert-btn]').click();
  await blankZone.locator('[data-pc-add="text"]').click();
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.find((x: { content?: { slug: string } }) => x.content?.slug === 'untitled')?.content?.sections?.length === 1;
  });
  assert((await page.getByTestId('theme-gallery-empty').count()) === 0, 'no gallery once the page has content');
  const blankSaved = await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.find((x: { content?: { slug: string } }) => x.content?.slug === 'untitled').content;
  }) as Stored;
  assert(blankSaved.title === 'New case study', 'the new page keeps its name as the title');
  // The first block on a blank page must be typeable, not an invisible intro.
  const firstBody = frame.locator('[data-pc-field="body"][data-pc-section="0"]');
  await firstBody.waitFor();
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
    const el = f?.contentDocument?.body?.querySelector('[data-pc-field="body"][data-pc-section="0"]') as HTMLElement | null;
    return !!el && el.isContentEditable;
  });
  await firstBody.fill('First words on a blank page.');
  await firstBody.blur();
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    const c = p.pages.find((x: { content?: { slug: string } }) => x.content?.slug === 'untitled')?.content;
    return c?.sections?.[0]?.body === 'First words on a blank page.';
  });
  assert((await firstBody.innerText()).includes('First words on a blank page.'), 'the first text block on a blank page is editable and renders the typed text');
  step('a new case study on a started site shows no gallery, and a block added by hand creates it');

  // Setting a title on the new page renames it in the menu and the address too,
  // while both are still at their placeholder ("New case study" / "untitled").
  const newTitle = frame.locator('[data-pc-field="title"]');
  await newTitle.click();
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('[data-testid=preview]');
    const el = f?.contentDocument?.querySelector('[data-pc-field="title"]') as HTMLElement | null;
    return !!el && el.isContentEditable;
  });
  await newTitle.fill('Acme Redesign');
  // The rename is live: menu button and stage title follow before any re-render.
  assert((await page.getByTestId('page-menu').innerText()).includes('Acme Redesign'), 'typing a title renames the page-menu button live');
  assert((await page.locator('.stage-title').innerText()).includes('Acme Redesign'), 'typing a title renames the stage title live');
  await newTitle.press('Enter');
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    const c = p.pages.find((x: { content?: { slug: string } }) => x.content?.slug === 'acme-redesign')?.content;
    return !!c && c.title === 'Acme Redesign' && c.navLabel === 'Acme Redesign';
  });
  await openDrawer();
      assert(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!); const c = p.pages.find((x: { content?: { slug: string } }) => x.content?.slug === 'acme-redesign')?.content; return c?.navLabel === 'Acme Redesign'; }), 'setting the title renames the page and its address');
  step('a title typed on a new case study renames it in the menu and its web address');

  // Remove this case study from Page settings (built), then an unbuilt one too.
  if (await page.getByTestId('image-panel').count()) {
    await page.getByTestId('panel-back').click();
    await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  }
  await openDrawer();
  await page.getByTestId('mode-settings').click();
  assert(await page.getByTestId('remove-case').isVisible(), 'Remove this case study is at the bottom of Page settings');
  await page.getByTestId('remove-case').click();
  assert(await page.getByTestId('confirm-modal').isVisible(), 'Remove opens the in-app confirmation');
  assert((await page.getByTestId('confirm-modal').innerText()).includes('Its answers and copy will be deleted'), 'Remove confirmation names the loss');
  await page.getByTestId('confirm-ok').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=drawer]')!.textContent!.includes('Acme Redesign'));
  assert((await page.locator('.stage-title').innerText()).includes('Home'), 'removing the case study lands back on the first page');
  await addCase();
  await addCase();
  assert(await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.filter((x: { pageType: string }) => x.pageType === 'caseStudy').length === 2;
  }), 'New case study again lands on the unstarted draft, no duplicate created');
  await page.getByTestId('mode-settings').click();
  assert(await page.getByTestId('remove-case').isVisible(), 'an unbuilt case study can be removed from Page settings');
  await page.getByTestId('remove-case').click();
  await page.getByTestId('confirm-ok').click();
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return p.pages.filter((x: { pageType: string }) => x.pageType === 'caseStudy').length === 1;
  });
  step('Remove this case study works from Page settings, built or not');

  // Start this page over lives in Page settings for a built page (Home here). Dismissing
  // the confirmation keeps the copy; accepting clears it back to Build with
  // AI, questions expanded and answers intact.
  await goPage('home');
  await openDrawer();
  await page.getByTestId('mode-settings').click();
  assert(await page.getByTestId('start-over').isVisible(), 'Start this page over is in Page settings for a built page');
  assert((await page.getByTestId('start-over').innerText()) === 'Start this page over', 'the Page settings button reads Start this page over');
  assert((await page.getByTestId('remove-case').count()) === 0, 'no Remove this case study on Home');
  assert((await page.getByTestId('controls').innerText()).includes("Removes this page's copy and your edits. Your answers stay."), 'Start this page over help line names what goes and what stays');
  await page.getByTestId('start-over').click();
  assert(await page.getByTestId('confirm-modal').isVisible(), 'Start this page over opens the in-app confirmation');
  assert((await page.getByTestId('confirm-modal').innerText()).includes('Its copy, hand-added blocks, placed images, and your edits on this page will be removed. Your answers stay.'), 'Start this page over confirmation names the loss');
  await page.keyboard.press('Escape');
  assert((await page.getByTestId('confirm-modal').count()) === 0, 'Escape cancels the confirmation');
  assert(await page.getByTestId('start-over').isVisible(), 'dismissing Start this page over keeps the page built');
  await page.getByTestId('start-over').click();
  await page.getByTestId('confirm-ok').click();
  await page.getByTestId('questions-status').waitFor();
  assert(await page.getByTestId('mode-build').getAttribute('aria-pressed') === 'true', 'Start this page over lands in Build');
  assert((await page.getByTestId('questions-status').innerText()).toUpperCase() === 'TO ANSWER', 'questions read TO ANSWER after Start this page over');
  assert(await page.getByTestId('questions-toggle').getAttribute('aria-expanded') === 'true', 'questions are expanded after Start this page over');
  assert((await page.locator('[data-form] [name=name]').inputValue()) === EXAMPLE_ANSWERS.home.name, 'answers survive Start this page over');
  assert(await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    const home = p.pages.find((x: { pageType: string }) => x.pageType === 'home');
    return !home.content && !home.acceptedAnswers && !!home.answers.name;
  }), 'saved Home has no copy or accepted answers, answers intact');
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('iframe.preview');
    return !!f?.contentDocument?.querySelector('[data-pc-insert]');
  });
  step('Start this page over in Page settings clears the copy, keeps the answers');
  // New site (top bar) regression: with a built case study still on the
  // site, its card shows in Home's work list. Accepting New site must
  // remove it at once and after a reload, back to the four starter pages.
  await page.waitForFunction(() => {
    const f = document.querySelector<HTMLIFrameElement>('iframe.preview');
    return (f?.contentDocument?.querySelectorAll('.pc-card').length ?? 0) >= 1;
  });
  assert((await page.locator('[data-act="reset"]').innerText()) === 'New site', 'the top bar button reads New site');
  await page.locator('[data-act="reset"]').click();
  assert(await page.getByTestId('reset-modal').isVisible(), 'New site opens the in-app confirmation, not a native dialog');
  assert((await page.getByTestId('reset-modal').innerText()).includes('Delete all answers, pages and images in this browser?'), 'New site confirmation names the loss');
  await page.getByTestId('reset-cancel').click();
  assert((await page.getByTestId('reset-modal').count()) === 0, 'Cancel closes the New site confirmation');
  await page.locator('[data-act="reset"]').click();
  await page.getByTestId('reset-confirm').click();
  await page.getByTestId('theme-gallery-empty').waitFor();
  assert((await page.locator('.theme-card').count()) === 6, 'New site shows the theme gallery at once');
  assert(await page.getByTestId('robot-setup').isVisible(), 'New site returns to Robot expanded');
  assert(!(await page.getByTestId('draft-mode-api').isChecked()), 'New site Robot radio is unselected');
  assert((await page.getByTestId('questions-body').count()) === 0, 'New site shows only method selection');
  assert((await page.getByTestId('draft-close').count()) === 0, 'New site gate has no Close button');
  assert((await page.getByTestId('page-menu').innerText()).includes('Home'), 'New site lands on Home');
  assert(await page.evaluate(() => {
    const raw = localStorage.getItem('benchdog-works.project.v1')!;
    const p = JSON.parse(raw);
    return p.pages.length === 4 && p.pages.every((x: { content?: unknown }) => !x.content) && !('draftMode' in p.settings) && !raw.includes('Maya Chen');
  }), 'saved project after New site is the blank starter site, no sample content saved');
  await page.reload();
  await page.getByText('Benchdog Works').first().waitFor();
  await page.getByTestId('theme-gallery-empty').waitFor();
  assert(await page.getByTestId('robot-setup').isVisible(), 'after reload Robot is still expanded at the gate');
  assert(!(await page.getByTestId('draft-mode-api').isChecked()), 'after reload Robot remains unselected');
  assert((await page.getByTestId('page-menu').innerText()).includes('Home'), 'after reload Home remains current');
  assert((await page.locator('.theme-card').count()) === 6, 'gallery returns after reload on an unstarted site');
  step('New site removes the old case studies from the work list, even after reload');



  // Connected modes, with both providers mocked by route interception.
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  const geminiUrls: string[] = [];
  let failHelium = false;
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    geminiUrls.push(req.url());
    const key = req.headers()['x-goog-api-key'];
    if (key !== 'good-key-1234567890') return route.fulfill({ status: 400, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'API key not valid' } }) });
    if (req.method() === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ name: 'models/gemini-3.5-flash-lite' }) });
    if (failHelium && req.url().includes('gemini-helium')) return route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { status: 'NOT_FOUND', message: 'model not found' } }) });
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: EXAMPLE_REPLIES.home }] } }] }) });
  });
  await page.route('http://localhost:11434/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.url().endsWith('/api/tags')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'test-model:latest' }] }) });
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ message: { role: 'assistant', content: EXAMPLE_REPLIES.home } }) });
  });
  await page.getByTestId('gemini-key').fill('short');
  assert(await page.getByTestId('gemini-connect').isDisabled(), 'Connect stays disabled for an implausibly short key');
  await page.getByTestId('gemini-key').fill('bad-key-1234567890');
  assert(!(await page.getByTestId('gemini-connect').isDisabled()), 'Connect enables at a plausible key length');
  await page.getByTestId('gemini-connect').click();
  await page.getByTestId('connect-error').waitFor();
  assert(await page.evaluate(() => !localStorage.getItem('benchdog-works.gemini-key')), 'a rejected key is not saved');
  assert(await page.evaluate(() => ![...document.querySelectorAll<HTMLInputElement>('input[name=draft-mode]')].some((r) => r.checked)), 'a failed connect selects no radio');
  assert((await page.getByTestId('connect-modal').count()) === 0, 'failed connect stays inline, no dialog');
  await page.getByTestId('gemini-key').fill('good-key-1234567890');
  await page.getByTestId('gemini-connect').click();
  await page.getByTestId('robot-connected').waitFor();
  assert(await page.getByTestId('draft-mode-api').isChecked(), 'Robot radio selects only once connected');
  assert((await page.getByTestId('robot-connected').innerText()).includes('Connected to Gemini'), 'connected panel names Gemini');
  assert((await page.getByTestId('gemini-model').innerText()).includes('Gemini 3.5 Flash-Lite'), 'connected auto-selects recommended model by display name');
  assert((await page.getByTestId('gemini-model-help').innerText()) === 'Capable, fast, about 500 requests a day.', 'recommended model helper shows allowance');
  assert(await page.getByTestId('questions-body').isVisible(), 'questions appear once Robot works');
  assert(await page.getByTestId('ai-draft').isVisible(), 'connected draft step appears');
  await assertDraftAccordion('robot-connected', 'draft-option-api', 'Connected Robot');
  await page.screenshot({ path: join(ART, 'connected-gemini.png') });
  await page.locator('[data-testid=draft-option-api] .draft-option-head').click();
  assert((await page.getByTestId('robot-connected').count()) === 0, 'clicking connected Robot rectangle collapses its controls');
  assert(await page.getByTestId('draft-mode-api').isChecked(), 'collapsing connected Robot controls keeps Robot selected');
  await page.locator('[data-testid=draft-option-api] .draft-option-head').click();
  assert(await page.getByTestId('robot-connected').isVisible(), 'clicking collapsed connected Robot rectangle reopens its controls');
  // Returning user: saved key, even with a removed saved model, no gate.
  await page.evaluate(() => localStorage.setItem('benchdog-works.gemini-model', 'gemini-removed'));
  await page.reload();
  await page.getByText('Benchdog Works').first().waitFor();
  assert(await page.getByTestId('questions-body').isVisible(), 'returning saved key skips the method gate');
  assert((await page.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('robot mode'), 'returning card is closed on Robot');
  await page.getByTestId('draft-change').click();
  await page.getByTestId('robot-connected').waitFor();
  assert((await page.getByTestId('gemini-model').innerText()).includes('Gemini 3.5 Flash-Lite'), 'removed saved model falls back to recommended');
  // Model menu keyboard: open, screenshot, arrow to Flash, Enter applies.
  await page.getByTestId('gemini-model').focus();
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('gemini-model-list').waitFor();
  assert((await page.getByTestId('gemini-model-list').getAttribute('role')) === 'listbox', 'model menu is a listbox');
  assert((await page.getByTestId('gemini-model-gemini-3.5-flash-lite').innerText()).includes('RECOMMENDED'), 'menu marks recommended model');
  assert((await page.getByTestId('gemini-model-gemini-helium').innerText()).includes('Powerful, only about 20 free requests a day.'), 'menu shows Helium tradeoff');
  await page.screenshot({ path: join(ART, 'connected-model-menu.png') });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert((await page.getByTestId('gemini-model').innerText()).includes('Gemini 3.8 Flash'), 'keyboard choice applies immediately');
  assert((await page.getByTestId('gemini-model-help').innerText()) === 'Stronger, only about 20 free requests a day.', 'helper follows chosen model');
  assert(await page.evaluate(() => localStorage.getItem('benchdog-works.gemini-model') === 'gemini-3.8-flash'), 'model choice persists');
  // Type-ahead and Escape.
  await page.getByTestId('gemini-model').click();
  await page.keyboard.press('h');
  assert(await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'gemini-model-gemini-helium'), 'type-ahead reaches Helium');
  await page.keyboard.press('Escape');
  assert((await page.getByTestId('gemini-model-list').count()) === 0, 'Escape closes model menu');
  assert((await page.getByTestId('gemini-model').innerText()).includes('Gemini 3.8 Flash'), 'Escape leaves model unchanged');
  await page.getByTestId('draft-close').click();
  assert((await page.getByTestId('robot-setup').count()) === 0, 'setup disappears once connected');
  assert(await page.getByTestId('theme-gallery-empty').isVisible(), 'connecting a mode does not start the site; gallery stays');
  await goPage('about');
  assert(await page.getByTestId('theme-gallery-empty').isVisible(), 'gallery shows on another page while the site is unstarted');
  await goPage('home');
  await page.getByTestId('work-type').fill('Industrial design consulting');
  for (const [name, value] of Object.entries(EXAMPLE_ANSWERS.home)) {
    const field = page.locator(`[data-form] [name=${name}]`);
    if (await field.count()) await field.fill(value);
  }
  await page.getByTestId('ai-draft').click();
  await page.getByTestId('ok').waitFor();
  assert(geminiUrls.some((u) => u.includes('/models/gemini-3.8-flash:generateContent')), 'draft uses the chosen Gemini model');
  assert(await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('benchdog-works.project.v1')!);
    return !!p.pages.find((x: { pageType: string }) => x.pageType === 'home').content;
  }), 'connected Gemini draft built the Home page through the checker');
  // Model-not-found offers the recommended switch.
  await page.getByTestId('draft-change').click();
  await page.getByTestId('gemini-model').click();
  await page.getByTestId('gemini-model-gemini-helium').click();
  await page.getByTestId('draft-close').click();
  failHelium = true;
  await page.getByTestId('ai-draft').click();
  await page.getByTestId('gemini-use-recommended').waitFor();
  await page.getByTestId('gemini-use-recommended').click();
  assert((await page.getByTestId('gemini-model').innerText()).includes('Gemini 3.5 Flash-Lite'), 'model-not-found switch applies recommended model');
  failHelium = false;
  await page.getByTestId('ai-disconnect').click();
  assert(await page.getByTestId('draft-mode-paste').isChecked(), 'disconnect degrades selection to Copypasta');
  assert(await page.evaluate(() => !localStorage.getItem('benchdog-works.gemini-key')), 'disconnect erases the key');
  assert((await page.getByTestId('questions-body').count()) === 1, 'questions remain after disconnect to Copypasta');
  step('Robot inline connect, model menu, returning key, model fallback, disconnect to Copypasta');

  assert(await page.getByTestId('draft-mode-local').isVisible(), 'Nerd mode is offered when the app is served locally');
  assert((await page.getByTestId('nerd-unavailable').count()) === 0, 'no hosted-page Nerd note on localhost');
  await page.getByTestId('draft-mode-local').click();
  await page.getByTestId('nerd-setup').waitFor();
  assert((await page.getByTestId('connect-modal').count()) === 0, 'Nerd setup is inline, no dialog');
  assert(await page.getByTestId('draft-mode-paste').isChecked(), 'Nerd radio stays unselected while setup is open');
  assert(!(await page.getByTestId('draft-mode-local').isChecked()), 'previous Copypasta selection remains during Nerd setup');
  await assertDraftAccordion('nerd-setup', 'draft-option-local', 'Nerd setup');
  await page.locator('[data-testid=draft-option-local] .draft-option-head').click();
  assert((await page.getByTestId('nerd-setup').count()) === 0, 'clicking expanded Nerd rectangle collapses its controls');
  assert(await page.getByTestId('draft-mode-paste').isChecked(), 'collapsing Nerd setup keeps Copypasta selected');
  await page.locator('[data-testid=draft-option-local] .draft-option-head').click();
  assert(await page.getByTestId('nerd-setup').isVisible(), 'clicking collapsed Nerd rectangle expands its controls again');
  await page.getByTestId('ollama-check').click();
  await page.getByTestId('ollama-model').waitFor();
  await page.getByTestId('ollama-use').click();
  await page.getByTestId('nerd-connected').waitFor();
  assert(await page.getByTestId('draft-mode-local').isChecked(), 'Nerd radio selects once connected');
  assert(await page.getByTestId('ai-draft').isVisible(), 'Nerd connected draft step appears');
  await assertDraftAccordion('nerd-connected', 'draft-option-local', 'Connected Nerd');
  await page.screenshot({ path: join(ART, 'connected-nerd.png') });
  await page.getByTestId('draft-close').click();
  await page.getByTestId('ai-draft').click();
  await page.getByTestId('ok').waitFor();
  await page.getByTestId('draft-change').click();
  await page.getByTestId('nerd-connected').waitFor();
  await page.getByTestId('ai-disconnect').click();
  assert(await page.getByTestId('draft-mode-paste').isChecked(), 'Nerd disconnect degrades selection to Copypasta');
  assert(await page.evaluate(() => !localStorage.getItem('benchdog-works.ollama')), 'disconnect erases the Ollama choice');
  step('Nerd inline mirror: setup unselected, connect selected, revise, disconnect to Copypasta');

  // Project file: download, refuse a bad file, cancel, then replace.
  await publishMode();
  const [pdl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('project-download').click()]);
  const projectPath = join(ART, 'benchdog-works-project.zip');
  await pdl.saveAs(projectPath);
  const plist = execFileSync('unzip', ['-Z1', projectPath]).toString();
  assert(plist.includes('manifest.json') && plist.includes('project.json'), 'project file holds manifest and project');
  assert(!plist.includes('site/index.html'), 'project file is not the finished site');
  await page.getByTestId('project-file-input').setInputFiles({ name: 'junk.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') });
  await page.getByTestId('project-import-error').waitFor();
  assert((await page.getByTestId('project-import-modal').count()) === 0, 'bad project file changes nothing');
  await page.getByTestId('project-file-input').setInputFiles(projectPath);
  await page.getByTestId('project-import-modal').waitFor();
  await page.getByTestId('project-import-cancel').click();
  assert((await page.getByTestId('project-import-modal').count()) === 0, 'cancel keeps the current project');
  await page.getByTestId('project-file-input').setInputFiles(projectPath);
  await page.getByTestId('project-import-modal').waitFor();
  await page.getByTestId('project-import-replace').click();
  await page.getByTestId('draft-mode-card').waitFor();
  assert((await page.locator('.stage-title').innerText()).trim().length > 0, 'replace lands on a page with the imported project');
  step('project file: download, bad file refused, cancel, replace');

  // Export as editable: password dialog gates the site download, encrypted
  // copy rides inside the site zip, and it reopens through Open project file.
  await publishMode();
  const editableBelowDownload = await page.evaluate(() => {
    const zip = document.querySelector('[data-testid=zip]')!.getBoundingClientRect();
    const box = document.querySelector('[data-testid=export-editable]')!.getBoundingClientRect();
    return box.top >= zip.bottom && document.body.innerText.includes('password-protected copy you can reopen later');
  });
  assert(editableBelowDownload, 'export as editable sits right below the download button, password wording clear');
  await page.getByTestId('export-editable').check();
  await page.getByTestId('zip').click();
  await page.getByTestId('password-modal').waitFor();
  assert((await page.getByTestId('password-modal').innerText()).includes('no reset'), 'password dialog warns there is no reset');
  const pwForm = await page.evaluate(() => {
    const f = document.querySelector('[data-password-form]');
    const u = f?.querySelector('input[name=username]') as HTMLInputElement | null;
    const pw = f?.querySelector('[data-testid=editable-password]') as HTMLInputElement | null;
    return !!f && u?.autocomplete === 'username' && u.value.includes('Benchdog Works') && pw?.autocomplete === 'new-password';
  });
  assert(pwForm, 'password dialog is a form with username and new-password, for password managers');
  await page.getByTestId('editable-password').fill('a long smoke passphrase');
  await page.getByTestId('editable-password-again').fill('mismatch');
  await page.getByTestId('password-confirm').click();
  await page.getByTestId('password-error').waitFor();
  await page.getByTestId('editable-password').fill('a long smoke passphrase');
  await page.getByTestId('editable-password-again').fill('a long smoke passphrase');
  const [zdl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('password-confirm').click()]);
  const sitePath = join(ART, 'portfolio-site-editable.zip');
  await zdl.saveAs(sitePath);
  const zlist = execFileSync('unzip', ['-Z1', sitePath]).toString();
  assert(zlist.includes('site/editable-project.pce'), 'site zip includes the encrypted editable copy');
  assert(!zlist.includes('project.json'), 'plain project file never rides in the site zip');
  execFileSync('unzip', ['-o', sitePath, 'site/editable-project.pce', '-d', ART]);
  await page.getByTestId('project-file-input').setInputFiles(join(ART, 'site', 'editable-project.pce'));
  await page.getByTestId('password-modal').waitFor();
  await page.getByTestId('editable-password').fill('wrong passphrase');
  await page.getByTestId('password-confirm').click();
  await page.getByTestId('password-error').waitFor();
  await page.getByTestId('editable-password').fill('a long smoke passphrase');
  await page.getByTestId('password-confirm').click();
  await page.getByTestId('project-import-modal').waitFor();
  await page.getByTestId('project-import-cancel').click();
  step('export as editable: password gates download, encrypted copy reopens');

  // Slice B: file download and click-to-play video blocks, inserted from
  // the preview like text and images. Home carries them into the zip.
  await goPage('home');
  await buildMode();
  const mediaFrame = page.frameLocator('[data-testid=preview]');
  await page.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.querySelectorAll('[data-pc-insert]').length > 0;
  });
  const addMedia = async (kind: 'file' | 'video') => {
    const zone = mediaFrame.locator('[data-pc-insert]').last();
    const item = zone.locator(`[data-pc-add="${kind}"]`);
    // The insert menu can close between opening and clicking when the
    // preview reloads under it; reopen and retry rather than timing out.
    for (let attempt = 0; attempt < 3; attempt++) {
      await zone.hover();
      if (!(await item.isVisible().catch(() => false))) {
        await zone.locator('[data-pc-insert-btn]').click();
        await item.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
      }
      if (!(await item.isVisible().catch(() => false))) continue;
      assert(await item.isVisible(), `insert menu offers Add ${kind}`);
      try {
        await item.click({ timeout: 3000 });
        break;
      } catch {
        if (attempt === 2) throw new Error(`insert menu Add ${kind} kept closing before the click landed`);
      }
    }
    await page.getByTestId('image-panel').waitFor();
  };
  await addMedia('file');
  await assertSourceAtTop(page, 'download file');
  assert((await page.getByTestId('panel-source').innerText()).includes('Download file'), 'file panel source is the download file control');
  await page.getByTestId('panel-back').click();
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    mediaFrame.locator('[data-pc-empty-file]').click(),
  ]);
  await fileChooser.setFiles({
    name: 'Capability Sheet.pdf', mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 smoke fixture\n'),
  });
  await page.getByTestId('image-panel').waitFor();
  await mediaFrame.locator('.pc-file-card', { hasText: 'Capability Sheet.pdf' }).waitFor();
  assert((await mediaFrame.locator('.pc-file-card').innerText()).includes('PDF'), 'preview download card shows the type');
  assert((await mediaFrame.locator('.pc-file-card').innerText()).includes('Download'), 'preview download card shows the action');
  // Over the 10 MB limit: refused plainly, the good file stays.
  await page.getByTestId('panel-download-file').setInputFiles({
    name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(11 * 1024 * 1024, 37),
  });
  await page.waitForFunction(() => document.querySelector('[data-err-for="download"]')?.textContent?.includes('limited to 10 MB'));
  assert((await mediaFrame.locator('.pc-file-card').innerText()).includes('Capability Sheet.pdf'), 'oversize file refused, card unchanged');
  await page.getByTestId('panel-file-caption').fill('The one-page version');
  await page.getByTestId('panel-back').click();
  step('insert a file block, source at sidebar top, empty block click picks a PDF, oversize refused plainly');

  await addMedia('video');
  const urlBox = page.getByTestId('panel-video-url');
  await assertSourceAtTop(page, 'video address');
  assert(await page.evaluate(() =>
    document.activeElement?.getAttribute('data-testid') === 'panel-video-url'),
    'video address takes focus on insert');
  // The empty block carries its own address field: invalid refused in
  // place, valid applied with Enter.
  const blockUrl = mediaFrame.getByTestId('preview-video-url');
  await blockUrl.waitFor();
  await page.screenshot({ path: join(ART, 'file-video-empty.png') });
  await blockUrl.fill('https://example.com/not-a-video');
  await blockUrl.press('Enter');
  await mediaFrame.locator('[data-pc-video-url-error]', { hasText: 'not a YouTube or Vimeo' }).waitFor();
  assert((await mediaFrame.locator('.pc-video-empty').count()) === 1, 'invalid in-block address changes nothing');
  // A Vimeo vanity address (username/slug, no numeric id) resolves
  // through oEmbed, route-intercepted here; Apply shows its loading
  // state, the stored address is the canonical numeric form, and the
  // cover comes from the same oEmbed reply's thumbnail, fetched once
  // and stored locally (the preview shows a blob, never the CDN).
  const coverPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64');
  let oembedUrl = '';
  let oembedCalls = 0;
  const vimeoCoverCalls: string[] = [];
  await page.route('https://vimeo.com/api/oembed.json**', async (route) => {
    oembedUrl = route.request().url();
    oembedCalls += 1;
    await new Promise((r) => setTimeout(r, 600));
    await route.fulfill({
      status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        html: '<iframe src="https://player.vimeo.com/video/1234190827?app_id=122963"></iframe>',
        thumbnail_url: 'https://i.vimeocdn.com/video/2210099538-d_1280?region=us',
      }),
    });
  });
  await page.route('https://i.vimeocdn.com/**', async (route) => {
    vimeoCoverCalls.push(route.request().url());
    await route.fulfill({
      status: 200, contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' }, body: coverPng,
    });
  });
  await blockUrl.fill('https://vimeo.com/donhertzfeldt/papertrail?share=copy&fl=cl&fe=ci');
  await mediaFrame.getByTestId('preview-video-url-apply').click();
  await mediaFrame.locator('[data-pc-video-url-apply]', { hasText: 'Adding…' }).waitFor();
  assert(await mediaFrame.getByTestId('preview-video-url-apply').isDisabled(),
    'Apply shows its loading state during the Vimeo lookup');
  await mediaFrame.locator('.pc-video-cover').waitFor();
  await mediaFrame.locator('.pc-video-play').waitFor();
  assert(oembedUrl === 'https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2Fdonhertzfeldt%2Fpapertrail&width=1280',
    'oEmbed lookup sends the vanity address, share parameters dropped');
  assert(oembedCalls === 1 && vimeoCoverCalls.length === 1,
    'vanity cover reuses the oEmbed reply, one lookup and one thumbnail fetch');
  assert(((await mediaFrame.locator('.pc-video-cover').getAttribute('src')) ?? '').startsWith('blob:'),
    'fetched Vimeo cover is stored locally, preview shows a blob not the CDN');
  assert((await urlBox.inputValue()) === 'https://vimeo.com/1234190827',
    'vanity address stored as the canonical numeric address');
  await page.unroute('https://vimeo.com/api/oembed.json**');
  await page.unroute('https://i.vimeocdn.com/**');
  // Changing to a YouTube video fetches its cover: maxres first,
  // hqdefault when maxres does not exist. Stored locally either way.
  const ytCalls: string[] = [];
  let ytMode: 'fallback' | 'fail' | 'ok' = 'fallback';
  await page.route('https://i.ytimg.com/**', async (route) => {
    const u = route.request().url();
    ytCalls.push(u);
    if (ytMode === 'fail' || (ytMode === 'fallback' && u.includes('maxresdefault'))) {
      await route.fulfill({ status: 404, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: coverPng });
    } else {
      await route.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: coverPng });
    }
  });
  // Settled means the panel finished applying this exact address.
  // The preview iframe reloads separately, so preview counts below
  // wait for their own condition instead of asserting instantly.
  const videoSettled = (expectedUrl: string) => page.waitForFunction((url) => {
    const input = document.querySelector<HTMLInputElement>('[data-testid="panel-video-url"]');
    const status = document.querySelector('[data-video-url-status]');
    return !!input && input.value === url && !input.disabled
      && status?.textContent !== 'Adding video…'
      && status?.textContent !== 'Checking Vimeo…';
  }, expectedUrl);
  const videoPreviewCount = (selector: string, count: number, videoId: string) =>
    page.waitForFunction(({ selector, count, videoId }) => {
      const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
      return !!doc?.body
        && !!doc.querySelector(`.pc-video[data-pc-video-embed*="${videoId}"]`)
        && doc.querySelectorAll(selector).length === count;
    }, { selector, count, videoId });
  await urlBox.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await urlBox.press('Tab');
  await mediaFrame.locator('.pc-video-cover').waitFor();
  await videoSettled('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert(ytCalls.join(' ') === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    'YouTube cover tries maxresdefault then hqdefault');
  assert((await urlBox.inputValue()) === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'in-block address applied and the sidebar field agrees');
  assert(!(await page.getByTestId('panel-remove-cover').isDisabled()),
    'fetched cover enables Remove in the panel');
  // A custom cover is never replaced by a fetched one.
  const fetchedCoverSrc = await mediaFrame.locator('.pc-video-cover').getAttribute('src');
  await page.getByTestId('panel-video-cover').setInputFiles('scripts/fixtures/hero.png');
  // A cover already shows, so wait until it is the custom one: storing
  // it revokes the fetched cover's blob and the preview reloads.
  await page.waitForFunction((oldSrc) => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const src = doc?.querySelector('.pc-video-cover')?.getAttribute('src');
    return !!src && src !== oldSrc;
  }, fetchedCoverSrc);
  ytCalls.length = 0;
  await urlBox.fill('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await urlBox.press('Tab');
  await videoSettled('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await videoPreviewCount('.pc-video-cover', 1, 'aqz-KE-bpKQ');
  assert(ytCalls.length === 0, 'changing the address does not fetch over a custom cover');
  assert((await mediaFrame.locator('.pc-video-cover').count()) === 1, 'custom cover survives the address change');
  await urlBox.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await urlBox.press('Tab');
  await videoSettled('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await videoPreviewCount('.pc-video-cover', 1, 'dQw4w9WgXcQ');
  assert(ytCalls.length === 0, 'changing back still does not fetch over a custom cover');
  // Removing the cover sticks for this video; another video fetches,
  // and a failed fetch keeps the video with a plain note and field.
  await page.getByTestId('panel-remove-cover').click();
  await mediaFrame.locator('.pc-video-field').waitFor();
  await urlBox.fill('https://youtu.be/dQw4w9WgXcQ');
  await urlBox.press('Tab');
  await videoSettled('https://youtu.be/dQw4w9WgXcQ');
  await videoPreviewCount('.pc-video-field', 1, 'dQw4w9WgXcQ');
  assert(ytCalls.length === 0, 'removed cover is not refetched for the same video');
  assert((await mediaFrame.locator('.pc-video-cover').count()) === 0, 'plain field shows after removal');
  ytMode = 'fail';
  await urlBox.fill('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await urlBox.press('Tab');
  await page.waitForFunction(() =>
    document.querySelector('[data-video-url-status]')?.textContent?.includes('Could not fetch the YouTube cover image'));
  await videoPreviewCount('.pc-video-field', 1, 'aqz-KE-bpKQ');
  assert((await mediaFrame.locator('.pc-video-field').count()) === 1,
    'failed cover fetch keeps the video on a plain field');
  assert((await urlBox.inputValue()) === 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    'failed cover fetch still added the video');
  ytMode = 'ok';
  ytCalls.length = 0;
  await urlBox.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await urlBox.press('Tab');
  await mediaFrame.locator('.pc-video-cover').waitFor();
  await videoSettled('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert(ytCalls.length === 1 && ytCalls[0].includes('maxresdefault'),
    'changing to another video fetches its cover again');
  await page.unroute('https://i.ytimg.com/**');
  await mediaFrame.locator('.pc-video-play').waitFor();
  assert(await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.querySelectorAll('iframe').length === 0
      && !doc.body.innerHTML.includes('ytimg')
      && !doc.body.innerHTML.includes('vimeocdn');
  }), 'preview video is local cover plus play button, no iframe, no provider hotlink');
  await page.getByTestId('panel-video-caption').fill('The work in motion');
  await page.screenshot({ path: join(ART, 'file-video-panel.png') });
  await page.getByTestId('panel-back').click();
  await mediaFrame.locator('.pc-video-figure .pc-caption', { hasText: 'The work in motion' }).waitFor();
  await page.screenshot({ path: join(ART, 'file-video-preview.png'), fullPage: true });
  // Playable in preview: provider route-blocked, pressing play builds
  // the player and does not open the panel.
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>player</title>' }));
  await mediaFrame.locator('.pc-video-play').click();
  await mediaFrame.locator('.pc-video iframe').waitFor();
  assert(((await mediaFrame.locator('.pc-video iframe').getAttribute('src')) ?? '')
    .startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1'),
    'preview play builds the nocookie player on click only');
  assert((await page.getByTestId('image-panel').count()) === 0, 'preview play does not open the panel');
  await page.screenshot({ path: join(ART, 'file-video-playing.png'), fullPage: true });
  await page.unroute('https://www.youtube-nocookie.com/**');
  step('insert a video block, in-block address, cover plus playable preview');

  await publishMode();
  if (await page.getByTestId('export-editable').isChecked()) await page.getByTestId('export-editable').uncheck();
  const [mdl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('zip').click()]);
  const mediaZip = join(ART, 'portfolio-site-file-video.zip');
  await mdl.saveAs(mediaZip);
  const mlist = execFileSync('unzip', ['-Z1', mediaZip]).toString();
  assert(mlist.includes('site/files/index/Capability-Sheet.pdf'), 'zip contains the download file');
  assert(/site\/images\/index\/video-[a-z0-9]+-cover\.jpg/.test(mlist), 'zip contains the fetched video cover as a local file');
  execFileSync('unzip', ['-q', '-o', mediaZip, '-d', join(ART, 'file-video')]);
  const mediaHome = readFileSync(join(ART, 'file-video/site/index.html'), 'utf8');
  assert(mediaHome.includes('download="Capability Sheet.pdf"'), 'published card downloads under the original name');
  assert(mediaHome.includes('data-pc-video-embed="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&amp;rel=0"'), 'published video embeds through youtube-nocookie');
  assert(!mediaHome.includes('<iframe'), 'published page has no iframe before play is pressed');
  assert(!mediaHome.includes('ytimg') && !mediaHome.includes('vimeocdn'),
    'published page hotlinks no provider thumbnail');
  assert(/class="pc-video-cover" src="images\/index\/video-[a-z0-9]+-cover\.jpg"/.test(mediaHome),
    'published cover is the local fetched file');
  // Open the published page from disk; the provider is route-blocked, so
  // pressing play proves the iframe is built on click without any network.
  const mediaSite = await ctx.newPage();
  await mediaSite.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>player</title>' }));
  await mediaSite.goto(`file://${join(ART, 'file-video/site/index.html')}`);
  await mediaSite.locator('.pc-file-card').scrollIntoViewIfNeeded();
  await mediaSite.screenshot({ path: join(ART, 'file-video-published.png'), fullPage: true });
  await mediaSite.locator('.pc-video-play').click();
  await mediaSite.locator('.pc-video iframe').waitFor();
  assert(((await mediaSite.locator('.pc-video iframe').getAttribute('src')) ?? '').startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1'), 'pressing play builds the nocookie player');
  await mediaSite.close();
  step('publish zip carries the file and cover; play builds the player on click only');

  // Touch (Gary, iPhone, Dec 31): hover reveals the block controls, and
  // iOS spends the first tap on that hover instead of firing click, so
  // the first tap on an image did nothing and the second opened the
  // sidebar. A touch tap now opens the panel on pointerup. An empty
  // image opens the panel only (iOS blocks a programmatic picker); the
  // Add button at the top of the panel is the tap that opens Photos.
  // Setup on the desktop page: an empty image block on Home for the
  // touch page to tap (storage carries over, image bytes do not).
  await goPage('home');
  await buildMode();
  const setupZone = mediaFrame.locator('[data-pc-insert]').last();
  await setupZone.hover();
  await setupZone.locator('[data-pc-insert-btn]').click();
  await setupZone.locator('[data-pc-add="image"]').waitFor({ state: 'visible' });
  await setupZone.locator('[data-pc-add="image"]').click();
  await page.getByTestId('image-panel').waitFor();
  await page.getByTestId('panel-back').click();
  await page.getByTestId('image-panel').waitFor({ state: 'detached' });
  const touchCtx = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    storageState: await ctx.storageState(),
  });
  const touch = await touchCtx.newPage();
  touch.on('pageerror', (e) => errors.push(e.message));
  let touchChoosers = 0;
  touch.on('filechooser', () => { touchChoosers += 1; });
  await touch.goto(`http://localhost:${PORT}/`);
  await touch.getByText('Benchdog Works').first().waitFor();
  const touchFrame = touch.frameLocator('[data-testid=preview]');
  await touchFrame.locator('[data-pc-insert]').first().waitFor();
  // The drawer covers the whole phone width; close it so the preview
  // itself takes the taps.
  if (await touch.getByTestId('drawer').isVisible().catch(() => false))
    await touch.getByTestId('drawer-toggle').tap();
  const touchEmpty = touchFrame.locator('[data-pc-empty-image]').last();
  await touchEmpty.waitFor();
  await touch.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    const title = doc?.querySelector<HTMLElement>('[data-pc-field="title"]');
    return !!doc?.querySelector('[data-pc-empty-image]') && !!title?.isContentEditable;
  });
  await touchEmpty.scrollIntoViewIfNeeded();
  await touchEmpty.tap();
  await touch.getByTestId('image-panel').waitFor();
  await touch.waitForTimeout(400);
  assert(touchChoosers === 0, 'first touch tap on an empty image opens the panel, no programmatic picker');
  await assertSourceAtTop(touch, 'touch image file');
  assert((await touch.getByTestId('panel-file').getAttribute('aria-label')) === 'Add',
    'the Add button is at the top of the touch panel');
  await touch.screenshot({ path: join(ART, 'touch-image-panel.png') });
  // Add through that top button, go back, and the first tap on the now
  // filled image reopens its panel the same way.
  await touch.getByTestId('panel-file').setInputFiles('scripts/fixtures/hero.png');
  await touchFrame.locator('[data-pc-figure]:has(img)').last().waitFor();
  await touch.getByTestId('image-panel').waitFor();
  await touch.getByTestId('panel-back').tap();
  await touch.getByTestId('image-panel').waitFor({ state: 'detached' });
  if (await touch.getByTestId('drawer').isVisible().catch(() => false))
    await touch.getByTestId('drawer-toggle').tap();
  const touchFigure = touchFrame.locator('[data-pc-figure]:has(img) img').last();
  await touchFigure.scrollIntoViewIfNeeded();
  await touchFigure.tap();
  await touch.getByTestId('image-panel').waitFor();
  await assertSourceAtTop(touch, 'touch existing image file');
  assert((await touch.getByTestId('panel-file').getAttribute('aria-label')) === 'Replace',
    'first touch tap on an existing image opens its panel with Replace at the top');
  await touchCtx.close();
  step('touch: first tap opens the image panel, Add/Replace at the top, no programmatic picker');


  // Animal mode end to end (Gary, Jan 1): answers become the page by
  // rule, no AI. Plain and Markdown answers structure into headline,
  // subtitle, intro, headed sections, lists, and image slots; a hand
  // edit survives an update from changed answers, with the conflict
  // named. Fresh context so the first-run gate is real.
  const animalCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const animal = await animalCtx.newPage();
  animal.on('pageerror', (e) => errors.push(e.message));
  await animal.goto(`http://localhost:${PORT}/`);
  await animal.getByText('Benchdog Works').first().waitFor();
  await animal.getByTestId('draft-mode-manual').click();
  assert((await animal.getByTestId('draft-mode-card').innerText()).toLowerCase().includes('animal mode'),
    'Animal selects at once');
  assert(await animal.getByTestId('animal-make').isDisabled(), 'Animal make waits for the required answers');
  await animal.getByTestId('work-type').fill('Industrial design consulting');
  await animal.locator('[data-form] [name=name]').fill('Dana Reyes');
  await animal.locator('[data-form] [name=whatWho]').fill(
    'I help small hardware companies turn rough ideas into factory-ready designs.\n\n## How I work\nOne product at a time, **end to end**, with [plain weekly notes](https://example.com/notes).');
  await animal.locator('[data-form] [name=subhead]').fill('From first sketch to factory-ready files.');
  await animal.locator('[data-form] [name=wantedClients]').fill('Tool makers, outdoor gear brands, small medical-device teams');
  await animal.locator('[data-form] [name=heroImage]').fill('Photo of me at the workbench with foam models');
  assert(await animal.getByTestId('animal-make').isEnabled(), 'Animal make enables once required answers land');
  await animal.getByTestId('animal-make').click();
  const animalFrame = animal.frameLocator('[data-testid=preview]');
  await animalFrame.locator('[data-pc-field="title"]').waitFor();
  assert((await animalFrame.locator('[data-pc-field="title"]').innerText()).includes('I help small hardware companies'),
    'Animal home headline is the value line from the answer');
  assert((await animalFrame.locator('[data-pc-field="subtitle"]').innerText()).includes('first sketch'),
    'Animal home subtitle is the second-line answer');
  assert((await animalFrame.locator('body').innerText()).includes('How I work'),
    'Markdown heading inside an answer becomes a section heading');
  assert((await animalFrame.locator('li').allInnerTexts()).some((x) => x.includes('Tool makers')),
    'comma list answer becomes a list');
  assert((await animalFrame.locator('body').innerText()).includes('Photo of me at the workbench'),
    'described hero image becomes an image slot to fill');
  await animal.screenshot({ path: join(ART, 'animal-home.png'), fullPage: true });
  // Hand-edit the headline, change the answer, update: the hand edit
  // stays and the conflict is named; taking the answer applies it.
  const animalTitle = animalFrame.locator('[data-pc-field="title"]');
  await animalTitle.fill('Hardware ideas, made factory-ready');
  await animalTitle.press('Enter');
  await animal.getByTestId('questions-toggle').click();
  await animal.getByTestId('unlock-to-edit').click();
  await animal.locator('[data-form] [name=whatWho]').fill(
    'I help medical-device teams ship hardware people can actually use.\n\n## How I work\nOne product at a time.');
  assert(await animal.getByTestId('animal-make').isEnabled(), 'Animal update enables when an answer changed');
  await animal.getByTestId('animal-make').click();
  await animal.getByTestId('conflicts').waitFor();
  assert((await animal.getByTestId('conflicts').innerText()).includes('Your answers changed'),
    'Animal conflict names the answers as the source');
  assert((await animalFrame.locator('[data-pc-field="title"]').innerText()).includes('made factory-ready'),
    'hand-edited headline survives the Animal update');
  await animal.locator('[data-conflict-take="0"]').click();
  await animal.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.body.textContent?.includes('medical-device teams ship hardware');
  });
  step('Animal home: answers placed by rule, hand edit kept, conflict named and resolvable');
  // Case study in Animal: plain answers, a metric line, private excluded.
  await animal.getByTestId('page-menu').click();
  await animal.getByTestId('add-menu').click({ force: true });
  await animal.getByTestId('add-case').click({ force: true });
  if (await animal.getByTestId('page-menu-list').isVisible().catch(() => false))
    await animal.getByTestId('page-menu').click({ force: true });
  await animal.locator('[data-form] [name=projectName]').fill('Pocket Loop');
  await animal.locator('[data-form] [name=client]').fill('Helion Tools, a maker of hand tools');
  await animal.locator('[data-form] [name=problem]').fill(
    'Electricians carried test leads in a loose pouch. The leads knotted between calls.\n\nWhy it mattered\nCrews lost time untangling leads every morning.');
  await animal.locator('[data-form] [name=role]').fill('Lead industrial designer, research through prototypes.');
  await animal.locator('[data-form] [name=outcome]').fill('A flat caddy that clips to a tool bag. It went into production in 2024.');
  await animal.locator('[data-form] [name=results]').fill('Adoption rose 42% in three months');
  await animal.locator('[data-form] [name=imagesHave]').fill('van packing photos, two pages of sketches, the production part');
  await animal.locator('[data-form] [name=private]').fill('Do not show the internal cost sheet.');
  await animal.getByTestId('animal-make').click();
  await animal.waitForFunction(() => {
    const doc = document.querySelector<HTMLIFrameElement>('[data-testid=preview]')?.contentDocument;
    return !!doc?.body && doc.body.textContent?.includes('Pocket Loop') && doc.body.textContent?.includes('Helion Tools');
  });
  const animalCase = await animalFrame.locator('body').innerText();
  assert(animalCase.includes('Pocket Loop') && animalCase.includes('Helion Tools'),
    'Animal case title and subtitle come from the answers');
  assert(animalCase.includes('The problem') && animalCase.includes('Why it mattered'),
    'plain short line inside an answer becomes a heading');
  assert(animalCase.includes('Results') && animalCase.includes('42%'),
    'metric answer lands as a Results block');
  assert(!animalCase.includes('cost sheet'), 'must-stay-private answer never publishes');
  assert((await animalFrame.locator('[data-pc-empty-image]').count()) >= 2,
    'described images become slots to fill');
  await animal.screenshot({ path: join(ART, 'animal-case-study.png'), fullPage: true });
  await animalCtx.close();
  step('Animal case study: sections, metric Results, image slots, private excluded');

  assert(errors.length === 0, `no page errors (${errors.join('; ')})`);
  console.log(`\nSmoke test passed. Screenshots in ${ART}`);
} finally {
  await browser.close();
  try {
    if (server.pid && process.platform !== 'win32') process.kill(-server.pid);
    else server.kill();
  } catch { server.kill(); }
}
