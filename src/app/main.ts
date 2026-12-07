import { QUESTIONS, PAGE_TYPE_LABEL, missingRequired, DEFAULT_WORK_TYPE, WORK_TYPE_QUESTION } from '../core/questions.ts';
import { buildPrompt, buildRevisePrompt, changedAnswers } from '../core/prompt.ts';
import { extractHandback } from '../core/extract.ts';
import { buildSite, renderPage } from '../core/render.ts';
import { makeZip } from '../core/zip.ts';
import { publishToGitHub, pagesUrlFor } from '../core/publish.ts';
import { escapeHtml as esc, markdownToHtml } from '../core/markdown.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../core/example.ts';
import { COMMON_WIDTHS, OTHER_WIDTHS, headingLevels, imageWidth, maxHeadingLevel, sectionWidth, type BlockRef } from '../core/blocks.ts';
import { addEdited, changedPaths, displayValue, takeAi, mergeRevision } from '../core/merge.ts';
import { migrateProject } from '../core/migrate.ts';
import { dropRemoved, removeImage, removeSection } from '../core/remove.ts';
import { isLedeSection, setBlockBreak, setBlockWidth, setFactField, setImageField, setImageOutline, setPageField, setSectionField, setBodyStyle, setHeadingLevel, type EditResult } from '../core/edit.ts';
import { EDIT_CSS } from '../core/site-css.ts';
import { FONT_OPTIONS, STYLE_PRESETS, activePresetId, canonicalHex, isDefaultStyle, isFontId, isRadius, resolveStyle, siteCss, styleContrastWarnings } from '../core/style.ts';
import { BODY_STYLES, HEADING_LEVELS, type BodyStyle, type CornerRadius, type HeadingLevel, type ImageFile, type ImageStore, type PageDraft, type PageType, type PortfolioPageV1, type SiteProject, type SiteStyle } from '../core/types.ts';
import { createPanel, type PanelModel, type Target } from './preview-panel.ts';
import { clearProject, imageDb, loadProject, publishTargetStore, saveProject, tokenStore } from './store.ts';

// ---------------- state ----------------
const blank = (): SiteProject => ({
  version: 1,
  settings: { siteUrl: '', workType: DEFAULT_WORK_TYPE },
  pages: (['home', 'about', 'caseStudy', 'contact'] as PageType[]).map((t) => newDraft(t)),
});
function newDraft(t: PageType): PageDraft {
  return { id: `${t}-${Math.random().toString(36).slice(2, 8)}`, pageType: t, answers: {} };
}

type Tab = 'build' | 'preview' | 'edit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'build', label: '1 Build page' },
  { id: 'preview', label: '2 Preview' },
  { id: 'edit', label: '3 Edit' },
];

let project: SiteProject = migrateProject(loadProject() ?? blank());
let images: Record<string, ImageFile> = {}; // key: draftId/imageId
let view: string = project.pages[0].id; // a draft id, or "publish"
let tab: Tab = 'build';
let previewMode: 'desktop' | 'phone' = 'desktop';
let previewScroll = 0;
let previewRefocus = '';
let styleOpen = false;
interface CheckResult { errors: string[]; warnings: string[]; kept?: boolean; merged?: number }
const results: Record<string, CheckResult> = {};
const objectUrls: Record<string, string> = {};

const DESKTOP_W = 1100; // the preview iframe is this wide on "Desktop", so Bootstrap's desktop columns apply
const PHONE_W = 390;
const PREVIEW_H = 720;

const persist = () => saveProject(project);
/** Answers are read-only once the AI has written the page, until the user unlocks them. */
const locked = (d: PageDraft) => !!d.content && !d.answersUnlocked;
function siteNames(): string[] {
  const home = project.pages.find((p) => p.pageType === 'home');
  return [home?.answers.siteName ?? '', home?.answers.name ?? ''].filter((s) => s.trim());
}
const current = () => project.pages.find((p) => p.id === view);
const app = document.getElementById('app')!;

/** Images keyed the way the renderer wants them: "<slug>/<imageId>". */
function imagesBySlug(): ImageStore {
  const out: ImageStore = {};
  for (const d of project.pages) {
    if (!d.content) continue;
    for (const im of d.content.images) {
      const f = images[`${d.id}/${im.id}`];
      if (f) out[`${d.content.slug}/${im.id}`] = f;
    }
  }
  return out;
}

function pageName(d: PageDraft): string {
  if (d.pageType === 'caseStudy') return d.content?.navLabel || d.answers.projectName?.trim() || 'New case study';
  return PAGE_TYPE_LABEL[d.pageType];
}

function status(d: PageDraft): { cls: string; text: string } {
  if (d.content && changedAnswers(d).length) return { cls: 'mid', text: 'Answers changed' };
  if (d.content) return { cls: 'done', text: d.manualEdits ? 'Page ready (edited)' : 'Page ready' };
  if (missingRequired(d.pageType, d.answers).length) return { cls: 'todo', text: 'Answer questions' };
  return { cls: 'mid', text: 'Prompt ready' };
}

function renderKeepScroll(): void {
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}

// ---------------- render ----------------
function render(): void {
  panel.close(false);
  const d = current();
  if (d && !d.content && tab !== 'build') tab = 'build';
  app.innerHTML = `
  <header class="topbar">
    <div class="brand">Portfolio Coach <span class="tag">v0</span></div>
    <div class="top-actions">
      <button data-act="example" class="ghost">Load example</button>
      <button data-act="reset" class="ghost">Start over</button>
    </div>
  </header>
  <div class="layout">
    <nav class="sidebar" aria-label="Pages">
      <h2>Your site</h2>
      <ol class="pages">
        ${project.pages.map((p) => {
          const s = status(p);
          return `<li><button data-go="${p.id}" class="${p.id === view ? 'current' : ''}" data-testid="nav-${p.pageType}">
            <span class="pname">${esc(pageName(p))}</span>
            <span class="pill ${s.cls}">${s.text}</span></button></li>`;
        }).join('')}
      </ol>
      <button data-act="add-case" class="ghost small">+ Add a case study</button>
      <hr>
      <button data-go="publish" class="${view === 'publish' ? 'current' : ''} publish-link" data-testid="nav-publish">Download or publish &rarr;</button>
    </nav>
    <main class="main ${d && tab === 'preview' ? 'wide' : ''}">${d ? pageView(d) : publishView()}</main>
  </div>
  ${styleDrawer()}`;
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (frame) {
    // srcdoc can parse before or after we get here, and the load event waits on the CDN CSS.
    // Keep trying until the editable fields exist so typing works as soon as the page is visible.
    const kick = () => wirePreview(frame);
    frame.addEventListener('load', kick);
    const watch = () => {
      if (!frame.isConnected) return;
      kick();
      if (frame.contentDocument !== wiredPreview) requestAnimationFrame(watch);
    };
    watch();
    fitPreview();
  }
}

function tabsHtml(d: PageDraft): string {
  const has = !!d.content;
  return `<div class="tabs" role="tablist" aria-label="Steps for this page">${TABS.map((t) => {
    const disabled = t.id !== 'build' && !has;
    const sel = t.id === tab;
    return `<button role="tab" type="button" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}"
      data-tab="${t.id}" data-testid="tab-${t.id}" ${disabled ? 'disabled title="Available after the AI reply has been checked"' : ''}>${t.label}</button>`;
  }).join('')}</div>`;
}

function pageView(d: PageDraft): string {
  const body = tab === 'preview' && d.content ? previewPanel(d) : tab === 'edit' && d.content ? editPanel(d, d.content) : buildPanel(d);
  return `
  <h1>${esc(pageName(d))} <small>${PAGE_TYPE_LABEL[d.pageType]}</small></h1>
  ${tabsHtml(d)}
  <div role="tabpanel" id="panel-${tab}" aria-labelledby="tab-${tab}" tabindex="0" class="panel">${body}</div>`;
}

