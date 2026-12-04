import { QUESTIONS, PAGE_TYPE_LABEL, missingRequired } from '../core/questions.ts';
import { buildPrompt } from '../core/prompt.ts';
import { extractHandback } from '../core/extract.ts';
import { buildSite, renderPage } from '../core/render.ts';
import { makeZip } from '../core/zip.ts';
import { publishToGitHub, pagesUrlFor } from '../core/publish.ts';
import { escapeHtml as esc, markdownToHtml } from '../core/markdown.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../core/example.ts';
import { WIDTHS, WIDTH_LABEL, imageWidth, type BlockRef } from '../core/blocks.ts';
import { isLedeSection, setBlockWidth, setFactField, setImageField, setPageField, setSectionField, type EditResult } from '../core/edit.ts';
import type { ImageFile, ImageStore, PageDraft, PageType, PortfolioPageV1, SiteProject, Width } from '../core/types.ts';
import { clearProject, imageDb, loadProject, publishTargetStore, saveProject, tokenStore } from './store.ts';

// ---------------- state ----------------
const blank = (): SiteProject => ({
  version: 1,
  settings: { siteUrl: '' },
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

let project: SiteProject = loadProject() ?? blank();
let images: Record<string, ImageFile> = {}; // key: draftId/imageId
let view: string = project.pages[0].id; // a draft id, or "publish"
let tab: Tab = 'build';
let previewMode: 'desktop' | 'phone' = 'desktop';
let previewScroll = 0;
let previewRefocus = '';
const results: Record<string, { errors: string[]; warnings: string[]; kept?: boolean }> = {};
const objectUrls: Record<string, string> = {};

const DESKTOP_W = 1100; // the preview iframe is this wide on "Desktop", so Bootstrap's desktop columns apply
const PHONE_W = 390;
const PREVIEW_H = 720;

const persist = () => saveProject(project);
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
  </div>`;
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (frame) {
    frame.addEventListener('load', () => wirePreview(frame));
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
    <form class="questions" data-form="${d.id}">
      ${qs.map((q) => `
        <label class="q">
          <span class="qtext">${esc(q.text)} <span class="${q.required ? 'req' : 'opt'}">${q.required ? 'Required' : 'Optional'}</span></span>
          ${q.multiline
            ? `<textarea name="${q.id}" rows="3">${esc(d.answers[q.id] ?? '')}</textarea>`
            : `<input name="${q.id}" value="${esc(d.answers[q.id] ?? '')}">`}
        </label>`).join('')}
    </form>
  </section>

  <section class="step">
    <h2><span class="num">2</span> Copy the prompt into any AI</h2>
    <p>Paste it into ChatGPT, Grok, Claude, or any chat AI. It may ask up to three questions first; answer them in that chat.</p>
    <div data-slot="prompt">${promptBlock(d, missing.map((q) => q.label))}</div>
  </section>

  <section class="step">
    <h2><span class="num">3</span> Paste the AI's reply here</h2>
    <p>Paste the whole reply (chatter is fine). The app finds the <code>portfolio-page</code> block and checks it.</p>
    ${d.manualEdits ? '<div class="notice">You have edited this page by hand. Pasting a new reply will replace those edits (you will be asked first).</div>' : ''}
    <textarea data-reply="${d.id}" rows="8" placeholder="Paste the AI's reply…" data-testid="reply">${esc(d.rawReply ?? '')}</textarea>
    <div class="row">
      <button data-act="check" data-testid="check">Check reply and build page</button>
      ${d.content ? '<button data-act="clear-content" class="ghost">Remove page copy</button>' : ''}
    </div>
    ${res ? resultBlock(res) : ''}
    ${d.content ? `<div class="row"><button data-tab-go="preview" data-testid="open-preview">Open the preview &rarr;</button><button data-tab-go="edit" class="ghost">Edit text and images</button></div>` : ''}
    ${d.content ? aiNotes(d) : ''}
  </section>

  ${d.pageType === 'caseStudy' ? '<p><button data-act="remove-case" class="danger ghost">Remove this case study</button></p>' : ''}`;
}

function promptBlock(d: PageDraft, missing: string[]): string {
  if (missing.length) {
    return `<div class="notice">Answer the required questions first: ${missing.map(esc).join(', ')}.</div>`;
  }
  return `<textarea readonly rows="10" class="prompt" data-testid="prompt">${esc(buildPrompt(d, project))}</textarea>
    <div class="row"><button data-act="copy" data-testid="copy">Copy prompt</button><span class="copied" aria-live="polite"></span></div>`;
}

function resultBlock(r: { errors: string[]; warnings: string[]; kept?: boolean }): string {
  const head = r.kept
    ? '<div class="notice" data-testid="kept">Kept your manual edits. The new reply was not applied.</div>'
    : r.errors.length
      ? `<div class="errors" data-testid="errors"><strong>The reply needs fixing:</strong><ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`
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
  <p class="lead">Click any text to edit it right here. Hover over a block (or Tab to it) to choose its width: <strong>Full</strong>, <strong>Half</strong> or <strong>Third</strong>. Blocks that follow each other share a row on desktop. Changes save automatically.</p>
  ${hasPlaceholders ? '<div class="notice">Striped "Image needed" boxes can be replaced with your photos in the Edit tab.</div>' : ''}
  <div class="row view-toggle" role="group" aria-label="Preview size">
    <button type="button" data-pmode="desktop" aria-pressed="${previewMode === 'desktop'}" class="ghost small">Desktop</button>
    <button type="button" data-pmode="phone" aria-pressed="${previewMode === 'phone'}" class="ghost small">Phone</button>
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

const SINGLE_LINE = new Set(['title', 'heading', 'fact-label', 'fact-value']);

/** Make the preview iframe editable and send its edits into the page data. */
function wirePreview(frame: HTMLIFrameElement): void {
  const d = current();
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!d?.content || !doc || !win) return;

  doc.querySelectorAll<HTMLElement>('[data-pc-field]').forEach((el) => {
    try { el.contentEditable = 'plaintext-only'; } catch { /* older Firefox */ }
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.spellcheck = true;
  });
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
  doc.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (target.closest('a')) e.preventDefault(); // links in the preview do not navigate away
    const btn = target.closest<HTMLElement>('[data-pc-width]');
    const blk = btn?.closest<HTMLElement>('[data-pc-block]');
    if (!btn || !blk) return;
    const w = btn.dataset.pcWidth as Width;
    const ref: BlockRef = blk.dataset.pcBlock === 'text'
      ? { kind: 'text', sectionIndex: Number(blk.dataset.pcSection) }
      : { kind: 'image', imageIndex: Number(blk.dataset.pcImage) };
    const res = setBlockWidth(content(), ref, w);
    if (res.error) return;
    commitContent(res.page);
    previewScroll = win.scrollY;
    previewRefocus = `[data-pc-block="${blk.dataset.pcBlock}"][${blk.dataset.pcBlock === 'text' ? `data-pc-section="${blk.dataset.pcSection}"` : `data-pc-image="${blk.dataset.pcImage}"`}] [data-pc-width="${w}"]`;
    frame.srcdoc = previewHtml(current()!);
  });
}

