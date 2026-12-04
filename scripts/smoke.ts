// Headless smoke test of the BUILT app (run `npm run build` first).
// Flow: fill answers -> copy prompt -> paste a bad reply (errors shown) -> paste the sample
// reply -> attach an image -> preview -> download zip -> open the downloaded site.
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
  page.on('dialog', (d) => d.accept());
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
  step('answers produce the prompt');

  await page.getByTestId('copy').click();
  await page.getByText('Copied!').waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert(clip === prompt, 'clipboard holds the prompt');
  step('copy prompt puts it on the clipboard');
  await page.screenshot({ path: join(ART, '1-prompt.png'), fullPage: true });

  // Bad reply -> friendly errors
  const bad = EXAMPLE_REPLIES.caseStudy.replace(/\s*"title": "[^"]*",/, '');
  await page.getByTestId('reply').fill(bad);
  await page.getByTestId('check').click();
  await page.getByTestId('errors').waitFor();
  assert((await page.getByTestId('errors').innerText()).includes('There is no title.'), 'missing title is reported');
  step('a reply with a missing field shows a friendly error');

  // Good reply -> page built
  await page.getByTestId('reply').fill(EXAMPLE_REPLIES.caseStudy);
  await page.getByTestId('check').click();
  await page.getByTestId('ok').waitFor();
  assert(await page.getByText('The AI assumed').isVisible(), 'assumptions are shown before publishing');
  step('the sample reply validates');

  // Attach an image for the hero placeholder
  const png = readFileSync(resolve('scripts/fixtures/hero.png'));
  await page.getByTestId('img-hero').setInputFiles({ name: 'hero.png', mimeType: 'image/png', buffer: png });
  await page.locator('.thumb img').first().waitFor();
  step('image attached to a placeholder');

  const frame = page.frameLocator('[data-testid=preview]');
  await frame.getByRole('heading', { level: 1 }).filter({ hasText: 'Pocket Loop' }).waitFor();
  assert(await frame.getByText('Image needed').first().isVisible(), 'placeholders visible in preview');
  assert((await frame.locator('img[alt^="Pocket Loop caddy"]').count()) === 1, 'attached hero image in preview');
  await page.screenshot({ path: join(ART, '2-preview.png'), fullPage: true });
  step('preview renders the page with image and placeholders');

  // Home page too, so the site has a real home
  await page.getByTestId('nav-home').click();
  await page.getByTestId('reply').fill(EXAMPLE_REPLIES.home);
  await page.getByTestId('check').click();
  await page.getByTestId('ok').waitFor();
  await frame.getByText('Pocket Loop: a retractable test-lead organizer').first().waitFor();
  step('home page lists the case study');

  // Download zip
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
  step('download zip contains the built site');

  // Publish without a token must not call GitHub
  await page.getByTestId('publish').click();
  await page.getByText('Fill in your GitHub username').waitFor();
  step('publish refuses to run without credentials (no network call made)');

  // Open the downloaded site from disk and follow the nav
  const site = await ctx.newPage();
  await site.goto('file://' + join(ART, 'site/index.html'));
  await site.getByRole('heading', { level: 1 }).waitFor();
  await site.screenshot({ path: join(ART, '3-site-home.png'), fullPage: true });
  await site.locator('a.card[href^="work/pocket-loop/"]').click();
  await site.waitForURL(/work\/pocket-loop\/(index\.html)?$/);
  assert((await site.title()).startsWith('Pocket Loop'), 'case study has its own title');
  await site.screenshot({ path: join(ART, '4-site-case-study.png'), fullPage: true });
  step('downloaded site opens and links work from disk');

  // State survives a reload
  await page.reload();
  await page.getByTestId('nav-caseStudy').getByText('Page ready').waitFor();
  step('work is saved in the browser across reloads');

  assert(errors.length === 0, `no page errors (${errors.join('; ')})`);
  console.log(`\nSmoke test passed. Screenshots in ${ART}`);
} finally {
  await browser.close();
  server.kill();
}