// ---------- tab 1: build ----------
function buildPanel(d: PageDraft): string {
  const qs = QUESTIONS[d.pageType];
  const missing = missingRequired(d.pageType, d.answers);
  const res = results[d.id];
  const intro: Record<PageType, string> = {
    home: 'Your name, what you do, and who for. The home page also lists your case studies automatically.',
    about: 'Who you are, who you help, and what you offer. About and Services stay on one page.',
    caseStudy: 'This is the heart of the portfolio. Answer what you can and skip what you do not have. Never invent a number to fill a blank.',
    contact: 'How people reach you. Your email becomes a big button on the page.',
  };
  return `
  <p class="lead">${intro[d.pageType]}</p>

  <section class="step">
    <h2><span class="num">1</span> Answer the questions</h2>
    ${locked(d) ? `<div class="notice lock-note" data-testid="answers-locked">
      <strong>Answers are locked.</strong> The AI has written this page from them, so they stay put to match it.
      To change an answer, unlock them, edit, then use <em>Revise with AI</em> below. Changes you made to the page by hand are kept.
      <div class="row"><button type="button" class="ghost small" data-act="unlock" data-testid="unlock-answers">Unlock answers</button></div></div>` : ''}
    <div data-slot="stale">${staleNotice(d)}</div>
    <label class="q">
      <span class="qtext">${esc(WORK_TYPE_QUESTION.text)}</span>
      <span class="qhelp">${esc(WORK_TYPE_QUESTION.help)}</span>
      <input data-setting="workType" data-testid="work-type" value="${esc(project.settings.workType ?? DEFAULT_WORK_TYPE)}">
    </label>
    <form class="questions${locked(d) ? ' locked' : ''}" data-form="${d.id}">
      ${qs.map((q) => `
        <label class="q">
          <span class="qtext">${esc(q.text)} <span class="${q.required ? 'req' : 'opt'}">${q.required ? 'Required' : 'Optional'}</span></span>
          ${q.multiline
            ? `<textarea name="${q.id}" rows="3"${locked(d) ? ' readonly' : ''}>${esc(d.answers[q.id] ?? '')}</textarea>`
            : `<input name="${q.id}" value="${esc(d.answers[q.id] ?? '')}"${locked(d) ? ' readonly' : ''}>`}
        </label>`).join('')}
    </form>
  </section>

  ${d.content ? reviseStep(d) : `<section class="step">
    <h2><span class="num">2</span> Copy the prompt into any AI</h2>
    <p>Paste it into ChatGPT, Grok, Claude, or any chat AI. It may ask up to three questions first; answer them in that chat.</p>
    <div data-slot="prompt">${promptBlock(d, missing.map((q) => q.label))}</div>
  </section>`}

  <section class="step">
    <h2><span class="num">3</span> ${d.content ? 'Paste the revised reply here' : "Paste the AI's reply here"}</h2>
    <p>Paste the whole reply (chatter is fine). The app finds the <code>portfolio-page</code> block and checks it.
    ${d.content ? 'Anything you changed by hand stays as you left it; everything else is updated from the reply. If the AI also changed something you edited, you get to choose.' : ''}</p>
    ${d.content && d.manualEdits && !d.editedFields ? '<div class="notice">You edited this page by hand before this version of the app tracked edits. Pasting a new reply will replace those edits (you will be asked first).</div>' : ''}
    <textarea data-reply="${d.id}" rows="8" placeholder="Paste the AI's reply…" data-testid="reply">${esc(d.rawReply ?? '')}</textarea>
    <div class="row">
      <button data-act="check" data-testid="check">${d.content ? 'Check reply and update page' : 'Check reply and build page'}</button>
      ${d.content ? '<button data-act="clear-content" class="ghost">Remove page copy</button>' : ''}
    </div>
    ${res ? resultBlock(res) : ''}
    ${conflictsBlock(d)}
    ${d.content ? `<div class="row"><button data-tab-go="preview" data-testid="open-preview">Open the preview &rarr;</button><button data-tab-go="edit" class="ghost">Edit text and images</button></div>` : ''}
    ${d.content ? aiNotes(d) : ''}
  </section>

  ${d.pageType === 'caseStudy' ? '<p><button data-act="remove-case" class="danger ghost">Remove this case study</button></p>' : ''}`;
}

/** Shown when answers changed after the page was written. */
function staleNotice(d: PageDraft, withButton = true): string {
  if (!d.content) return '';
  const n = changedAnswers(d).length;
  if (!n) return '';
  return `<div class="notice stale" data-testid="stale">You changed ${n === 1 ? 'an answer' : `${n} answers`} since the AI wrote this page, so the page may be out of date.
    ${withButton ? '<button type="button" class="small" data-act="goto-revise">Revise with AI</button>' : 'Use <em>Revise with AI</em> below to update it.'}</div>`;
}

function reviseStep(d: PageDraft): string {
  return `<section class="step" id="revise">
    <h2><span class="num">2</span> Revise with AI</h2>
    <p>Want the AI to improve this page or catch up with changed answers? Say what you want (optional), copy the prompt, and paste it into the same chat or a new one.
    It includes the page as it is now, with your hand edits, and asks the AI to leave those alone unless you say otherwise.</p>
    <label class="q"><span class="qtext">What should change? <span class="opt">Optional</span></span>
      <textarea data-revise-notes rows="3" data-testid="revise-notes" placeholder="For example: make the intro shorter, or mention the patent.">${esc(d.reviseNotes ?? '')}</textarea></label>
    <textarea readonly rows="10" class="prompt" data-testid="revise-prompt" id="revise-prompt">${esc(buildRevisePrompt(d, project))}</textarea>
    <div class="row"><button data-act="copy" data-copy-from="#revise-prompt" data-testid="copy-revise">Copy revise prompt</button><span class="copied" aria-live="polite"></span></div>
    <details class="orig"><summary>The original prompt (starts the page from scratch)</summary>
      <div data-slot="prompt">${promptBlock(d, missingRequired(d.pageType, d.answers).map((q) => q.label))}</div></details>
  </section>`;
}

const showVal = (path: string, v: unknown) => { const s = displayValue(path, v); return s ? esc(s) : '<em>(empty)</em>'; };

function conflictsBlock(d: PageDraft): string {
  const cs = d.conflicts ?? [];
  if (!cs.length) return '';
  return `<div class="conflicts" data-testid="conflicts">
    <strong>The AI suggested changes to ${cs.length === 1 ? 'a field' : `${cs.length} fields`} you edited by hand.</strong>
    <p>Your version is on the page now. Choose which to keep for each one.</p>
    <div class="row"><button type="button" class="small" data-act="keep-all" data-testid="keep-all">Keep all mine</button>
      <button type="button" class="ghost small" data-act="take-all" data-testid="take-all">Use all of the AI's</button></div>
    <ol>${cs.map((c, i) => `<li data-testid="conflict-${i}"><div class="clabel">${esc(c.label)}</div>
      <div class="cvals"><div><span>Yours</span><p>${showVal(c.path, c.mine)}</p></div><div><span>AI's</span><p>${showVal(c.path, c.ai)}</p></div></div>
      <div class="row"><button type="button" class="small" data-conflict-keep="${i}">Keep mine</button>
        <button type="button" class="ghost small" data-conflict-take="${i}">Use AI's</button></div></li>`).join('')}</ol></div>`;
}

/** Small banner for the Preview and Edit tabs. */
function reviseBar(d: PageDraft): string {
  const stale = changedAnswers(d).length > 0;
  return `<div class="revise-bar${stale ? ' stale' : ''}">${stale ? 'Your answers changed since the AI wrote this page, so it may be out of date.' : 'Want the AI to rework this page? Your hand edits are kept.'}
    <button type="button" class="small${stale ? '' : ' ghost'}" data-act="goto-revise" data-testid="goto-revise">Revise with AI</button></div>`;
}

function promptBlock(d: PageDraft, missing: string[]): string {
  if (missing.length) {
    return `<div class="notice">Answer the required questions first: ${missing.map(esc).join(', ')}.</div>`;
  }
  return `<textarea readonly rows="10" class="prompt" data-testid="prompt">${esc(buildPrompt(d, project))}</textarea>
    <div class="row"><button data-act="copy" data-testid="copy">Copy prompt</button><span class="copied" aria-live="polite"></span></div>`;
}

function resultBlock(r: CheckResult): string {
  const head = r.kept
    ? '<div class="notice" data-testid="kept">Kept your manual edits. The new reply was not applied.</div>'
    : r.errors.length
      ? `<div class="errors" data-testid="errors"><strong>The reply needs fixing:</strong><ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`
      : r.merged !== undefined
        ? `<div class="ok" data-testid="ok">Page updated.${r.merged ? ` Kept ${r.merged === 1 ? 'the field' : `all ${r.merged} fields`} you edited by hand.` : ''}</div>`
        : '<div class="ok" data-testid="ok">Looks good. The page is built.</div>';
  return `${head}
  ${r.warnings.length ? `<div class="warnings"><strong>Heads up:</strong><ul>${r.warnings.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}`;
}

function aiNotes(d: PageDraft): string {
  const c = d.content!;
  const list = (title: string, xs: string[]) => xs.length ? `<div class="notes"><strong>${title}</strong><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return list('The AI assumed (check these before publishing):', c.assumptions) + list('Open questions you could answer later:', c.openQuestions);
}

