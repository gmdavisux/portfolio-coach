// Headless smoke test of the BUILT app (run `npm run build` first).
// Flow: fill answers -> copy prompt -> tabs are disabled before a reply -> bad reply (friendly errors)
// -> good reply -> tabs by keyboard -> replace an image on the Edit tab -> edit text and set widths
// in the Preview -> Edit tab shows the same edits -> download zip and check the built HTML
// (edited text, a 2-column row) -> reload keeps the edits -> a new reply warns before overwriting.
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
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
const step = (m: string) => console.log(`✓ ${m}`);
function assert(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(`FAILED: ${msg}`); }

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
  let acceptDialogs = true;
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); return acceptDialogs ? d.accept() : d.dismiss(); });
  await page.goto(`http://localhost:${PORT}/`);
  await page.getByText('Portfolio Coach').first().waitFor();
  step('app loads');

  async function fill(t: PageType) {
    await page.getByTestId(`nav-${t}`).click();
    for (const [name, value] of Object.entries(EXAMPLE_ANSWERS[t])) {
      if (!value) continue;
      await page.locator(`[data-form] [name="${name}"]`).fill(value);
    }
  }

  // Case study: answers -> prompt
  await page.getByTestId('nav-caseStudy').click();
  assert(await page.getByText('Answer the required questions first').isVisible(), 'prompt is gated on required answers');
  await fill('home');
  await fill('caseStudy');
  const prompt = await page.getByTestId('prompt').inputValue();
  assert(prompt.includes('Project name (required): Pocket Loop'), 'prompt includes answers');
  assert(prompt.includes('Measurable results (optional): Not provided.'), 'prompt marks skipped optional answers');
  assert(prompt.includes('Consultant name: Dana Reyes'), 'prompt picks up the Home answers');
  assert(!/\{\{\w+\}\}/.test(prompt), 'prompt has no unfilled placeholders');
  assert(/Layout \(optional\)[\s\S]*"half"/.test(prompt), 'prompt mentions optional width');
  step('answers produce the prompt');

  await page.getByTestId('copy').click();
  await page.getByText('Copied!').waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert(clip === prompt, 'clipboard holds the prompt');
  step('copy prompt puts it on the clipboard');
  await page.screenshot({ path: join(ART, '1-prompt.png'), fullPage: true });

  // Tabs before a valid reply
  assert(await page.getByRole('tablist').count() === 1 && (await page.getByRole('tab').count()) === 3, 'three ARIA tabs');
  assert(await page.getByTestId('tab-build').getAttribute('aria-selected') === 'true', 'build tab selected first');
  assert(await page.getByTestId('tab-preview').isDisabled(), 'Preview tab is disabled before a preview exists');
  assert(await page.getByTestId('tab-edit').isDisabled(), 'Edit tab is disabled before a preview exists');
  step('Preview and Edit tabs are disabled before a valid reply');

  // Bad reply -> friendly errors, tabs still disabled
  const bad = EXAMPLE_REPLIES.caseStudy.replace(/\s*"title": "[^"]*",/, '');
  await page.getByTestId('reply').fill(bad);
  await page.getByTestId('check').click();
  await page.getByTestId('errors').waitFor();
  assert((await page.getByTestId('errors').innerText()).includes('There is no title.'), 'missing title is reported');
  assert(await page.getByTestId('tab-preview').isDisabled(), 'Preview stays disabled after a bad reply');
  step('a reply with a missing field shows a friendly error');

  // Good reply -> page built, tabs enabled
  await page.getByTestId('reply').fill(EXAMPLE_REPLIES.caseStudy);
  await page.getByTestId('check').click();
  await page.getByTestId('ok').waitFor();
  assert(await page.getByText('The AI assumed').isVisible(), 'assumptions are shown before publishing');
  assert(!(await page.getByTestId('tab-preview').isDisabled()) && !(await page.getByTestId('tab-edit').isDisabled()), 'tabs enabled');
  step('the sample reply validates and enables the tabs');

  // Keyboard: arrow keys move between tabs
  await page.getByTestId('tab-build').focus();
  await page.keyboard.press('ArrowRight');
  assert(await page.getByTestId('tab-preview').getAttribute('aria-selected') === 'true', 'ArrowRight selects Preview');
  await page.keyboard.press('End');
  assert(await page.getByTestId('tab-edit').getAttribute('aria-selected') === 'true', 'End selects Edit');
  await page.keyboard.press('Home');
  assert(await page.getByTestId('tab-build').getAttribute('aria-selected') === 'true', 'Home selects Build');
  step('tabs work from the keyboard');

  // Edit tab: replace an image (twice: second pick replaces the first in place)
  await page.getByTestId('tab-edit').click();
  const png = readFileSync(resolve('scripts/fixtures/hero.png'));
  const png2 = readFileSync(resolve('scripts/fixtures/hero2.png'));
  await page.getByTestId('img-hero').setInputFiles({ name: 'hero.png', mimeType: 'image/png', buffer: png });
  await page.locator('.image-edit .thumb img').first().waitFor();
  const src1 = await page.locator('.image-edit .thumb img').first().getAttribute('src');
  await page.getByTestId('img-hero').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: png2 });
  await page.waitForFunction((old) => document.querySelector('.image-edit .thumb img')?.getAttribute('src') !== old, src1);
  assert((await page.locator('.image-edit .thumb img').count()) === 1, 'one image for the hero slot (replaced in place)');
  await page.getByTestId('edit-image-0-alt').fill('Pocket Loop on a bag, edited alt');
  await page.getByTestId('edit-image-0-description').fill('Notes for me');
  step('Edit tab replaces an image in place and keeps alt text/notes editable');

  // Preview: placeholders + attached image; edit text in place
  await page.getByTestId('tab-preview').click();
  const frame = page.frameLocator('[data-testid=preview]');
  await frame.getByRole('heading', { level: 1 }).filter({ hasText: 'Pocket Loop' }).waitFor();
  assert(await frame.getByText('Image needed').first().isVisible(), 'placeholders visible in preview');
  assert((await frame.locator('img[alt="Pocket Loop on a bag, edited alt"]').count()) === 1, 'attached hero image with edited alt in preview');
  assert((await frame.locator('.col-lg-6[data-pc-section="1"], .col-lg-6[data-pc-section="2"]').count()) === 2, 'example starts with a 2-column row');
  step('preview renders the page with image and placeholders');

  const heading = frame.locator('[data-pc-field="heading"][data-pc-section="1"]');
  await heading.fill('Why it mattered');
  await heading.blur();
  const outcome = frame.locator('[data-pc-field="body"][data-pc-section="5"]');
  await outcome.fill('Pocket Loop is in production. **Shipped** in 2024.\n\n- Clips to the bag\n- Holds two leads');
  await outcome.blur();
  await frame.locator('[data-pc-section="5"] strong').filter({ hasText: 'Shipped' }).waitFor();
  assert((await frame.locator('[data-pc-section="5"] li').count()) === 2, 'markdown list rendered after leaving the block');
  const titleEl = frame.locator('[data-pc-field="title"]');
  await titleEl.fill('Pocket Loop: edited in place');
  await titleEl.press('Enter');
  step('text edited in place in the preview (heading, markdown body, title)');

  // Widths: Preview button for "Made to be molded" (section 4)...
  await frame.locator('[data-pc-block="text"][data-pc-section="4"] [data-pc-width="half"]').click();
  await frame.locator('.col-lg-6[data-pc-section="4"]').waitFor();
  assert((await frame.locator('[data-pc-field="heading"][data-pc-section="1"]').innerText()) === 'Why it mattered', 'edit survived the layout reload');
  await page.screenshot({ path: join(ART, '2-preview.png'), fullPage: true });
  step('width set from the preview control');

  // ...and the Edit tab select for "Outcome" (section 5); Edit tab shows the preview edits
  await page.getByTestId('tab-edit').click();
  assert((await page.getByTestId('edit-section-1-heading').inputValue()) === 'Why it mattered', 'Edit tab shows the in-preview heading edit');
  assert((await page.getByTestId('edit-section-5-body').inputValue()).includes('**Shipped** in 2024.'), 'Edit tab shows the in-preview body edit');
  assert((await page.getByTestId('edit-page-title').inputValue()) === 'Pocket Loop: edited in place', 'Edit tab shows the title edit');
  assert((await page.getByTestId('width-text-4').inputValue()) === 'half', 'Edit tab shows the width set in the preview');
  await page.getByTestId('width-text-5').selectOption('half');
  await page.getByTestId('edit-section-3-body').fill('Edited in the **Edit** tab.');
  await page.getByTestId('edit-page-slug').fill('Bad Slug');
  assert((await page.locator('[data-err-for="page:slug"]').innerText()).includes('lowercase'), 'invalid slug is explained, not applied');
  await page.getByTestId('edit-page-slug').fill('pocket-loop');
  await page.screenshot({ path: join(ART, '3-edit.png'), fullPage: true });
  step('Edit tab stays in sync, sets widths, and validates the slug');

  // Home page too, so the site has a real home
  await page.getByTestId('nav-home').click();
  await page.getByTestId('reply').fill(EXAMPLE_REPLIES.home);
  await page.getByTestId('check').click();
  await page.getByTestId('ok').waitFor();
  await page.getByTestId('open-preview').click();
  await frame.getByText('Pocket Loop: edited in place').first().waitFor();
  step('home page lists the case study (with its edited title)');

  // Download zip and check the built output
  await page.getByTestId('nav-publish').click();
  await page.locator('[data-setting=siteUrl]').fill('https://dana-example.github.io');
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
  assert(built.includes('<title>Pocket Loop: edited in place | Reyes Product Studio</title>'), 'built page has the edited title');
  assert(built.includes('alt="Pocket Loop on a bag, edited alt"'), 'built page has the edited alt text');
  assert(/<div class="row g-4 pc-row">\s*<div class="col-12 col-lg-6 pc-block pc-block-half">[\s\S]*?Why it mattered[\s\S]*?<div class="col-12 col-lg-6 pc-block pc-block-half">[\s\S]*?<h2>Approach<\/h2>/.test(built), 'built page has a 2-column row (problem + approach)');
  assert(/<div class="row g-4 pc-row">\s*<div class="col-12 col-lg-6 pc-block pc-block-half"[^>]*>[\s\S]*?<h2>Made to be molded<\/h2>[\s\S]*?<div class="col-12 col-lg-6 pc-block pc-block-half">[\s\S]*?<h2>Outcome<\/h2>/.test(built), 'built page has a 2-column row set from Preview + Edit');
  assert(!/data-pc-|contenteditable|pc-wctl/.test(built), 'built page has no editing markup');
  step('download zip: edited text, edited alt, and 2-column rows are in the built site');

  // Publish without a token must not call GitHub
  await page.getByTestId('publish').click();
  await page.getByText('Fill in your GitHub username').waitFor();
  step('publish refuses to run without credentials (no network call made)');

  // Open the downloaded site from disk and follow the nav
  const site = await ctx.newPage();
  await site.goto('file://' + join(ART, 'site/index.html'));
  await site.getByRole('heading', { level: 1 }).waitFor();
  await site.screenshot({ path: join(ART, '4-site-home.png'), fullPage: true });
  await site.locator('a.card[href^="work/pocket-loop/"]').click();
  await site.waitForURL(/work\/pocket-loop\/(index\.html)?$/);
  assert((await site.title()).startsWith('Pocket Loop: edited in place'), 'case study has its own (edited) title');
  await site.setViewportSize({ width: 1280, height: 900 });
  const [a, b] = await Promise.all([
    site.locator('.pc-row').first().locator('.pc-block').nth(0).boundingBox(),
    site.locator('.pc-row').first().locator('.pc-block').nth(1).boundingBox(),
  ]);
  assert(a && b && Math.abs(a.y - b.y) < 2 && b.x > a.x + a.width - 1, 'the two half-width blocks sit side by side on desktop');
  await site.screenshot({ path: join(ART, '5-site-case-study.png'), fullPage: true });
  await site.setViewportSize({ width: 390, height: 800 });
  const [m1, m2] = await Promise.all([
    site.locator('.pc-row').first().locator('.pc-block').nth(0).boundingBox(),
    site.locator('.pc-row').first().locator('.pc-block').nth(1).boundingBox(),
  ]);
  assert(m1 && m2 && m2.y > m1.y + m1.height - 1, 'the same blocks stack on a phone');
  await site.close();
  step('downloaded site: 2 columns on desktop, stacked on a phone');

  // Edits survive a reload
  await page.reload();
  await page.getByTestId('nav-caseStudy').getByText('Page ready (edited)').waitFor();
  await page.getByTestId('nav-caseStudy').click();
  await page.getByTestId('tab-edit').click();
  assert((await page.getByTestId('edit-section-1-heading').inputValue()) === 'Why it mattered', 'edit persisted');
  assert((await page.getByTestId('width-text-5').inputValue()) === 'half', 'width persisted');
  step('edits and widths are saved in the browser across reloads');

  // Pasting a new reply on an edited page warns first
  await page.getByTestId('tab-build').click();
  acceptDialogs = false;
  await page.getByTestId('check').click();
  await page.getByTestId('kept').waitFor();
  assert(dialogs.some((m) => m.includes('edits you made by hand')), 'overwrite warning was shown');
  await page.getByTestId('tab-edit').click();
  assert((await page.getByTestId('edit-section-1-heading').inputValue()) === 'Why it mattered', 'declining keeps the edits');
  await page.getByTestId('tab-build').click();
  acceptDialogs = true;
  await page.getByTestId('check').click();
  await page.getByTestId('ok').waitFor();
  await page.getByTestId('tab-edit').click();
  assert((await page.getByTestId('edit-section-1-heading').inputValue()) === 'The problem', 'accepting replaces the edits');
  step('a new reply on an edited page warns first; declining keeps edits, accepting replaces them');

  assert(errors.length === 0, `no page errors (${errors.join('; ')})`);
  console.log(`\nSmoke test passed. Screenshots in ${ART}`);
} finally {
  await browser.close();
  server.kill();
}