/** Store edited page content, mark the page as hand-edited, and save. */
function commitContent(page: PortfolioPageV1): void {
  const d = current();
  if (!d) return;
  d.content = page;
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

// ---------- tab 3: edit ----------
function widthSelect(key: string, label: string, value: Width): string {
  return `<label class="widthsel"><span>Width on desktop</span>
    <select data-edit-width="${key}" aria-label="Width on desktop: ${esc(label)}" data-testid="width-${key.replace(':', '-')}">
    ${WIDTHS.map((w) => `<option value="${w}" ${w === value ? 'selected' : ''}>${WIDTH_LABEL[w]}</option>`).join('')}</select></label>`;
}
const field = (key: string, label: string, value: string, multiline = false, rows = 4) => `
  <label class="q"><span class="qtext">${esc(label)}</span>
  ${multiline
    ? `<textarea data-edit="${key}" rows="${rows}" data-testid="edit-${key.replaceAll(':', '-')}">${esc(value)}</textarea>`
    : `<input data-edit="${key}" value="${esc(value)}" data-testid="edit-${key.replaceAll(':', '-')}">`}
  <small class="field-error" data-err-for="${key}" role="alert"></small></label>`;

function editPanel(d: PageDraft, c: PortfolioPageV1): string {
  return `
  <p class="lead">Change any text, swap images, and set widths. Everything saves as you type and is used by the preview, the zip, and publishing. You can also edit text directly in the Preview tab.</p>
  <section class="step"><h2>Page</h2>
    ${field('page:title', 'Page title (also the browser tab title)', c.title)}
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
        ${lede ? '' : widthSelect(`text:${i}`, `section ${i + 1}`, s.width ?? 'full')}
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
          ${field(`image:${i}:suggestedShot`, 'Suggested shot (shown on the placeholder)', im.suggestedShot)}
          ${field(`image:${i}:alt`, 'Alt text', im.alt)}
          ${field(`image:${i}:description`, 'Notes / description (not shown on the page)', im.description ?? '', true, 2)}
          ${im.purpose === 'hero' ? '<small>Hero images are always full width.</small>' : widthSelect(`image:${i}`, `image ${im.id}`, imageWidth(im))}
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
      break;
    }
    case 'section': res = setSectionField(c, Number(a), b as 'heading' | 'body', String(value)); break;
    case 'image': res = setImageField(c, Number(a), b as 'alt', String(value)); break;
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

// ---------------- events ----------------
app.addEventListener('input', (e) => {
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
  } else if (el.dataset.edit && d?.content && el.type !== 'checkbox') {
    const err = applyEditKey(d, el.dataset.edit, el.value);
    const out = app.querySelector<HTMLElement>(`[data-err-for="${el.dataset.edit}"]`);
    if (out) out.textContent = err ?? '';
    el.toggleAttribute('aria-invalid', !!err);
  } else if (el.dataset.setting === 'siteUrl') {
    project.settings.siteUrl = el.value.trim();
    persist();
  } else if (el.dataset.pub !== undefined || el.dataset.token !== undefined || el.dataset.remember !== undefined) {
    savePublishFields();
  }
});
app.addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement;
  const d = current();
  if (el.dataset.img && el.files?.[0]) {
    const file = el.files[0];
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    const f: ImageFile = { ext, data: new Uint8Array(await file.arrayBuffer()) };
    images[el.dataset.img] = f; // same key, so the image is replaced in place
    URL.revokeObjectURL(objectUrls[el.dataset.img] ?? '');
    delete objectUrls[el.dataset.img];
    await imageDb.put(el.dataset.img, f).catch(() => {});
    if (d) { d.manualEdits = d.manualEdits ?? false; persist(); }
    renderKeepScroll();
  } else if (el.dataset.editWidth && d?.content) {
    const [kind, idx] = el.dataset.editWidth.split(':');
    const ref: BlockRef = kind === 'text' ? { kind: 'text', sectionIndex: Number(idx) } : { kind: 'image', imageIndex: Number(idx) };
    const res = setBlockWidth(d.content, ref, el.value as Width);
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
  if (el.dataset.go) { view = el.dataset.go; tab = 'build'; render(); window.scrollTo(0, 0); return; }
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
  switch (el.dataset.act) {
    case 'example': {
      if (!confirm('Replace everything with the example (fictional consultant Dana Reyes)?')) return;
      project = exampleProject();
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
    case 'copy': {
      const ta = app.querySelector<HTMLTextAreaElement>('textarea.prompt')!;
      let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch {
        ta.select();
        ok = document.execCommand('copy');
      }
      app.querySelector('.copied')!.textContent = ok ? 'Copied! Now paste it into your AI.' : 'Select the text and copy it by hand.';
      break;
    }
    case 'check': {
      if (!d) return;
      const reply = app.querySelector<HTMLTextAreaElement>('[data-reply]')!.value;
      d.rawReply = reply;
      const taken = project.pages.filter((p) => p.id !== d.id && p.content).map((p) => p.content!.slug);
      const r = extractHandback(reply, { expectedPageType: d.pageType, takenSlugs: taken });
      results[d.id] = { errors: r.ok ? [] : r.errors, warnings: r.warnings };
      if (r.ok) {
        if (d.content && d.manualEdits &&
          !confirm('This page has edits you made by hand. Replacing it with this reply will overwrite them (text and widths). Replace anyway?')) {
          results[d.id] = { errors: [], warnings: [], kept: true };
        } else {
          d.content = r.page;
          d.manualEdits = false;
        }
      }
      persist();
      render();
      break;
    }
    case 'clear-content':
      if (d) { d.content = undefined; d.manualEdits = false; delete results[d.id]; tab = 'build'; persist(); render(); }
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