// ---------- tab 2: preview ----------
function previewPanel(d: PageDraft): string {
  const hasPlaceholders = d.content!.images.some((im) => !im.optional && !images[`${d.id}/${im.id}`]);
  return `
  ${reviseBar(d)}
  <p class="lead">Click any text to edit it right here. <strong>Click an image</strong> to replace it, add a caption or alt text, turn its outline on or off, or remove it. Hover over a block (or Tab to it) to set its width on desktop (1/4, 1/3, 1/2, 2/3, full…) add a <strong>break</strong> so it starts a new row, or open its <strong>Options</strong>. Blocks share a row while they fit: 1/3 + 2/3, or 1/2 + 1/2. A dashed orange line marks each break; press <strong>Remove break</strong> on it to undo. Changes save automatically.</p>
  ${hasPlaceholders ? '<div class="notice">Striped "Image needed" boxes are clickable too: click one to upload your photo.</div>' : ''}
  <div class="row view-toggle" role="group" aria-label="Preview size">
    <button type="button" data-pmode="desktop" aria-pressed="${previewMode === 'desktop'}" class="ghost small">Desktop</button>
    <button type="button" data-pmode="phone" aria-pressed="${previewMode === 'phone'}" class="ghost small">Phone</button>
    ${styleButton()}
  </div>
  <div class="preview-wrap ${previewMode}">
    <iframe class="preview" title="Page preview (editable)" data-testid="preview" srcdoc="${esc(previewHtml(d))}"></iframe>
  </div>`;
}

function previewHtml(d: PageDraft): string {
  const byDraft: Record<string, string> = {};
  for (const p of project.pages) for (const im of p.content?.images ?? []) {
    const k = `${p.id}/${im.id}`;
    if (images[k]) byDraft[`${p.content!.slug}/${im.id}`] = objectUrl(k);
  }
  return renderPage(project, d.content!, imagesBySlug(), { inlineCss: true, editable: true, imageUrl: (k) => byDraft[k] });
}

function fitPreview(): void {
  const wrap = app.querySelector<HTMLElement>('.preview-wrap');
  const frame = wrap?.querySelector<HTMLIFrameElement>('iframe');
  if (!wrap || !frame) return;
  if (previewMode === 'phone') {
    frame.style.cssText = `width:${PHONE_W}px;height:${PREVIEW_H}px;transform:none`;
    wrap.style.height = `${PREVIEW_H}px`;
    return;
  }
  const s = Math.min(1, wrap.clientWidth / DESKTOP_W);
  frame.style.cssText = `width:${DESKTOP_W}px;height:${PREVIEW_H / s}px;transform:scale(${s});transform-origin:top left`;
  wrap.style.height = `${PREVIEW_H}px`;
}
window.addEventListener('resize', fitPreview);

/** Redraw the preview from the saved page, keeping the scroll position. */
function reloadPreview(): void {
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  const d = current();
  if (!frame || !d?.content) return;
  // A page still loading reports scroll 0, so only trust the one the user has been scrolling.
  if (frame.contentDocument === wiredPreview) previewScroll = frame.contentWindow?.scrollY ?? previewScroll;
  frame.srcdoc = previewHtml(d);
}
let reloadTimer: number | undefined;
/** Redraw soon, so typing in a panel field does not redraw the page on every key. */
function reloadPreviewSoon(): void {
  window.clearTimeout(reloadTimer);
  reloadTimer = window.setTimeout(reloadPreview, 250);
}

const SINGLE_LINE = new Set(['title', 'subtitle', 'heading', 'fact-label', 'fact-value']);

let wiredPreview: Document | null = null;

/** Make the preview iframe editable and send its edits into the page data. */
function wirePreview(frame: HTMLIFrameElement): void {
  const d = current();
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!d?.content || !doc || !win) return;
  // about:blank has no fields yet. External CSS can leave readyState "loading" after the fields exist.
  if (!doc.querySelector('[data-pc-field]')) return;
  const already = doc === wiredPreview;
  wiredPreview = doc;

  doc.querySelectorAll<HTMLElement>('[data-pc-field]').forEach((el) => {
    try { el.contentEditable = 'plaintext-only'; } catch { /* older Firefox */ }
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.spellcheck = true;
  });
  if (already) return;
  if (previewScroll) win.scrollTo(0, previewScroll);
  if (previewRefocus) { doc.querySelector<HTMLElement>(previewRefocus)?.focus(); previewRefocus = ''; }

  const field = (t: EventTarget | null) => (t as Element | null)?.closest?.('[data-pc-field]') as HTMLElement | null;
  const content = () => current()!.content!;
  const readText = (el: HTMLElement) => {
    const v = (el.innerText ?? el.textContent ?? '').replace(/\r\n?/g, '\n');
    return SINGLE_LINE.has(el.dataset.pcField!) ? v.replace(/\s*\n\s*/g, ' ').trim() : v;
  };
  const stored = (el: HTMLElement): string => {
    const c = content();
    const i = Number(el.dataset.pcSection);
    const f = Number(el.dataset.pcFact);
    switch (el.dataset.pcField) {
      case 'title': return c.title;
      case 'subtitle': return c.subtitle ?? '';
      case 'heading': return c.sections[i]?.heading ?? '';
      case 'body': return c.sections[i]?.body ?? '';
      case 'fact-label': return c.facts[f]?.label ?? '';
      default: return c.facts[f]?.value ?? '';
    }
  };
  const apply = (el: HTMLElement, v: string): void => {
    const c = content();
    const i = Number(el.dataset.pcSection);
    const f = Number(el.dataset.pcFact);
    let res: EditResult;
    switch (el.dataset.pcField) {
      case 'title': res = setPageField(c, 'title', v); break;
      case 'subtitle': res = setPageField(c, 'subtitle', v); break;
      case 'heading': res = setSectionField(c, i, 'heading', v); break;
      case 'body': res = setSectionField(c, i, 'body', v); break;
      case 'fact-label': res = setFactField(c, f, 'label', v); break;
      default: res = setFactField(c, f, 'value', v);
    }
    if (!res.error) commitContent(res.page);
  };

  doc.addEventListener('focusin', (e) => {
    const el = field(e.target);
    if (!el || el.dataset.pcField !== 'body' || el.dataset.editing) return;
    // Show the Markdown source while editing so bold, lists and links survive.
    el.dataset.editing = '1';
    el.classList.add('pc-editing');
    el.textContent = stored(el);
    const r = doc.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const sel = win.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  });
  doc.addEventListener('input', (e) => {
    const el = field(e.target);
    if (el) apply(el, readText(el));
  });
  doc.addEventListener('focusout', (e) => {
    const el = field(e.target);
    if (!el) return;
    if (el.dataset.pcField === 'body') {
      el.classList.remove('pc-editing');
      delete el.dataset.editing;
      el.innerHTML = markdownToHtml(stored(el));
    } else el.textContent = stored(el);
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.onEscape()) return;
    const self = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && (self.hasAttribute('data-pc-figure') || self.hasAttribute('data-pc-block'))) {
      const hit = self.hasAttribute('data-pc-figure') ? figureOf(self) : targetOfBlock(self);
      if (hit) { e.preventDefault(); panel.open(hit); return; }
    }
    const el = field(e.target);
    if (el && SINGLE_LINE.has(el.dataset.pcField!) && e.key === 'Enter') { e.preventDefault(); el.blur(); }
  });
  doc.addEventListener('paste', (e) => {
    const el = field(e.target);
    if (!el) return;
    e.preventDefault();
    let text = e.clipboardData?.getData('text/plain') ?? '';
    if (SINGLE_LINE.has(el.dataset.pcField!)) text = text.replace(/\s*\n\s*/g, ' ');
    doc.execCommand('insertText', false, text);
  });
  const blockOf = (el: Element | null) => el?.closest<HTMLElement>('[data-pc-block]') ?? null;
  const refOf = (blk: HTMLElement): BlockRef => blk.dataset.pcBlock === 'text'
    ? { kind: 'text', sectionIndex: Number(blk.dataset.pcSection) }
    : { kind: 'image', imageIndex: Number(blk.dataset.pcImage) };
  const blockSel = (blk: HTMLElement) =>
    `[data-pc-block="${blk.dataset.pcBlock}"][${blk.dataset.pcBlock === 'text' ? `data-pc-section="${blk.dataset.pcSection}"` : `data-pc-image="${blk.dataset.pcImage}"`}]`;
  const relayout = (res: EditResult, refocus: string) => {
    if (res.error) return;
    commitContent(res.page);
    previewRefocus = refocus;
    reloadPreview();
  };
  const figureOf = (el: Element | null): Target | null => {
    const fig = el?.closest<HTMLElement>('[data-pc-figure]');
    return fig ? { kind: 'image', index: Number(fig.dataset.pcFigure) } : null;
  };
  const targetOfBlock = (blk: HTMLElement): Target | null => blk.dataset.pcBlock === 'text'
    ? { kind: 'text', index: Number(blk.dataset.pcSection) }
    : figureOf(blk.querySelector('[data-pc-figure]'));
  doc.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (target.closest('a')) e.preventDefault(); // links in the preview do not navigate away
    const brk = target.closest<HTMLElement>('[data-pc-break]');
    if (brk && blockOf(brk)) {
      const blk = blockOf(brk)!;
      relayout(setBlockBreak(content(), refOf(blk), brk.dataset.pcBreak === 'add'), `${blockSel(blk)} [data-pc-break]`);
      return;
    }
    const gone = target.closest<HTMLElement>('[data-pc-break-remove]')?.closest<HTMLElement>('[data-pc-break-section], [data-pc-break-image]');
    if (gone) {
      const ref: BlockRef = gone.dataset.pcBreakSection !== undefined
        ? { kind: 'text', sectionIndex: Number(gone.dataset.pcBreakSection) }
        : { kind: 'image', imageIndex: Number(gone.dataset.pcBreakImage) };
      relayout(setBlockBreak(content(), ref, false), ref.kind === 'text' ? `[data-pc-block="text"][data-pc-section="${ref.sectionIndex}"]` : `[data-pc-block="image"][data-pc-image="${ref.imageIndex}"]`);
      return;
    }
    if (!target.closest('.pc-wctl') || target.closest('[data-pc-open]')) {
      const blk = blockOf(target);
      const hit = target.closest('[data-pc-open]') && blk ? targetOfBlock(blk)
        : figureOf(target) ?? (blk?.dataset.pcBlock === 'text' && !target.closest('[data-pc-field]') ? targetOfBlock(blk) : null);
      if (hit) panel.open(hit); else panel.close(false);
    }
  });
  doc.addEventListener('change', (e) => {
    const sel = (e.target as Element).closest<HTMLSelectElement>('select[data-pc-width]');
    const blk = blockOf(sel);
    if (!sel || !blk) return;
    relayout(setBlockWidth(content(), refOf(blk), Number(sel.value)), `${blockSel(blk)} [data-pc-width]`);
  });
}

