import { QUESTIONS, PAGE_TYPE_LABEL, missingRequired } from '../core/questions.ts';
import { buildPrompt } from '../core/prompt.ts';
import { extractHandback } from '../core/extract.ts';
import { buildSite, renderPage } from '../core/render.ts';
import { makeZip } from '../core/zip.ts';
import { publishToGitHub, pagesUrlFor } from '../core/publish.ts';
import { escapeHtml as esc } from '../core/markdown.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../core/example.ts';
import type { ImageFile, ImageStore, PageDraft, PageType, SiteProject } from '../core/types.ts';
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

let project: SiteProject = loadProject() ?? blank();
let images: Record<string, ImageFile> = {}; // key: draftId/imageId
let view: string = project.pages[0].id; // a draft id, or "publish"
const results: Record<string, { errors: string[]; warnings: string[] }> = {};
const objectUrls: Record<string, string> = {};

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
  if (d.content) return { cls: 'done', text: 'Page ready' };
  if (missingRequired(d.pageType, d.answers).length) return { cls: 'todo', text: 'Answer questions' };
  return { cls: 'mid', text: 'Prompt ready' };
}

// ---------------- render ----------------
function render(): void {
  const d = current();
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
    <main class="main">${d ? pageView(d) : publishView()}</main>
  </div>`;
}

function pageView(d: PageDraft): string {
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
  <h1>${esc(pageName(d))} <small>${PAGE_TYPE_LABEL[d.pageType]}</small></h1>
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
    <textarea data-reply="${d.id}" rows="8" placeholder="Paste the AI's reply…" data-testid="reply">${esc(d.rawReply ?? '')}</textarea>
    <div class="row">
      <button data-act="check" data-testid="check">Check reply and build page</button>
      ${d.content ? '<button data-act="clear-content" class="ghost">Remove page copy</button>' : ''}
    </div>
    ${res ? resultBlock(res) : ''}
    ${d.content ? aiNotes(d) : ''}
  </section>

  ${d.content ? imagesStep(d) : ''}
  ${d.content ? `
  <section class="step">
    <h2><span class="num">5</span> Preview</h2>
    <iframe class="preview" title="Page preview" data-testid="preview" srcdoc="${esc(previewHtml(d))}"></iframe>
  </section>` : ''}

  ${d.pageType === 'caseStudy' ? '<p><button data-act="remove-case" class="danger ghost">Remove this case study</button></p>' : ''}`;
}

function promptBlock(d: PageDraft, missing: string[]): string {
  if (missing.length) {
    return `<div class="notice">Answer the required questions first: ${missing.map(esc).join(', ')}.</div>`;
  }
  return `<textarea readonly rows="10" class="prompt" data-testid="prompt">${esc(buildPrompt(d, project))}</textarea>
    <div class="row"><button data-act="copy" data-testid="copy">Copy prompt</button><span class="copied" aria-live="polite"></span></div>`;
}

function resultBlock(r: { errors: string[]; warnings: string[] }): string {
  return `${r.errors.length ? `<div class="errors" data-testid="errors"><strong>The reply needs fixing:</strong><ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '<div class="ok" data-testid="ok">Looks good. The page is built.</div>'}
  ${r.warnings.length ? `<div class="warnings"><strong>Heads up:</strong><ul>${r.warnings.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}`;
}

function aiNotes(d: PageDraft): string {
  const c = d.content!;
  const list = (title: string, xs: string[]) => xs.length ? `<div class="notes"><strong>${title}</strong><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return list('The AI assumed (check these before publishing):', c.assumptions) + list('Open questions you could answer later:', c.openQuestions);
}

function imagesStep(d: PageDraft): string {
  const c = d.content!;
  if (!c.images.length) return '';
  return `<section class="step">
    <h2><span class="num">4</span> Add images</h2>
    <p>Attach a file for each suggested shot. Anything not marked optional shows a visible placeholder until you add it.</p>
    <ul class="images">${c.images.map((im) => {
      const key = `${d.id}/${im.id}`;
      const has = !!images[key];
      return `<li>
        <div class="thumb">${has ? `<img alt="" src="${objectUrl(key)}">` : '<span>No file</span>'}</div>
        <div><strong>${esc(im.suggestedShot)}</strong><br><small>${im.purpose}${im.optional ? ', optional' : ''} · id: ${esc(im.id)}</small>
        <div class="row"><input type="file" accept="image/*" data-img="${key}" data-testid="img-${im.id}">
        ${has ? `<button class="ghost small" data-rmimg="${key}">Remove</button>` : ''}</div></div></li>`;
    }).join('')}</ul></section>`;
}

function objectUrl(key: string): string {
  if (!objectUrls[key]) {
    const f = images[key];
    objectUrls[key] = URL.createObjectURL(new Blob([f.data as BlobPart], { type: mime(f.ext) }));
  }
  return objectUrls[key];
}
const mime = (ext: string) => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif' } as Record<string, string>)[ext] ?? 'application/octet-stream';

function previewHtml(d: PageDraft): string {
  const byDraft: Record<string, string> = {};
  for (const p of project.pages) for (const im of p.content?.images ?? []) {
    const k = `${p.id}/${im.id}`;
    if (images[k]) byDraft[`${p.content!.slug}/${im.id}`] = objectUrl(k);
  }
  return renderPage(project, d.content!, imagesBySlug(), { inlineCss: true, imageUrl: (k) => byDraft[k] });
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
  } else if (el.dataset.setting === 'siteUrl') {
    project.settings.siteUrl = el.value.trim();
    persist();
  } else if (el.dataset.pub !== undefined || el.dataset.token !== undefined || el.dataset.remember !== undefined) {
    savePublishFields();
  }
});
app.addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.img && el.files?.[0]) {
    const file = el.files[0];
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    const f: ImageFile = { ext, data: new Uint8Array(await file.arrayBuffer()) };
    images[el.dataset.img] = f;
    URL.revokeObjectURL(objectUrls[el.dataset.img] ?? '');
    delete objectUrls[el.dataset.img];
    await imageDb.put(el.dataset.img, f).catch(() => {});
    render();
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

app.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest('button');
  if (!el) return;
  if (el.dataset.go) { view = el.dataset.go; render(); window.scrollTo(0, 0); return; }
  if (el.dataset.rmimg) {
    delete images[el.dataset.rmimg];
    await imageDb.del(el.dataset.rmimg).catch(() => {});
    render();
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
      render();
      break;
    case 'add-case': {
      const nd = newDraft('caseStudy');
      const lastCase = project.pages.map((p) => p.pageType).lastIndexOf('caseStudy');
      project.pages.splice(lastCase + 1, 0, nd);
      persist();
      view = nd.id;
      render();
      break;
    }
    case 'remove-case':
      if (!d || !confirm(`Remove "${pageName(d)}"? Its answers and copy will be deleted.`)) return;
      project.pages = project.pages.filter((p) => p.id !== d.id);
      for (const k of Object.keys(images)) if (k.startsWith(`${d.id}/`)) { delete images[k]; imageDb.del(k).catch(() => {}); }
      persist();
      view = project.pages[0].id;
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
      if (r.ok) d.content = r.page;
      persist();
      render();
      break;
    }
    case 'clear-content':
      if (d) { d.content = undefined; delete results[d.id]; persist(); render(); }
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