/** Store edited page content, mark the page as hand-edited, and save. */
function commitContent(page: PortfolioPageV1): void {
  const d = current();
  if (!d) return;
  const changed = d.content ? changedPaths(d.content, page) : [];
  d.content = page;
  d.editedFields = addEdited(d.editedFields, changed);
  saveEdited(d);
}

/** Mark the page as hand-edited, save, and refresh its sidebar pill. */
function saveEdited(d: PageDraft): void {
  d.manualEdits = true;
  persist();
  const btn = app.querySelector(`[data-go="${d.id}"]`);
  if (btn) {
    btn.querySelector('.pname')!.textContent = pageName(d);
    const s = status(d);
    const pill = btn.querySelector('.pill')!;
    pill.className = `pill ${s.cls}`;
    pill.textContent = s.text;
  }
}

// ---------- click an image or block in Preview ----------
const panel = createPanel({
  model(t): PanelModel | null {
    const d = current();
    const c = d?.content;
    if (!d || !c) return null;
    if (t.kind === 'text') {
      const s = c.sections[t.index];
      if (!s) return null;
      const level = headingLevels(c.sections)[t.index];
      return { name: s.heading ?? 'Intro', breakBefore: s.breakBefore === true, canBreak: !isLedeSection(c, t.index), text: { hasHeading: level !== null, headingLevel: level ?? 2, maxHeadingLevel: maxHeadingLevel(c.sections, t.index), bodyStyle: s.bodyStyle ?? 'normal' } };
    }
    const im = c.images[t.index];
    if (!im) return null;
    return { name: im.id, breakBefore: im.breakBefore === true, canBreak: im.purpose !== 'hero', image: { caption: im.caption ?? '', alt: im.alt, outline: im.outline !== false, description: im.description ?? '', hasFile: !!images[`${d.id}/${im.id}`] } };
  },
  setField(index, field, value) {
    const d = current();
    if (!d?.content) return undefined;
    const err = applyEditKey(d, `image:${index}:${field}`, value);
    if (!err) reloadPreviewSoon();
    return err;
  },
  setStyle(index, field, value) {
    const d = current();
    if (!d?.content) return undefined;
    const res = field === 'headingLevel' ? setHeadingLevel(d.content, index, value as HeadingLevel) : setBodyStyle(d.content, index, value as BodyStyle);
    if (res.error) return res.error;
    commitContent(res.page);
    reloadPreview();
    return undefined;
  },
  setBreak(t, on) {
    const d = current();
    if (!d?.content) return undefined;
    const res = setBlockBreak(d.content, t.kind === 'text' ? { kind: 'text', sectionIndex: t.index } : { kind: 'image', imageIndex: t.index }, on);
    if (res.error) return res.error;
    commitContent(res.page);
    reloadPreview();
    return undefined;
  },
  setOutline(index, on) {
    const res = setImageOutline(current()!.content!, index, on);
    if (res.error) return;
    commitContent(res.page);
    reloadPreview();
  },
  async replaceFile(index, file) {
    const d = current();
    const im = d?.content?.images[index];
    if (!d || !im) return;
    await storeImageFile(`${d.id}/${im.id}`, file);
    persist();
    reloadPreview();
  },
  remove(t) {
    const d = current();
    const c = d?.content;
    if (!d || !c) return 'Nothing to remove.';
    const res = t.kind === 'image' ? removeImage(c, t.index) : removeSection(c, t.index);
    if (res.error || !res.removal) return res.error;
    if (t.kind === 'image') discardImageFile(`${d.id}/${c.images[t.index].id}`);
    d.content = res.page;
    d.editedFields = (d.editedFields ?? []).flatMap((x) => res.mapPath(x) ?? []);
    d.conflicts = d.conflicts?.flatMap((x) => { const path = res.mapPath(x.path); return path ? [{ ...x, path }] : []; });
    d.removed = [...(d.removed ?? []), res.removal];
    saveEdited(d);
    reloadPreview();
    return undefined;
  },
  restoreFocus(t) {
    const doc = app.querySelector<HTMLIFrameElement>('iframe.preview')?.contentDocument;
    const sel = t.kind === 'text' ? `[data-pc-block="text"][data-pc-section="${t.index}"]`
      : `[data-pc-figure="${t.index}"][tabindex], [data-pc-block="image"][data-pc-image="${t.index}"]`;
    doc?.querySelector<HTMLElement>(sel)?.focus();
  },
});

/** Keep a chosen photo (replacing any earlier one for the same slot) in memory and in the browser's storage. */
async function storeImageFile(key: string, file: File): Promise<void> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
  const f: ImageFile = { ext, data: new Uint8Array(await file.arrayBuffer()) };
  images[key] = f;
  URL.revokeObjectURL(objectUrls[key] ?? '');
  delete objectUrls[key];
  await imageDb.put(key, f).catch(() => {});
}

function discardImageFile(key: string): void {
  delete images[key];
  URL.revokeObjectURL(objectUrls[key] ?? '');
  delete objectUrls[key];
  imageDb.del(key).catch(() => {});
}

// ---------- tab 3: edit ----------
/** The "Break before this" checkbox for a text or image block. key is "text:3" or "image:1". */
function breakCheckbox(key: string, label: string, on: boolean): string {
  const [kind, idx] = key.split(':');
  const tag = editPage ? editedTag(kind === 'text' ? `section:${idx}:breakBefore` : `image:${idx}:breakBefore`) : '';
  return `<label class="check"><input type="checkbox" data-edit-break="${key}" data-testid="break-${key.replace(':', '-')}" aria-label="Break before this: ${esc(label)}"${on ? ' checked' : ''}> Break before this (starts a new row)${tag}</label>`;
}
function widthSelect(key: string, label: string, value: number): string {
  const opt = ([c, l]: [number, string]) => `<option value="${c}" ${c === value ? 'selected' : ''}>${l}</option>`;
  const id = key.replace(':', '-');
  return `<div class="widthsel"><label><span>Width on desktop</span>
    <select data-edit-width="${key}" aria-label="Width on desktop: ${esc(label)}" data-testid="width-${id}">
    <optgroup label="Width">${COMMON_WIDTHS.map(opt).join('')}</optgroup>
    <optgroup label="Other (1–12 columns)">${OTHER_WIDTHS.map(opt).join('')}</optgroup></select></label></div>`;
}
const BODY_STYLE_LABEL: Record<BodyStyle, string> = { normal: 'Normal', lead: 'Lead (larger)', small: 'Small' };
/** The Style controls for one text block: heading level (only when it has a heading) and body text style. */
function styleControls(c: PortfolioPageV1, i: number): string {
  const level = headingLevels(c.sections)[i];
  const max = maxHeadingLevel(c.sections, i);
  const s = c.sections[i];
  return `<div class="style-edit">
    ${level === null ? '' : `<label><span>Heading level${editedTag(`section:${i}:headingLevel`)}</span>
      <select data-edit-style="${i}:headingLevel" data-testid="style-heading-${i}">${HEADING_LEVELS.map((l) =>
        `<option value="${l}"${l === level ? ' selected' : ''}${l > max ? ' disabled' : ''}>H${l}</option>`).join('')}</select></label>`}
    <label><span>Body text${editedTag(`section:${i}:bodyStyle`)}</span>
      <select data-edit-style="${i}:bodyStyle" data-testid="style-body-${i}">${BODY_STYLES.map((b) =>
        `<option value="${b}"${b === (s.bodyStyle ?? 'normal') ? ' selected' : ''}>${BODY_STYLE_LABEL[b]}</option>`).join('')}</select></label>
  </div>`;
}

/** The tracked field path for an edit-tab key such as "section:2:body". */
function keyPath(c: PortfolioPageV1, key: string): string {
  const [kind, a, b] = key.split(':');
  if (kind === 'page') return a;
  if (kind === 'section') return `sections.${a}.${b}`;
  if (kind === 'fact') return `facts.${a}.${b}`;
  return `images.${c.images[Number(a)]?.id}.${b}`;
}
let editedNow: Set<string> = new Set();
let editPage: PortfolioPageV1 | null = null;
const editedTag = (key: string) => editPage && editedNow.has(keyPath(editPage, key)) ? ' <span class="edited-tag" title="The AI will leave this alone when you revise">Edited by you</span>' : '';
const field = (key: string, label: string, value: string, multiline = false, rows = 4) => `
  <label class="q"><span class="qtext">${esc(label)}${editedTag(key)}</span>
  ${multiline
    ? `<textarea data-edit="${key}" rows="${rows}" data-testid="edit-${key.replaceAll(':', '-')}">${esc(value)}</textarea>`
    : `<input data-edit="${key}" value="${esc(value)}" data-testid="edit-${key.replaceAll(':', '-')}">`}
  <small class="field-error" data-err-for="${key}" role="alert"></small></label>`;

function editPanel(d: PageDraft, c: PortfolioPageV1): string {
  editedNow = new Set(d.editedFields ?? []);
  editPage = c;
  return `
  ${reviseBar(d)}
  <p class="lead">Change any text, swap images, add captions, turn an outline on or off, and set widths and row breaks. Everything saves as you type and is used by the preview, the zip, and publishing. You can also edit text, and click an image, directly in the Preview tab. Fields marked <span class="edited-tag">Edited by you</span> are kept when you revise with AI.</p>
  <div class="row">${styleButton()}</div>
  <section class="step"><h2>Page</h2>
    ${field('page:title', 'Headline (the big heading; the browser tab shows "Headline | site name")', c.title)}
    ${field('page:subtitle', 'Line under the headline (optional: client, project type, year)', c.subtitle ?? '')}
    ${field('page:navLabel', 'Menu label', c.navLabel)}
    ${field('page:metaDescription', 'Search and link-preview description', c.metaDescription, true, 2)}
    ${field('page:slug', 'Web address name (slug)', c.slug)}
    <label class="check"><input type="checkbox" data-edit="page:includeInNav" ${c.includeInNav ? 'checked' : ''}> Show in the site menu</label>
  </section>
  ${c.facts.length ? `<section class="step"><h2>Key facts</h2><div class="grid2">${c.facts.map((f, i) =>
    field(`fact:${i}:label`, `Fact ${i + 1} label`, f.label) + field(`fact:${i}:value`, `Fact ${i + 1} value`, f.value)).join('')}</div></section>` : ''}
  <section class="step"><h2>Text blocks</h2>
    ${c.sections.map((s, i) => {
      const lede = isLedeSection(c, i);
      return `<div class="block-edit">
        <h3>${lede ? 'Intro (shown at the top of the page)' : `Section ${i + 1}`}</h3>
        ${lede ? '' : field(`section:${i}:heading`, 'Heading', s.heading ?? '')}
        ${field(`section:${i}:body`, 'Text (Markdown: **bold**, *italic*, - bullets, [links](https://…))', s.body, true, 5)}
        ${lede ? '' : styleControls(c, i) + widthSelect(`text:${i}`, `section ${i + 1}`, sectionWidth(s)) + breakCheckbox(`text:${i}`, `section ${i + 1}`, s.breakBefore === true)}
      </div>`;
    }).join('')}
  </section>
  <section class="step"><h2>Images</h2>
    ${c.images.length ? `<p>Pick a file to put a photo in place. Picking another file replaces it; the alt text and notes stay editable.</p>` : '<p>This page has no image slots.</p>'}
    ${c.images.map((im, i) => {
      const key = `${d.id}/${im.id}`;
      const has = !!images[key];
      return `<div class="block-edit image-edit">
        <div class="thumb">${has ? `<img alt="" src="${objectUrl(key)}">` : '<span>No file</span>'}</div>
        <div class="image-fields">
          <h3>${esc(im.id)} <small>${im.purpose}${im.optional ? ', optional' : ''} · section ${im.sectionIndex + 1}</small></h3>
          <div class="row"><input type="file" accept="image/*" data-img="${key}" data-testid="img-${im.id}" aria-label="${has ? 'Replace' : 'Choose'} image ${esc(im.id)}">
            ${has ? `<button class="ghost small" data-rmimg="${key}">Remove file</button>` : ''}</div>
          <label class="check"><input type="checkbox" data-edit-outline="${i}" data-testid="outline-${im.id}"${im.outline === false ? '' : ' checked'}> Outline${editedTag(`image:${i}:outline`)}</label>
          ${field(`image:${i}:suggestedShot`, 'Suggested shot (shown on the placeholder)', im.suggestedShot)}
          ${field(`image:${i}:caption`, 'Caption (shown under the image; optional)', im.caption ?? '')}
          ${field(`image:${i}:alt`, 'Alt text', im.alt)}
          ${field(`image:${i}:description`, 'Notes / description (not shown on the page)', im.description ?? '', true, 2)}
          ${im.purpose === 'hero' ? '<small>Hero images are always full width.</small>' : widthSelect(`image:${i}`, `image ${im.id}`, imageWidth(im)) + breakCheckbox(`image:${i}`, `image ${im.id}`, im.breakBefore === true)}
        </div></div>`;
    }).join('')}
  </section>`;
}

function objectUrl(key: string): string {
  if (!objectUrls[key]) {
    const f = images[key];
    objectUrls[key] = URL.createObjectURL(new Blob([f.data as BlobPart], { type: mime(f.ext) }));
  }
  return objectUrls[key];
}
const mime = (ext: string) => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif' } as Record<string, string>)[ext] ?? 'application/octet-stream';

/** Apply one edit-tab control to the page. Returns the error text, if any. */
function applyEditKey(d: PageDraft, key: string, value: string | boolean): string | undefined {
  const c = d.content!;
  const [kind, a, b] = key.split(':');
  let res: EditResult;
  switch (kind) {
    case 'page': {
      const taken = project.pages.filter((p) => p.id !== d.id && p.content).map((p) => p.content!.slug);
      res = setPageField(c, a as 'title', value, { takenSlugs: taken });
      if (!res.error && a === 'subtitle') { commitContent(res.page); return undefined; }
      break;
    }
    case 'section': res = setSectionField(c, Number(a), b as 'heading' | 'body', String(value)); break;
    case 'image': res = setImageField(c, Number(a), b as 'alt' | 'caption', String(value)); break;
    case 'fact': res = setFactField(c, Number(a), b as 'label', String(value)); break;
    default: return 'Unknown field.';
  }
  if (res.error) return res.error;
  commitContent(res.page);
  return undefined;
}

function publishView(): string {
  const { warnings } = buildSite(project, imagesBySlug());
  const ready = project.pages.filter((p) => p.content).length;
  const t = publishTargetStore.get();
  const token = tokenStore.get();
  return `
  <h1>Download or publish</h1>
  <p class="lead">${ready} of ${project.pages.length} pages have copy. You can publish now and add the rest later.</p>
  <section class="step">
    <h2>Site address</h2>
    <label class="q"><span class="qtext">Where the site will live, for the sitemap (for example https://yourname.github.io). Filled in for you when you publish.</span>
    <input data-setting="siteUrl" value="${esc(project.settings.siteUrl)}" placeholder="https://yourname.github.io"></label>
    ${warnings.length ? `<div class="warnings"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  </section>
  <section class="step">
    <h2>Download the site</h2>
    <p>A zip of plain HTML files. Upload it anywhere, or drag the files into a GitHub repo.</p>
    <button data-act="zip" data-testid="zip">Download site (.zip)</button>
  </section>
  <section class="step">
    <h2>Publish to GitHub Pages</h2>
    <ol class="howto">
      <li>Create a free GitHub account, then a <strong>public</strong> repository named <code>yourname.github.io</code> (or any name).</li>
      <li>Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a>: pick only that repository, and give it <em>Contents: Read and write</em> and <em>Pages: Read and write</em>.</li>
      <li>Paste it below and press Publish. The app makes one commit with your whole site.</li>
    </ol>
    <div class="grid2">
      <label class="q"><span class="qtext">GitHub username</span><input data-pub="owner" value="${esc(t.owner)}"></label>
      <label class="q"><span class="qtext">Repository</span><input data-pub="repo" value="${esc(t.repo)}" placeholder="yourname.github.io"></label>
      <label class="q"><span class="qtext">Branch (blank = default)</span><input data-pub="branch" value="${esc(t.branch)}" placeholder="main"></label>
      <label class="q"><span class="qtext">Token</span><input type="password" data-token value="${esc(token)}" autocomplete="off" placeholder="github_pat_…"></label>
    </div>
    <label class="check"><input type="checkbox" data-pub="enablePages" ${t.enablePages ? 'checked' : ''}> Switch on GitHub Pages if it is off</label>
    <label class="check"><input type="checkbox" data-remember ${token ? 'checked' : ''}> Remember the token in this browser</label>
    <p class="warn-small">The token is sent only to api.github.com. If you tick "remember", it is stored in this browser's local storage, where anyone using this computer (or a malicious browser extension) could read it. Give it access to one repository only, set an expiry, and untick to forget it.</p>
    <button data-act="publish" data-testid="publish">Publish</button>
    <pre class="log" data-log></pre>
  </section>`;
}

// ---------- site style drawer ----------
function styleButton(): string {
  return `<button type="button" class="ghost small" data-act="open-style" data-testid="site-style" aria-haspopup="dialog" aria-expanded="${styleOpen}">Site style</button>`;
}

function styleDrawer(): string {
  if (!styleOpen) return '';
  const s = resolveStyle(project.style);
  const active = activePresetId(s);
  const warnings = styleContrastWarnings(s);
  const color = (key: 'accent' | 'background' | 'text' | 'header', label: string) =>
    `<label class="style-field"><span>${label}</span><input type="color" data-style="${key}" value="${canonicalHex(s[key])}" data-testid="style-${key}" aria-label="${label}"></label>`;
  const fontOpts = (selected: SiteStyle['headingFont']) => FONT_OPTIONS.map((f) =>
    `<option value="${f.id}"${f.id === selected ? ' selected' : ''}>${esc(f.label)}</option>`).join('');
  const usesGoogleFont = FONT_OPTIONS.some((f) => f.google && (f.id === s.headingFont || f.id === s.bodyFont));
  const radiusBtn = (id: CornerRadius, label: string) =>
    `<button type="button" class="ghost small" data-act="style-radius" data-radius="${id}" data-testid="radius-${id}" aria-pressed="${s.radius === id}">${label}</button>`;
  return `
  <div class="style-layer">
    <button type="button" class="style-backdrop" data-act="close-style" tabindex="-1" aria-label="Close site style"></button>
    <div class="style-drawer" role="dialog" aria-modal="true" aria-labelledby="style-drawer-title" tabindex="-1" data-testid="style-drawer">
      <div class="style-head">
        <h2 id="style-drawer-title">Site style</h2>
        <button type="button" class="ghost small" data-act="close-style" aria-label="Close" data-testid="style-close">×</button>
      </div>
      <p class="lead">This look is used everywhere: the preview, the downloaded zip, and GitHub publish.</p>
      <div class="style-presets" role="group" aria-label="Presets">${STYLE_PRESETS.map((p) =>
        `<button type="button" class="ghost small" data-act="style-preset" data-preset="${p.id}" data-testid="preset-${p.id}" aria-pressed="${active === p.id}">${esc(p.label)}</button>`).join('')}</div>
      ${color('accent', 'Accent color')}
      ${color('background', 'Page background')}
      ${color('text', 'Text color')}
      ${color('header', 'Header band color')}
      <p class="warn-small">The header band is the top bar, the home page band, and the footer.</p>
      <label class="style-field"><span>Heading font</span>
        <select data-style="headingFont" data-testid="style-heading-font" aria-label="Heading font">${fontOpts(s.headingFont)}</select></label>
      <label class="style-field"><span>Body font</span>
        <select data-style="bodyFont" data-testid="style-body-font" aria-label="Body font">${fontOpts(s.bodyFont)}</select></label>
      <p class="warn-small${usesGoogleFont ? ' style-fonts-google' : ''}" data-testid="style-fonts-note">Source Sans, Source Serif and DM Sans load from Google Fonts, so visitors' browsers will contact Google. System fonts and Georgia don't.</p>
      <div class="style-label">Corners</div>
      <div class="style-presets" role="group" aria-label="Corners">
        ${radiusBtn('square', 'Square')}${radiusBtn('soft', 'Soft')}${radiusBtn('round', 'Round')}
      </div>
      <div class="style-warn" data-testid="style-contrast" role="status"${warnings.length ? '' : ' hidden'}>${esc(warnings.join(' '))}</div>
      <button type="button" class="ghost" data-act="style-reset" data-testid="style-reset">Reset to default</button>
    </div>
  </div>`;
}

const STYLE_FIELDS = ['accent', 'background', 'text', 'header', 'headingFont', 'bodyFont'] as const;
type StyleField = (typeof STYLE_FIELDS)[number];
function isStyleField(v: string | undefined): v is StyleField {
  return !!v && (STYLE_FIELDS as readonly string[]).includes(v);
}

/** Apply one drawer control. Returns true when the event belonged to the drawer. */
function onStyleField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return false;
  const key = target.dataset.style;
  if (!isStyleField(key)) return false;
  const cur = resolveStyle(project.style);
  if (key === 'accent' || key === 'background' || key === 'text' || key === 'header') {
    const hex = canonicalHex(target.value);
    if (hex) setStyle({ ...cur, [key]: hex });
    return true;
  }
  if (!isFontId(target.value)) return true;
  setStyle({ ...cur, [key]: target.value });
  return true;
}

function refreshPreviewCss(): void {
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (!frame) return;
  const css = `${siteCss(project.style)}${EDIT_CSS}`;
  const tag = frame.contentDocument?.querySelector('style');
  if (tag) tag.textContent = css;
  else if (current()?.content) frame.srcdoc = previewHtml(current()!);
}

function setStyle(next: SiteStyle | null): void {
  if (!next || isDefaultStyle(next)) delete project.style;
  else project.style = next;
  persist();
  refreshPreviewCss();
  if (styleOpen) syncStyleControls();
}

function syncStyleControls(): void {
  const s = resolveStyle(project.style);
  const active = activePresetId(s);
  for (const key of ['accent', 'background', 'text', 'header'] as const) {
    const input = app.querySelector<HTMLInputElement>(`[data-style="${key}"]`);
    const hex = canonicalHex(s[key]);
    if (input && hex) input.value = hex;
  }
  const heading = app.querySelector<HTMLSelectElement>('[data-style=headingFont]');
  const body = app.querySelector<HTMLSelectElement>('[data-style=bodyFont]');
  if (heading) heading.value = s.headingFont;
  if (body) body.value = s.bodyFont;
  app.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.preset === active));
  });
  app.querySelectorAll<HTMLButtonElement>('[data-radius]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.radius === s.radius));
  });
  const box = app.querySelector<HTMLElement>('[data-testid=style-contrast]');
  if (box) {
    const warnings = styleContrastWarnings(s);
    box.hidden = warnings.length === 0;
    box.textContent = warnings.join(' ');
  }
  const note = app.querySelector<HTMLElement>('[data-testid=style-fonts-note]');
  if (note) {
    const usesGoogle = FONT_OPTIONS.some((f) => f.google && (f.id === s.headingFont || f.id === s.bodyFont));
    note.classList.toggle('style-fonts-google', usesGoogle);
  }
}

function closeStyle(): void {
  if (!styleOpen) return;
  styleOpen = false;
  render();
  app.querySelector<HTMLElement>('[data-testid=site-style]')?.focus();
}

function trapStyleFocus(e: KeyboardEvent): void {
  const drawer = app.querySelector<HTMLElement>('[data-testid=style-drawer]');
  if (!drawer) return;
  const items = [...drawer.querySelectorAll<HTMLElement>('button, [href], input, select, textarea')]
    .filter((el) => !el.hasAttribute('disabled'));
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === drawer)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

// ---------------- events ----------------
app.addEventListener('input', (e) => {
  if (onStyleField(e.target)) return;
  const el = e.target as HTMLInputElement;
  const d = current();
  const form = el.closest('[data-form]');
  if (form && d) {
    d.answers[el.name] = el.value;
    persist();
    refreshPromptAndNav(d);
  } else if (el.dataset.reply && d) {
    d.rawReply = el.value;
    persist();
  } else if (el.dataset.reviseNotes !== undefined && d?.content) {
    d.reviseNotes = el.value;
    persist();
    const ta = app.querySelector<HTMLTextAreaElement>('#revise-prompt');
    if (ta) ta.value = buildRevisePrompt(d, project);
  } else if (el.dataset.edit && d?.content && el.type !== 'checkbox') {
    const err = applyEditKey(d, el.dataset.edit, el.value);
    const out = app.querySelector<HTMLElement>(`[data-err-for="${el.dataset.edit}"]`);
    if (out) out.textContent = err ?? '';
    el.toggleAttribute('aria-invalid', !!err);
  } else if (el.dataset.setting === 'workType') {
    project.settings.workType = el.value;
    persist();
    if (d) refreshPromptAndNav(d);
  } else if (el.dataset.setting === 'siteUrl') {
    project.settings.siteUrl = el.value.trim();
    persist();
  } else if (el.dataset.pub !== undefined || el.dataset.token !== undefined || el.dataset.remember !== undefined) {
    savePublishFields();
  }
});
app.addEventListener('change', async (e) => {
  if (onStyleField(e.target)) return;
  const el = e.target as HTMLInputElement;
  const d = current();
  if (el.dataset.img && el.files?.[0]) {
    await storeImageFile(el.dataset.img, el.files[0]); // same key, so the image is replaced in place
    if (d) { d.manualEdits = d.manualEdits ?? false; persist(); }
    renderKeepScroll();
  } else if (el.dataset.editWidth && d?.content) {
    const [kind, idx] = el.dataset.editWidth.split(':');
    const ref: BlockRef = kind === 'text' ? { kind: 'text', sectionIndex: Number(idx) } : { kind: 'image', imageIndex: Number(idx) };
    const res = setBlockWidth(d.content, ref, Number(el.value));
    if (!res.error) commitContent(res.page);
  } else if (el.dataset.editBreak && d?.content) {
    const [kind, idx] = el.dataset.editBreak.split(':');
    const ref: BlockRef = kind === 'text' ? { kind: 'text', sectionIndex: Number(idx) } : { kind: 'image', imageIndex: Number(idx) };
    const res = setBlockBreak(d.content, ref, el.checked);
    if (!res.error) commitContent(res.page);
  } else if (el.dataset.editStyle && d?.content) {
    const [idx, kind] = el.dataset.editStyle.split(':');
    const res = kind === 'headingLevel' ? setHeadingLevel(d.content, Number(idx), Number(el.value) as HeadingLevel) : setBodyStyle(d.content, Number(idx), el.value as BodyStyle);
    if (!res.error) commitContent(res.page);
    renderKeepScroll(); // a heading level changes what the later headings may use
    app.querySelector<HTMLElement>(`[data-edit-style="${el.dataset.editStyle}"]`)?.focus();
  } else if (el.dataset.editOutline !== undefined && d?.content) {
    const res = setImageOutline(d.content, Number(el.dataset.editOutline), el.checked);
    if (!res.error) commitContent(res.page);
  } else if (el.dataset.edit && d?.content && el.type === 'checkbox') {
    applyEditKey(d, el.dataset.edit, el.checked);
  } else if (el.type === 'checkbox') savePublishFields();
});

function savePublishFields(): void {
  const q = (s: string) => app.querySelector<HTMLInputElement>(s);
  publishTargetStore.set({
    owner: q('[data-pub=owner]')?.value.trim() ?? '',
    repo: q('[data-pub=repo]')?.value.trim() ?? '',
    branch: q('[data-pub=branch]')?.value.trim() ?? '',
    enablePages: !!q('[data-pub=enablePages]')?.checked,
  });
  const token = q('[data-token]')?.value.trim() ?? '';
  if (q('[data-remember]')?.checked && token) tokenStore.set(token);
  else tokenStore.clear();
}

function refreshPromptAndNav(d: PageDraft): void {
  const stale = app.querySelector('[data-slot=stale]');
  if (stale) stale.innerHTML = staleNotice(d);
  const rp = app.querySelector<HTMLTextAreaElement>('#revise-prompt');
  if (rp && d.content) rp.value = buildRevisePrompt(d, project);
  const slot = app.querySelector('[data-slot=prompt]');
  const missing = missingRequired(d.pageType, d.answers).map((q) => q.label);
  if (slot) {
    const hadPrompt = !!slot.querySelector('textarea');
    if (missing.length || !hadPrompt) slot.innerHTML = promptBlock(d, missing);
    else (slot.querySelector('textarea') as HTMLTextAreaElement).value = buildPrompt(d, project);
  }
  const btn = app.querySelector(`[data-go="${d.id}"]`);
  if (btn) {
    const s = status(d);
    btn.querySelector('.pname')!.textContent = pageName(d);
    const pill = btn.querySelector('.pill')!;
    pill.className = `pill ${s.cls}`;
    pill.textContent = s.text;
  }
}

/** Tabs: arrow keys, Home and End move between enabled tabs (automatic activation). */
app.addEventListener('keydown', (e) => {
  if (styleOpen) {
    if (e.key === 'Escape') { e.preventDefault(); closeStyle(); return; }
    if (e.key === 'Tab') trapStyleFocus(e);
  }
  const t = (e.target as HTMLElement).closest<HTMLElement>('[role=tab]');
  if (!t || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
  const tabs = [...app.querySelectorAll<HTMLButtonElement>('[role=tab]:not(:disabled)')];
  const i = tabs.indexOf(t as HTMLButtonElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  e.preventDefault();
  tab = tabs[next].dataset.tab as Tab;
  render();
  app.querySelector<HTMLElement>(`#tab-${tab}`)?.focus();
});

app.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest('button');
  if (!el) return;
  if (el.dataset.act === 'close-style') { closeStyle(); return; }
  if (el.dataset.act === 'open-style') {
    styleOpen = true;
    render();
    app.querySelector<HTMLElement>('[data-testid=style-drawer]')?.focus();
    return;
  }
  if (el.dataset.act === 'style-preset') {
    const preset = STYLE_PRESETS.find((p) => p.id === el.dataset.preset);
    if (preset) setStyle(isDefaultStyle(preset.style) ? null : { ...preset.style });
    return;
  }
  if (el.dataset.act === 'style-radius') {
    if (isRadius(el.dataset.radius)) setStyle({ ...resolveStyle(project.style), radius: el.dataset.radius });
    return;
  }
  if (el.dataset.act === 'style-reset') { setStyle(null); return; }
  if (el.dataset.go) { styleOpen = false; view = el.dataset.go; tab = 'build'; render(); window.scrollTo(0, 0); return; }
  if (el.dataset.tab || el.dataset.tabGo) {
    const next = (el.dataset.tab ?? el.dataset.tabGo) as Tab;
    if (next !== 'build' && !current()?.content) return;
    tab = next;
    previewScroll = 0;
    render();
    if (el.dataset.tab) app.querySelector<HTMLElement>(`#tab-${tab}`)?.focus();
    else window.scrollTo(0, 0);
    return;
  }
  if (el.dataset.pmode) { previewMode = el.dataset.pmode as 'desktop' | 'phone'; previewScroll = 0; render(); return; }
  if (el.dataset.rmimg) {
    delete images[el.dataset.rmimg];
    await imageDb.del(el.dataset.rmimg).catch(() => {});
    renderKeepScroll();
    return;
  }
  const d = current();
  if (d?.content && (el.dataset.conflictKeep || el.dataset.conflictTake)) {
    const i = Number(el.dataset.conflictKeep ?? el.dataset.conflictTake);
    const c = d.conflicts?.[i];
    if (!c) return;
    if (el.dataset.conflictTake) {
      const r = takeAi(d.content, d.editedFields ?? [], c);
      d.content = r.page;
      d.editedFields = r.edited;
    }
    d.conflicts = d.conflicts!.filter((_, j) => j !== i);
    persist();
    renderKeepScroll();
    return;
  }
  switch (el.dataset.act) {
    case 'example': {
      if (!confirm('Replace everything with the example (fictional consultant Dana Reyes)?')) return;
      styleOpen = false;
      project = migrateProject(exampleProject());
      const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;
      cs.rawReply = EXAMPLE_REPLIES.caseStudy;
      images = {};
      await imageDb.clear().catch(() => {});
      persist();
      view = cs.id;
      tab = 'build';
      render();
      break;
    }
    case 'reset':
      if (!confirm('Delete all answers, pages and images in this browser?')) return;
      styleOpen = false;
      project = blank();
      images = {};
      await imageDb.clear().catch(() => {});
      clearProject();
      view = project.pages[0].id;
      tab = 'build';
      render();
      break;
    case 'add-case': {
      const nd = newDraft('caseStudy');
      const lastCase = project.pages.map((p) => p.pageType).lastIndexOf('caseStudy');
      project.pages.splice(lastCase + 1, 0, nd);
      persist();
      view = nd.id;
      tab = 'build';
      render();
      break;
    }
    case 'remove-case':
      if (!d || !confirm(`Remove "${pageName(d)}"? Its answers and copy will be deleted.`)) return;
      project.pages = project.pages.filter((p) => p.id !== d.id);
      for (const k of Object.keys(images)) if (k.startsWith(`${d.id}/`)) { delete images[k]; imageDb.del(k).catch(() => {}); }
      persist();
      view = project.pages[0].id;
      tab = 'build';
      render();
      break;
    case 'unlock':
      if (!d) return;
      d.answersUnlocked = true;
      persist();
      renderKeepScroll();
      app.querySelector<HTMLElement>('[data-form] input, [data-form] textarea')?.focus();
      break;
    case 'goto-revise':
      tab = 'build';
      render();
      document.getElementById('revise')?.scrollIntoView();
      app.querySelector<HTMLElement>('[data-revise-notes]')?.focus();
      break;
    case 'keep-all':
      if (d) { d.conflicts = []; persist(); renderKeepScroll(); }
      break;
    case 'take-all':
      if (d?.content) {
        for (const c of d.conflicts ?? []) {
          const r = takeAi(d.content!, d.editedFields ?? [], c);
          d.content = r.page;
          d.editedFields = r.edited;
        }
        d.conflicts = [];
        d.manualEdits = (d.editedFields ?? []).length > 0;
        persist();
        renderKeepScroll();
      }
      break;
    case 'copy': {
      const ta = (el.dataset.copyFrom ? app.querySelector<HTMLTextAreaElement>(el.dataset.copyFrom) : null)
        ?? el.closest('section, details')!.querySelector<HTMLTextAreaElement>('textarea.prompt')!;
      let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch {
        ta.select();
        ok = document.execCommand('copy');
      }
      el.parentElement!.querySelector('.copied')!.textContent = ok ? 'Copied! Now paste it into your AI.' : 'Select the text and copy it by hand.';
      break;
    }
    case 'check': {
      if (!d) return;
      const reply = app.querySelector<HTMLTextAreaElement>('[data-reply]')!.value;
      d.rawReply = reply;
      const taken = project.pages.filter((p) => p.id !== d.id && p.content).map((p) => p.content!.slug);
      const r = extractHandback(reply, { expectedPageType: d.pageType, takenSlugs: taken, siteNames: siteNames() });
      results[d.id] = { errors: r.ok ? [] : r.errors, warnings: r.warnings };
      if (r.ok) {
        const fromAi = r.page;
        r.page = dropRemoved(fromAi, d.removed);
        if (r.page.images.length < fromAi.images.length || r.page.sections.length < fromAi.sections.length)
          r.warnings.push('The reply brought back something you removed earlier, so it was left out again.');
        const accept = () => { d.acceptedAnswers = { ...d.answers }; d.answersUnlocked = false; d.reviseNotes = ''; };
        if (d.content && d.manualEdits && !d.editedFields) {
          // Saved before edits were tracked field by field: we cannot merge, so ask before replacing.
          if (!confirm('This page has edits you made by hand. Replacing it with this reply will overwrite them (text and widths). Replace anyway?')) {
            results[d.id] = { errors: [], warnings: [], kept: true };
          } else {
            d.content = r.page; d.manualEdits = false; d.editedFields = []; d.conflicts = []; accept();
          }
        } else if (d.content) {
          const m = mergeRevision(d.content, r.page, d.editedFields ?? []);
          d.content = m.page;
          d.editedFields = m.edited;
          d.conflicts = m.conflicts;
          d.manualEdits = m.edited.length > 0;
          if (m.dropped.length)
            r.warnings.push(`The new reply no longer has ${m.dropped.length === 1 ? 'a part' : 'some parts'} you had edited (${m.dropped.map((x) => x.label).join('; ')}), so ${m.dropped.length === 1 ? 'that edit was' : 'those edits were'} dropped.`);
          results[d.id] = { errors: [], warnings: r.warnings, merged: m.edited.length };
          accept();
        } else {
          d.content = r.page; d.manualEdits = false; d.editedFields = []; d.conflicts = []; accept();
        }
      }
      persist();
      render();
      break;
    }
    case 'clear-content':
      if (d) {
        d.content = undefined; d.manualEdits = false; d.editedFields = undefined; d.conflicts = undefined; d.removed = undefined;
        d.acceptedAnswers = undefined; d.answersUnlocked = undefined; delete results[d.id]; tab = 'build'; persist(); render();
      }
      break;
    case 'zip': {
      ensureSiteUrl();
      const { files } = buildSite(project, imagesBySlug());
      const blob = new Blob([makeZip(files, 'site') as BlobPart], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'portfolio-site.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      break;
    }
    case 'publish':
      await doPublish(el as HTMLButtonElement);
      break;
  }
});

function ensureSiteUrl(): void {
  const t = publishTargetStore.get();
  if (!project.settings.siteUrl && t.owner && t.repo) {
    project.settings.siteUrl = pagesUrlFor(t.owner, t.repo).replace(/\/$/, '');
    persist();
  }
}

async function doPublish(btn: HTMLButtonElement): Promise<void> {
  savePublishFields();
  const log = app.querySelector<HTMLElement>('[data-log]')!;
  const t = publishTargetStore.get();
  const token = app.querySelector<HTMLInputElement>('[data-token]')!.value.trim();
  if (!t.owner || !t.repo || !token) { log.textContent = 'Fill in your GitHub username, the repository, and a token.'; return; }
  ensureSiteUrl();
  const { files } = buildSite(project, imagesBySlug());
  btn.disabled = true;
  log.textContent = '';
  try {
    const r = await publishToGitHub({
      token, owner: t.owner, repo: t.repo, branch: t.branch || undefined, files,
      enablePages: t.enablePages, onProgress: (m) => { log.textContent = m; },
    });
    log.innerHTML = `Published. <a href="${esc(r.commitUrl)}" target="_blank" rel="noopener">See the commit</a>. ` +
      `Your site will be at <a href="${esc(r.pagesUrl)}" target="_blank" rel="noopener">${esc(r.pagesUrl)}</a> in a minute or two.` +
      (r.removed.length ? `\nRemoved old files: ${esc(r.removed.join(', '))}` : '') +
      (r.warnings.length ? `\n${r.warnings.map(esc).join('\n')}` : '');
  } catch (err) {
    log.textContent = `Not published: ${(err as Error).message}`;
  } finally {
    btn.disabled = false;
  }
}

// ---------------- boot ----------------
render();
imageDb.all().then((all) => { images = all; if (Object.keys(all).length) render(); }).catch(() => {});
