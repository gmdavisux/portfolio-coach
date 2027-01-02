import { PRESENT_AS_OPTIONS, missingRequired, pageTypeLabel, presentAsOf, questionsFor, WORK_TYPE_QUESTION } from '../core/questions.ts';
import { buildPrompt, buildRevisePrompt, changedAnswers } from '../core/prompt.ts';
import { extractHandback, looksLikeReply } from '../core/extract.ts';
import { buildSite, cardImageIndex, headingParts, projectHasMedia, renderPage } from '../core/render.ts';
import { fetchVideoCover, fileTooLarge, fileTooLargeMessage, fileTypeLabel, formatFileSize, resolveVideoAddress, shouldFetchVideoCover, videoCoverFetchNote, videoCoverIdentity } from '../core/file-video.ts';
import { makeZip } from '../core/zip.ts';
import { decryptProjectFile, encryptProjectFile, isEncryptedProjectFile, makeProjectFile, parseProjectFile, withEditableFile, type ImportedProject } from '../core/project-file.ts';
import { publishToGitHub, pagesUrlFor } from '../core/publish.ts';
import { escapeHtml as esc, inline, markdownToHtml } from '../core/markdown.ts';
import { exampleProject, EXAMPLE_REPLIES } from '../core/example.ts';
import { headerItemKey, headerItems, headingLevels, inHeader, maxHeadingLevel, mediaIndex, pageBlocks, type BlockRef, type MediaKind } from '../core/blocks.ts';
import { addEdited, changedPaths, displayValue, releaseEditedField, takeAi, mergeRevision } from '../core/merge.ts';
import { effectiveDraftMode, isDraftMode, isServedLocally, nerdUnavailable, pageNotStarted, selectedDraftMode } from '../core/draft-mode.ts';
import { sampleImageUrl, sampleImages, sampleProject, siteNotStarted } from '../core/sample-site.ts';
import { migrateProject } from '../core/migrate.ts';
import { dropRemoved, removeFileBlock, removeImage, removeSection, removeVideoBlock } from '../core/remove.ts';
import { blankPage, canMoveSection, insertFile, insertHeaderBlock, insertImage, insertSection, insertVideo, isLedeSection, moveBlock, moveBlockIntoHeader, moveHeaderBlockOut, moveHeaderItem, moveSection, nextSectionId, setBlockBreak, setBlockWidth, setFileMeta, setHeaderFieldWidth, setImageCrop, setImageField, setImageOutline, setMediaCaption, setPageField, setSectionField, setBodyStyle, setHeadingLevel, setVideoUrl, type EditResult } from '../core/edit.ts';
import { EDIT_CSS } from '../core/site-css.ts';
import { icon } from '../core/icons.ts';
import { formatSelection, normalizeColor, normalizeUrl, selectionColor, type InlineFormat } from '../core/format.ts';
import { fromSource, pageFromSource } from '../core/source.ts';
import { pageFromAnswers } from '../core/animal.ts';
import { bindWidthBars, WIDTH_BAR_CSS } from '../core/width-bar.ts';
import { DEFAULT_SITE_STYLE, FONT_OPTIONS, builderGoogleFontsUrl, derivedColors, canonicalHex, customFontCssUrl, customFontId, fontOptionsFor, isFontChoiceForRole, isRadius, sanitizeCustomFontName, siteCss, styleFieldContrastWarnings, styleUsesGoogleFont, type FontRole, type StyleContrastWarning } from '../core/style.ts';
import { derivedSiteText, resolveSiteText, siteNameVariants } from '../core/site-text.ts';
import { type BodyStyle, type CornerRadius, type DraftMode, type HeadingLevel, type ImageFile, type ImageStore, type PageDraft, type PageType, type PresentAs, type PortfolioPageV1, type ElementOverrideKey, type FontRef, type ColorMode, type HeaderField, type PresetId, type SiteProject, type SiteStyle, type Width } from '../core/types.ts';
import { PRESETS, presetOf, applyColorMode, applyDesignChoice, colorModeOf, ensureDesignState, isColorMode, isPresetId, recordStyleEdit, resolvedDesign } from '../core/design.ts';
import { elementOverride, overrideContrastWarningInfo, purgeElementOverrides, resetElement, resetElementProperty, setElementOverride } from '../core/inspector.ts';
import { createPanel, type PanelModel, type Target } from './preview-panel.ts';
import { countEvent, initStats } from './stats.ts';
import { dragCrop, fullCrop, isFullCrop, type CropEdge, type ImageCrop } from '../core/crop.ts';
import { drawerStore, geminiKeyStore, geminiModelStore, imageDb, loadProject, ollamaStore, publishTargetStore, saveProject, tokenStore } from './store.ts';
import { AiError, GEMINI_MODELS, OLLAMA_DEFAULT_ADDRESS, RECOMMENDED_GEMINI_MODEL, geminiGenerate, normalizeOllamaAddress, ollamaGenerate, ollamaListModels, plausibleGeminiKey, resolveGeminiModel, validateGeminiKey } from '../core/ai-transport.ts';
import { pageSettingsHtml, type SettingsSection } from './page-settings.ts';

// ---------------- state ----------------
const blank = (): SiteProject => ({
  version: 1,
  settings: { siteUrl: '', workType: '', showCredit: true },
  // A new project starts on today's default look, pinned explicitly so a
  // later default change never recolors a site that already exists.
  style: { ...DEFAULT_SITE_STYLE },
  pages: (['home', 'about', 'caseStudy', 'contact'] as PageType[]).map((t) => newDraft(t)),
});
function newDraft(t: PageType): PageDraft {
  return { id: `${t}-${Math.random().toString(36).slice(2, 8)}`, pageType: t, answers: {} };
}

/** The drawer's views: the AI steps, the settings Preview cannot reach, or Publish Site. */
type Mode = 'build' | 'settings' | 'publish';

let project: SiteProject = migrateProject(loadProject() ?? blank());
/** Nerd mode needs Ollama on this computer, which a hosted page cannot
 *  reach, so it is offered only when the app is served locally. A saved
 *  Nerd choice on a hosted page falls back to Copypasta (see
 *  effectiveDraftMode) and is kept for the next local visit. */
const servedLocally = isServedLocally(location.protocol, location.hostname);
// A returning browser with a saved connection and a project that has not
// chosen a method is already working: adopt that connection rather than
// putting a first-run gate in front of it. An explicit project choice is
// never overridden.
if (!selectedDraftMode(project)) {
  if (geminiKeyStore.get()) project.settings.draftMode = 'api';
  else if (servedLocally && ollamaStore.get().model) project.settings.draftMode = 'local';
}
let images: Record<string, ImageFile> = {}; // key: draftId/imageId
let view: string = project.pages[0].id; // a draft id; the stage always previews this page
let mode: Mode = 'build';
let drawerOpen = drawerStore.get();
const openSections = new Set<SettingsSection>(['menu', 'photos']);
let previewMode: 'desktop' | 'phone' = 'desktop';
let previewScroll = 0;
let previewRefocus = '';
let styleOpen = false;
/** Page dropdown in the subbar, session only: true while its menu is open. */
let pageMenuOpen = false;
/** Plus menu in the subbar, session only: uncreated pages and New case study. */
let addMenuOpen = false;
/** Advice for writing, behind the ? button in the header bar. */
let adviceOpen = false;
/** Style as it was when the drawer opened. Cancel, Escape, and the × restore
 *  it exactly, including the added-font library, so a font added during the
 *  session is removed again. Done and a click on the mask keep the edits;
 *  the design itself is picked in the theme gallery, not here. */
let styleSnapshot: SiteStyle | null = null;
/** Color mode as it was when the drawer opened; Cancel restores it too. */
let styleModeSnapshot: ColorMode | null = null;
/** Which font picker list is open in the style drawer, if any. */
let openFontPicker: 'headingFont' | 'bodyFont' | null = null;
/** Feedback under the add-a-font field, kept across drawer re-renders. */
let customFontMsg = '';
let customFontBusy = false;
interface CheckResult { errors: string[]; warnings: string[]; kept?: boolean; merged?: number }
const results: Record<string, CheckResult> = {};
const objectUrls: Record<string, string> = {};
/** "Could not fetch the cover" notes, session only, keyed draftId/blockId.
 *  Shown in the video panel until the cover or address changes. */
const videoCoverNotes = new Map<string, string>();
/** Questions accordion open state per page, for this session only. Unset means
 *  the default for when the page is first shown: open before it is built,
 *  closed once it has copy. A successful check closes it; removing the copy
 *  opens it again. */
const questionsOpen = new Map<string, boolean>();
/** Theme-gallery empty state, session only. While the site has not
 *  started, the preview shows the six designs with sample content;
 *  picking one shows it full size (still sample). The first answer, or
 *  choosing a blank page, dismisses the gallery for the session. A new
 *  site shows it afresh. */
let themeGalleryPick: PresetId | null = null;
let themeGalleryDismissed = false;
/** Gallery opened on purpose from the Design button, session only. On a
 *  started site it is the design picker: miniatures keep sample content
 *  (cheap to render), clicking applies at once and returns to the real
 *  page in the new design. Escape or Close leaves it unchanged. */
let themeGalleryOpen = false;
/** The shared work-type setting as it was when a page's answers were unlocked,
 *  so Cancel Edit can put it back. Keyed by draft id, session only. */
const workTypeAtUnlock = new Map<string, string>();
/** Present as when a page's answers were unlocked, restored by Cancel Edit. */
const presentAsAtUnlock = new Map<string, PresentAs | undefined>();
/** Draft method card, session only. It is open while choosing/changing;
 *  Robot or Nerd can expand inline for setup or connected controls. A
 *  connected-mode radio is selected only once that mode actually works:
 *  while its form is open, the previous working mode (if any) stays
 *  selected, and on first run no radio is selected. */
let draftCardOpen = false;
let expandedDraftMode: 'api' | 'local' | null = null;
const effectiveMode = () => effectiveDraftMode(project, servedLocally);
const nerdHeldBack = () => nerdUnavailable(project, servedLocally);
const NERD_HELD_BACK_NOTE = 'Nerd mode uses AI on your own computer, so it is not available on this hosted page. Copypasta mode is in use here. Your Nerd choice is kept for when you run the app on your computer.';
/** Connected modes, session only: setup feedback, busy flags, failures. */
let connectError = '';
let connectErrorMode: 'api' | 'local' | null = null;
let connectModelError = false;
let connectBusy = false;
let ollamaModels: string[] | null = null;
let geminiKeyDraft = '';
let ollamaAddressDraft = ollamaStore.get().address || OLLAMA_DEFAULT_ADDRESS;
let geminiModelMenuOpen = false;
let geminiModelActive = 0;
let geminiModelTypeahead = '';
let geminiModelTypeaheadAt = 0;
let aiBusyId = '';
let aiBusySince = 0;
let aiBusyTimer: ReturnType<typeof setInterval> | undefined;
const aiFailure: Record<string, string> = {};
/** Project import, session only: a validated file waiting on the replace
 *  confirmation, and the plain error from a file that did not validate. */
let pendingImport: ImportedProject | null = null;
/** New site confirmation, session only. A custom dialog, not native
 *  confirm dialogs: Chrome can suppress repeated native dialogs (the
 *  "prevent additional dialogs" path), which made the confirmation
 *  flash and vanish with nothing reset. */
let resetConfirm = false;
/** Generic in-app confirmation, session only. No native confirm dialogs
 *  anywhere (Gary's rule, Dec 23): Chrome can suppress them, and they
 *  cannot follow the dialog standard. The pending action runs only on
 *  the footer action; Cancel, Escape, the close button, and a mask
 *  click all leave everything as it was. */
interface ConfirmRequest {
  title: string;
  body: string;
  actionLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}
let pendingConfirm: ConfirmRequest | null = null;
function askConfirm(req: ConfirmRequest): void {
  pendingConfirm = req;
  render();
  app.querySelector<HTMLElement>('[data-testid=confirm-cancel]')?.focus();
}
function settleConfirm(ok: boolean): void {
  const req = pendingConfirm;
  pendingConfirm = null;
  if (!req) return;
  if (ok) req.onConfirm(); else req.onCancel?.();
  render();
}
let importError = '';
/** Export as editable: opt-in, session only. When on, downloading the site
 *  or publishing first asks for a password and includes the encrypted
 *  project copy. A chosen encrypted file waiting on its password to import. */
let exportEditable = false;
let pendingExport: 'zip' | 'publish' | null = null;
let pendingEncrypted: Uint8Array | null = null;
let passwordError = '';

const DESKTOP_W = 1100; // the preview iframe is this wide on "Desktop", so the desktop grid columns apply
const PHONE_W = 390;
const MIN_PREVIEW_H = 420;

const persist = () => saveProject(project);
/** Answers are read-only once the AI has written the page, until the user unlocks them. */
const locked = (d: PageDraft) => !!d.content && !d.answersUnlocked;
/** Whether the Questions section is expanded for a page. The first time a page
 *  is shown this settles to its default (open before building, closed after),
 *  so hand-made copy appearing later does not collapse it unasked. */
function questionsShown(d: PageDraft): boolean {
  let open = questionsOpen.get(d.id);
  if (open === undefined) { open = !d.content; questionsOpen.set(d.id, open); }
  return open;
}
function siteNames(): string[] {
  return siteNameVariants(project);
}
const current = () => project.pages.find((p) => p.id === view);

/** The case-study draft behind a home-page card, by its slug. */
const cardDraft = (slug: string): PageDraft | undefined =>
  project.pages.find((p) => p.pageType === 'caseStudy' && p.content?.slug === slug);
const app = document.getElementById('app')!;

// The Options panel lives in this document (not the preview iframe), so its width slider
// needs the width-bar styles here too. Once, at startup.
if (!document.querySelector('style[data-pc-wbar]')) {
  const style = document.createElement('style');
  style.dataset.pcWbar = '';
  style.textContent = WIDTH_BAR_CSS;
  document.head.appendChild(style);
}

/** Images keyed the way the renderer wants them: "<slug>/<imageId>". */
function imagesBySlug(): ImageStore {
  const out: ImageStore = {};
  for (const d of project.pages) {
    if (!d.content) continue;
    for (const im of d.content.images) {
      const f = images[`${d.id}/${im.id}`];
      if (f) out[`${d.content.slug}/${im.id}`] = f;
    }
    // A case study's separate card photo, if it has one.
    const card = images[`${d.id}/card`];
    if (card && d.content.pageType === 'caseStudy') out[`${d.content.slug}/card`] = card;
    // Download bytes and video covers share the store, keyed by block id.
    for (const b of d.content.files ?? []) {
      const f = images[`${d.id}/${b.id}`];
      if (f) out[`${d.content.slug}/${b.id}`] = f;
    }
    for (const b of d.content.videos ?? []) {
      const f = images[`${d.id}/${b.id}-cover`];
      if (f) out[`${d.content.slug}/${b.id}-cover`] = f;
    }
  }
  return out;
}

function pageName(d: PageDraft): string {
  if (d.pageType === 'caseStudy') return d.content?.navLabel || d.answers.projectName?.trim() || 'New case study';
  return pageTypeLabel(d.pageType, presentAsOf(project));
}

/** Slugs already in use, so a new blank page gets a unique one. */
const takenSlugs = (): string[] => project.pages.filter((p) => p.content).map((p) => p.content!.slug);

/**
 * The page to preview for a draft: its real content, or a transient blank page (not saved)
 * with the draft's name, so an unedited page still shows the site header and footer.
 */
function previewPage(d: PageDraft): PortfolioPageV1 {
  return d.content ?? blankPage(d.pageType, takenSlugs(), pageName(d));
}

/** Give a draft real content (a blank page under its name) the first time it is edited by hand. */
function ensureContent(d: PageDraft): PortfolioPageV1 {
  if (!d.content) d.content = blankPage(d.pageType, takenSlugs(), pageName(d));
  return d.content;
}

/** Required questions still blank, kind of work first: it gates drafting
 *  like any required answer, since the prompt leads with it. */
function missingLabels(d: PageDraft): string[] {
  const labels = fromSource(d) ? [] : missingRequired(d.pageType, d.answers).map((q) => q.label);
  return (project.settings.workType ?? '').trim() ? labels : ['What kind of work you do', ...labels];
}

function status(d: PageDraft): { cls: string; text: string } {
  if (d.content && changedAnswers(d, project).length) return { cls: 'mid', text: 'Answers changed' };
  if (d.content) return { cls: 'done', text: d.manualEdits ? 'Page ready (edited)' : 'Page ready' };
  if (missingLabels(d).length) return { cls: 'todo', text: 'Answer questions' };
  return { cls: 'mid', text: effectiveMode() === 'manual' ? 'Answers ready' : 'Prompt ready' };
}

let drawnKey = '';
// ---------------- render ----------------
function render(): void {
  panel.close(false);
  const d = current();
  // Page settings needs a built page, except a case study, which can open it
  // unbuilt to be removed. Other pages without content fall back to Build with
  // AI (checking a first reply lands on the result, not settings).
  // Publish Site is site-wide and is never forced away.
  if (d && !d.content && d.pageType !== 'caseStudy' && mode === 'settings') mode = 'build';
  const key = `${view}|${mode}`;
  const keep = key === drawnKey;
  const ctlTop = keep ? app.querySelector('.ctl-scroll')?.scrollTop ?? 0 : 0;
  const pagesTop = app.querySelector('.pages-scroll')?.scrollTop ?? 0;
  const frame0 = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (keep && frame0 && frame0.contentDocument === wiredPreview) previewScroll = frame0.contentWindow?.scrollY ?? previewScroll;
  else if (!keep) previewScroll = 0;
  drawnKey = key;
  app.innerHTML = `
  <header class="topbar">
    <div class="brand">Benchdog Works <span class="version">v0.9</span></div>
    <div class="top-actions">
      <button data-act="open-advice" class="ghost advice-btn" data-testid="advice-open" aria-haspopup="dialog" aria-expanded="${adviceOpen}" aria-label="Advice for writing" title="Advice for writing">${icon('circleHelp')}</button>
      <button data-act="example" class="ghost">Load example</button>
      <button data-act="reset" class="ghost">New site</button>
    </div>
  </header>
  <div class="subbar">
    <div class="subbar-left">${pageMenu(d)}${drawerToggle()}</div>
    <div class="subbar-right">${stageBar(d)}</div>
  </div>
  <div class="workspace">
    <aside id="pc-drawer" class="drawer" aria-label="Pages and controls" data-testid="drawer"${drawerOpen ? '' : ' hidden'}>
      <section class="ctl-pane" aria-label="Page and site controls">${controlsHtml(d)}</section>
    </aside>
    <main class="stage" data-testid="stage">${d ? stageHtml(d) : ''}</main>
  </div>
  ${styleDrawer()}${adviceModalHtml()}${resetModalHtml()}${confirmModalHtml()}`;
  app.classList.toggle('drawer-open', drawerOpen);
  if (keep) {
    const ctl = app.querySelector('.ctl-scroll');
    if (ctl) ctl.scrollTop = ctlTop;
  }
  const pages = app.querySelector('.pages-scroll');
  if (pages) pages.scrollTop = pagesTop;
  fitThemeThumbs();
  observeThemeThumbs();
  wireThemeThumbs();
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (frame) {
    if (frame.dataset.sample !== undefined) { guardSampleLinks(frame); fitPreview(); return; }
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

// ---------- the "Pages & controls" drawer ----------
function drawerToggle(): string {
  return `<button type="button" class="drawer-toggle small" data-act="toggle-drawer" data-testid="drawer-toggle" aria-controls="pc-drawer" aria-expanded="${drawerOpen}"
    aria-label="${drawerOpen ? 'Hide' : 'Show'} controls" title="${drawerOpen ? 'Hide' : 'Show'} controls"><span class="chev" aria-hidden="true">${icon(drawerOpen ? 'chevronsLeft' : 'chevronsRight')}</span></button>`;
}

/** Page switcher in the subbar, replacing the old Your site list: a
 *  dropdown naming the current page, a plus that adds a case study,
 *  and quiet progress text. Unstarted pages live in the dropdown with
 *  a not-started note; status for the current page is implied. */
function pageStarted(p: PageDraft): boolean {
  return !!p.content || !!p.sourceText?.trim() || Object.values(p.answers ?? {}).some((v) => typeof v === 'string' && v.trim());
}

function pageMenu(d: PageDraft | undefined): string {
  // Count only pages in this menu: started pages, plus the current one.
  // A page type the person never starts (no About, say) is not a debt.
  const listed = project.pages.filter((p) => p.pageType === 'home' || pageStarted(p) || p.id === view);
  const built = listed.filter((p) => p.content).length;
  const total = listed.length;
  const items = listed.map((p) =>
    `<li><button type="button" data-go="${p.id}" class="${p.id === view ? 'current' : ''}" data-testid="nav-${p.pageType}"${p.id === view ? ' aria-current="page"' : ''}><span class="pname">${esc(pageName(p))}</span></button></li>`).join('');
  const uncreated = project.pages.filter((p) => !pageStarted(p) && p.pageType !== 'caseStudy' && p.pageType !== 'home');
  const addItems = [
    ...uncreated.map((p) => `<li><button type="button" data-go="${p.id}" data-testid="add-${p.pageType}"><span class="pname">${esc(pageName(p))}</span></button></li>`),
    '<li><button type="button" data-act="add-case" data-testid="add-case"><span class="pname">New case study</span></button></li>',
  ].join('');
  const addSubmenu = `<li class="has-submenu"><button type="button" data-act="add-menu" data-testid="add-menu" aria-haspopup="true" aria-expanded="${addMenuOpen}"><span class="pname">Add New Page</span><span class="chev" aria-hidden="true">${icon('chevronRight')}</span></button>${addMenuOpen ? `<ul class="page-menu page-submenu" data-testid="add-menu-list">${addItems}</ul>` : ''}</li>`;
  const name = d ? pageName(d) : 'Pages';
  const btn = drawerOpen
    ? `<button type="button" class="page-menu-btn small" data-act="page-menu" data-testid="page-menu" aria-haspopup="true" aria-expanded="${pageMenuOpen}" title="Switch page"><span class="pname">${esc(name)}</span><span class="chev" aria-hidden="true">${icon('chevronDown')}</span></button>`
    : `<button type="button" class="page-menu-btn page-menu-square small" data-act="page-menu" data-testid="page-menu" aria-haspopup="true" aria-expanded="${pageMenuOpen}" aria-label="Switch page, current: ${esc(name)}" title="Switch page, current: ${esc(name)}"><span class="chev" aria-hidden="true">${icon('chevronDown')}</span></button>`;
  return `<div class="page-menu-wrap">
    ${btn}
    ${pageMenuOpen ? `<ul class="page-menu" data-testid="page-menu-list">${items}${addSubmenu}</ul>` : ''}
  </div>
  ${drawerOpen ? `<span class="page-count" data-testid="page-count">${built} of ${total} page${total === 1 ? '' : 's'} built</span>` : ''}`;
}

/** Show or hide the drawer without redrawing the preview. */
function setDrawer(open: boolean, focusToggle = false): void {
  drawerOpen = open;
  drawerStore.set(open);
  app.classList.toggle('drawer-open', open);
  app.querySelector<HTMLElement>('#pc-drawer')?.toggleAttribute('hidden', !open);
  const left = app.querySelector('.subbar-left');
  if (left) left.innerHTML = pageMenu(current()) + drawerToggle();
  if (focusToggle) app.querySelector<HTMLElement>('[data-testid=drawer-toggle]')?.focus();
  fitPreview();
  fitThemeThumbs();
}

/** Redraw only the drawer's controls (so the preview, its scroll and an open Options panel stay put). */
function renderControls(): void {
  if (panelTarget) return; // the inspector owns the left panel while open
  const pane = app.querySelector('.ctl-pane');
  if (!pane) return;
  const d = current();
  if (d && !d.content && d.pageType !== 'caseStudy' && mode === 'settings') mode = 'build';
  drawnKey = `${view}|${mode}`;
  pane.innerHTML = controlsHtml(d);
}

function controlsHtml(d: PageDraft | undefined): string {
  if (!d) return `<div class="ctl-head"><div class="ctl-heading"><div class="ctl-name">No page selected</div></div></div>
    <div class="ctl-scroll"><p class="lead">Pick a page above to see its questions and settings.</p></div>`;
  // Page settings needs a built page, except a case study (removable unbuilt),
  // so other unbuilt pages fall back to Build; Publish Site is
  // site-wide and always available, built page or not.
  const canSettings = !!d.content || d.pageType === 'caseStudy';
  const m: Mode = mode === 'settings' && !canSettings ? 'build' : mode;
  const seg = (id: Mode, label: string) => `<button type="button" data-mode="${id}" data-testid="mode-${id}" aria-pressed="${m === id}"${id === 'settings' && !canSettings ? ' disabled title="Available once the draft reply has been checked"' : ''}>${label}</button>`;
  const publish = m === 'publish';
  const pageCount = project.pages.length;
  const firstRun = firstRunMethodGate();
  return `
  ${firstRun ? '' : `<div class="ctl-head">
    <div class="seg" role="group" aria-label="Controls">${seg('build', 'Build')}${seg('settings', 'Page settings')}${seg('publish', 'Publish Site')}</div>
    ${publish ? `<div class="ctl-heading"><div class="ctl-name">${pageCount} page${pageCount === 1 ? '' : 's'}</div></div>` : ''}
  </div>`}
  <div class="ctl-scroll" data-testid="controls">${firstRun ? draftModeCard() : m === 'publish' ? publishPanel() : m === 'settings' ? (d.content ? settingsPanel(d, d.content) : unbuiltSettingsPanel()) : buildPanel(d)}</div>
  ${importModalHtml()}${passwordModalHtml()}`;
}

function settingsPanel(d: PageDraft, c: PortfolioPageV1): string {
  return `${staleNotice(d)}
  ${pageSettingsHtml({ draft: d, page: c, drafts: project.pages, hasFile: (k) => !!images[k], fileUrl: objectUrl, open: openSections })}
  <div class="settings-danger">
    <button type="button" data-act="start-over" data-testid="start-over" class="danger">${icon('rotateCcw')}Start this page over</button>
    <p class="danger-help">Removes this page's copy and your edits. Your answers stay.</p>
    ${d.pageType === 'caseStudy' ? `<button type="button" data-act="remove-case" data-testid="remove-case" class="danger">${icon('trash')}Remove this case study</button>` : ''}
  </div>`;
}

/** Page settings for a case study with no copy yet: nothing to set, but it can be removed. */
function unbuiltSettingsPanel(): string {
  return `<p class="lead">Page settings appear here once this case study is built. Until then, answer the questions in Build.</p>
  ${removeCaseButton()}`;
}

function removeCaseButton(): string {
  return `<div class="settings-danger"><button type="button" data-act="remove-case" data-testid="remove-case" class="danger">${icon('trash')}Remove this case study</button></div>`;
}

// ---------- the right side: always the preview ----------
/** Current theme beside the page name in the preview subheader
 *  (Gary, Dec 31), e.g. "Home (Classic)": clicking it opens the
 *  Design gallery, same as the Design button. */
function themeBadge(): string {
  const label = presetOf(project.activeDesignId ?? 'classic').label;
  return `<button type="button" class="theme-badge" data-act="open-designs" data-testid="theme-badge" aria-expanded="${themeGalleryOpen || showThemeGallery()}" aria-label="Current theme: ${esc(label)}. Change design" title="Current theme: ${esc(label)}. Change design">(${esc(label)})</button>`;
}
function designButton(): string {
  return `<button type="button" class="ghost small" data-act="open-designs" data-testid="designs" aria-expanded="${themeGalleryOpen || showThemeGallery()}">Design</button>`;
}
function stageBar(d: PageDraft | undefined): string {
  if (!d) return `<span class="stage-title"><span>Page</span>${themeBadge()}</span><span class="spacer"></span>${designButton()}${styleButton()}`;
  const modes = `<span class="btn-group" role="group" aria-label="Preview size">
      <button type="button" data-pmode="desktop" aria-pressed="${previewMode === 'desktop'}" class="ghost small">Desktop</button>
      <button type="button" data-pmode="phone" aria-pressed="${previewMode === 'phone'}" class="ghost small">Phone</button></span>`;
  return `<span class="stage-title"><span data-stage-name>${esc(pageName(d))}</span>${themeBadge()}</span><span class="revise-slot" data-slot="revise-bar">${changedAnswers(d, project).length ? reviseBar(d) : ''}</span><span class="spacer"></span>${modes}${designButton()}${styleButton()}`;
}

function stageHtml(d: PageDraft): string {
  if (showThemeGallery()) return themeGalleryPick ? samplePanel(themeGalleryPick) : themeGalleryHtml();
  // Even a page with no content yet shows its shell in the preview (header
  // and footer), so the user can start editing it directly.
  return previewPanel(d);
}

const showThemeGallery = (): boolean => themeGalleryOpen || (!themeGalleryDismissed && siteNotStarted(project));

/** Sample home page rendered in one design. Transient: built from the
 *  fictional sample project, never from (or into) the real one. The
 *  design stash copies over, so the miniature matches what picking
 *  the design would actually show. */
function sampleHtml(id: PresetId): string {
  const sample = sampleProject(project);
  const home = sample.pages.find((d) => d.pageType === 'home')!.content!;
  return renderPage(sample, home, sampleImages(), { inlineCss: true, design: { id }, imageUrl: sampleImageUrl });
}

/** The gallery: six live miniature home pages, one per design. The
 *  miniature is a scaled iframe inside a real button, so picking is
 *  keyboard accessible and the sample can never be edited. The iframe
 *  takes pointer events so the miniature scrolls in place (Gary,
 *  Dec 29: Gallery and Index would not); a plain click inside it is
 *  forwarded to the button, a scroll drag is not a pick. */
function themeGalleryHtml(): string {
  const w = previewMode === 'phone' ? PHONE_W : DESKTOP_W;
  const cards = PRESETS.map((preset) => `
    <button type="button" class="theme-card" data-act="theme-pick" data-theme="${preset.id}" data-testid="theme-${preset.id}"
      aria-label="Use the ${esc(preset.label)} design" aria-pressed="${project.activeDesignId === preset.id}">
      <span class="theme-thumb${previewMode === 'phone' ? ' phone' : ''}"><iframe class="theme-thumb-frame" data-w="${w}" title="" aria-hidden="true" tabindex="-1" srcdoc="${esc(sampleHtml(preset.id))}"></iframe></span>
      <span class="theme-card-label">${esc(preset.label)}${project.activeDesignId === preset.id ? '<span class="theme-current">Current</span>' : ''}</span>
      <span class="theme-card-desc">${esc(preset.description)}</span>
    </button>`).join('');
  const started = !siteNotStarted(project);
  return `<div class="theme-gallery" data-testid="theme-gallery-empty">
    <div class="theme-gallery-head">
      <h2>${started ? 'Pick a design' : 'Pick a look'}</h2>
      <p>${started
        ? 'Six designs, shown with sample content. Picking one applies it to your site at once. You can always change back here.'
        : 'Six designs, shown with sample content. Pick one to see it full size. Answer the questions on the left and the sample becomes your site. You can change designs anytime with the Design button.'}</p>
      ${started || themeGalleryDismissed
        ? '<button type="button" class="ghost small" data-act="theme-close" data-testid="theme-close">Close</button>'
        : '<button type="button" class="ghost small" data-act="theme-blank" data-testid="theme-blank">Start with a blank page instead</button>'}
    </div>
    <div class="theme-grid">${cards}</div>
  </div>`;
}

/** Scale each miniature iframe to its card. The iframe keeps desktop
 *  (or phone) width inside, so the design lays out as it really would. */
function fitThemeThumbs(): void {
  app.querySelectorAll<HTMLIFrameElement>('.theme-thumb-frame').forEach((frame) => {
    const thumb = frame.parentElement;
    if (!thumb || !thumb.clientWidth || !thumb.clientHeight) return;
    const w = Number(frame.dataset.w) || DESKTOP_W;
    const scale = thumb.clientWidth / w;
    frame.style.cssText = `width:${w}px;height:${thumb.clientHeight / scale}px;transform:scale(${scale})`;
  });
}
window.addEventListener('resize', fitThemeThumbs);
/** Refit whenever a thumbnail's box changes size without a render or
 *  window resize: toggling the drawer while the gallery is open
 *  changes the stage width and the grid columns, and a miniature
 *  left at the old scale reads as oversized/zoomed (Gary, Dec 31).
 *  Re-observed on every render; the observer also fires once on
 *  observe, so a reopened gallery refits after layout settles. */
let thumbObserver: ResizeObserver | null = null;
let thumbFitQueued = false;
function observeThemeThumbs(): void {
  thumbObserver?.disconnect();
  const thumbs = app.querySelectorAll('.theme-thumb');
  if (!thumbs.length || typeof ResizeObserver === 'undefined') return;
  thumbObserver = new ResizeObserver(() => {
    if (thumbFitQueued) return;
    thumbFitQueued = true;
    requestAnimationFrame(() => { thumbFitQueued = false; fitThemeThumbs(); });
  });
  thumbs.forEach((t) => thumbObserver!.observe(t));
}

/** Let each miniature scroll, and forward a plain click inside it to
 *  the card's pick button. Sample links never navigate, nothing in
 *  the miniature is tabbable (the button is the keyboard path), and a
 *  press that moved or scrolled is a scroll, not a pick. */
const wiredThumbs = new WeakSet<Document>();
function wireThemeThumbs(): void {
  app.querySelectorAll<HTMLIFrameElement>('.theme-thumb-frame').forEach((frame) => {
    const wire = () => {
      const doc = frame.contentDocument;
      if (!doc?.body || wiredThumbs.has(doc)) return;
      wiredThumbs.add(doc);
      doc.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]')
        .forEach((el) => { el.tabIndex = -1; });
      let down: { x: number; y: number; top: number } | null = null;
      doc.addEventListener('pointerdown', (e) => {
        down = { x: e.clientX, y: e.clientY, top: doc.scrollingElement?.scrollTop ?? 0 };
      });
      doc.addEventListener('click', (e) => {
        e.preventDefault();
        const top = doc.scrollingElement?.scrollTop ?? 0;
        const dragged = down !== null
          && (Math.abs(e.clientX - down.x) > 6 || Math.abs(e.clientY - down.y) > 6 || Math.abs(top - down.top) > 2);
        down = null;
        if (!dragged) frame.closest<HTMLButtonElement>('.theme-card')?.click();
      });
    };
    frame.addEventListener('load', wire);
    wire();
  });
}

/** A picked design at full size, still sample content. No secondary
 *  header (Gary, Dec 29): the Design button reopens the gallery, where
 *  the blank-page path also lives. Not editable: the sample is a
 *  picture of a site, not the person's page. */
function samplePanel(id: PresetId): string {
  const label = PRESETS.find((p) => p.id === id)?.label ?? id;
  return `<div class="preview-shell sample-shell">
    <iframe class="preview ${previewMode}" title="Sample home page in the ${esc(label)} design" data-testid="preview" data-sample srcdoc="${esc(sampleHtml(id))}"></iframe>
  </div>`;
}

/** Sample links go nowhere: the sample pages are not real pages. */
function guardSampleLinks(frame: HTMLIFrameElement): void {
  const guard = () => frame.contentDocument?.addEventListener('click', (e) => {
    if ((e.target as Element).closest?.('a')) e.preventDefault();
  });
  frame.addEventListener('load', guard);
  guard();
}

const DRAFT_OPTIONS: { id: DraftMode; label: string; badge: string; help: string; recommended?: boolean }[] = [
  {
    id: 'api', label: 'Connect with an API key', badge: 'Robot mode', recommended: true,
    help: 'Free key from <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener">Google AI Studio</a>. No Card needed.',
  },
  {
    id: 'paste', label: 'Paste my facts into an AI', badge: 'Copypasta mode',
    help: 'No setup. Answers go to your AI.',
  },
  {
    id: 'local', label: 'Use AI on this computer', badge: 'Nerd mode',
    help: 'Needs Ollama. Answers stay here.',
  },
  {
    id: 'manual', label: 'Write it myself', badge: 'Animal mode',
    help: 'No AI. Your answers become the page.',
  },
];
const draftOption = (id: DraftMode) => DRAFT_OPTIONS.find((o) => o.id === id)!;

/** True when the selected method can draft now. Copypasta/Animal always
 *  can; Robot needs a key and Nerd needs a chosen Ollama model. A held-back
 *  Nerd choice is working as Copypasta on a hosted page. */
function workingDraftMode(): boolean {
  if (nerdHeldBack()) return true;
  const selected = selectedDraftMode(project);
  if (!selected) return false;
  if (selected === 'paste' || selected === 'manual') return true;
  return aiConnected(selected);
}
/** Until a method works, Build shows method selection only. */
function methodGate(): boolean { return !workingDraftMode(); }
function firstRunMethodGate(): boolean { return methodGate() && siteNotStarted(project); }

/** Put the method card in its starting state for the current project:
 *  open with Robot (or the chosen connected mode) expanded at the gate,
 *  closed once a method works. */
function syncDraftCardState(): void {
  geminiModelMenuOpen = false;
  connectError = '';
  connectErrorMode = null;
  connectModelError = false;
  if (methodGate()) {
    draftCardOpen = true;
    const selected = selectedDraftMode(project);
    expandedDraftMode = selected === 'api' || selected === 'local' ? selected : 'api';
    if (firstRunMethodGate()) drawerOpen = true;
  } else {
    draftCardOpen = false;
    expandedDraftMode = null;
  }
}
syncDraftCardState();

/** Robot/Nerd are accordions inside their option rectangles. Clicking an
 *  expanded header collapses its controls without changing the working
 *  radio; clicking a connected mode's collapsed header reopens them. */
function toggleDraftAccordion(mode: 'api' | 'local'): void {
  if (connectBusy) return;
  expandedDraftMode = expandedDraftMode === mode ? null : mode;
  geminiModelMenuOpen = false;
  renderControls();
  app.querySelector<HTMLElement>(`[data-testid=draft-mode-${mode}]`)?.focus();
}

function geminiModelMenuHtml(): string {
  const current = resolveGeminiModel(geminiModelStore.get());
  return `<div class="gemini-model" data-gemini-model-menu>
    <button type="button" class="gemini-model-btn" data-act="gemini-model-toggle" data-testid="gemini-model" aria-haspopup="listbox" aria-expanded="${geminiModelMenuOpen}" aria-controls="gemini-model-listbox" aria-label="Gemini model, ${esc(current.name)}">
      <span>${esc(current.name)}</span><span class="chev" aria-hidden="true">${icon('chevronDown')}</span>
    </button>
    ${geminiModelMenuOpen ? `<div class="gemini-model-list" id="gemini-model-listbox" role="listbox" aria-label="Gemini model" data-testid="gemini-model-list">
      ${GEMINI_MODELS.map((m, i) => `<button type="button" class="gemini-model-option${i === geminiModelActive ? ' active' : ''}" role="option" aria-selected="${m.id === current.id}" tabindex="-1" data-act="gemini-model-option" data-model="${m.id}" data-index="${i}" data-testid="gemini-model-${m.id}">
        <span class="gemini-model-name">${esc(m.name)}${m.recommended ? ' <span class="mode-badge">Recommended</span>' : ''}</span>
        <span class="gemini-model-detail">${esc(m.detail)}</span>
      </button>`).join('')}
    </div>` : ''}
  </div>`;
}

function robotPanelHtml(): string {
  if (aiConnected('api') && selectedDraftMode(project) === 'api') {
    const current = resolveGeminiModel(geminiModelStore.get());
    return `<div class="draft-connect" id="draft-panel-api" data-testid="robot-connected">
      <div class="draft-connect-label" id="gemini-connected-label">Connected to Gemini</div>
      <div class="draft-connect-row">${geminiModelMenuHtml()}
        <button type="button" class="danger-outline" data-act="ai-disconnect" data-testid="ai-disconnect">Disconnect</button>
      </div>
      <p class="draft-connect-help" data-testid="gemini-model-help">${esc(current.detail)}</p>
      ${connectErrorMode === 'api' && connectError ? `<div class="errors" data-testid="connect-error">${esc(connectError)}</div>` : ''}
    </div>`;
  }
  return `<div class="draft-connect" id="draft-panel-api" data-testid="robot-setup">
    <label class="draft-connect-label" for="gemini-key-input">Google API key</label>
    <div class="draft-connect-row">
      <input id="gemini-key-input" type="password" data-testid="gemini-key" autocomplete="off" placeholder="Paste your API key" value="${esc(geminiKeyDraft)}">
      <button type="button" class="connect-btn" data-act="gemini-connect" data-testid="gemini-connect"${connectBusy || !plausibleGeminiKey(geminiKeyDraft) ? ' disabled' : ''}>${connectBusy ? 'Checking…' : 'Connect'}</button>
    </div>
    <p class="draft-connect-help">Key stays in your browser, sent only to Google.</p>
    ${connectErrorMode === 'api' && connectError ? `<div class="errors" data-testid="connect-error">${esc(connectError)}${connectModelError ? ` <button type="button" class="ghost small" data-act="gemini-use-recommended" data-testid="gemini-use-recommended">Use ${esc(RECOMMENDED_GEMINI_MODEL.name)}</button>` : ''}</div>` : ''}
  </div>`;
}

function nerdPanelHtml(): string {
  const saved = ollamaStore.get();
  const connected = aiConnected('local') && selectedDraftMode(project) === 'local';
  const models = ollamaModels ?? (saved.model ? [saved.model] : []);
  return `<div class="draft-connect" id="draft-panel-local" data-testid="${connected ? 'nerd-connected' : 'nerd-setup'}">
    <div class="draft-connect-label">${connected ? 'Connected to Ollama' : 'Ollama address'}</div>
    ${connected ? `<div class="draft-connect-row">
      <label class="visually-hidden" for="ollama-model-select">Ollama model</label>
      <select id="ollama-model-select" data-testid="ollama-model">${models.map((m) => `<option value="${esc(m)}"${m === saved.model ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
      <button type="button" class="danger-outline" data-act="ai-disconnect" data-testid="ai-disconnect">Disconnect</button>
    </div>
    <p class="draft-connect-help">${esc(saved.address || OLLAMA_DEFAULT_ADDRESS)}. Answers never leave this computer.</p>` : `
    <div class="draft-connect-row">
      <input data-testid="ollama-address" value="${esc(ollamaAddressDraft)}" autocomplete="off" aria-label="Ollama address">
      <button type="button" class="connect-btn" data-act="ollama-check" data-testid="ollama-check"${connectBusy ? ' disabled' : ''}>${connectBusy ? 'Checking…' : 'Check connection'}</button>
    </div>
    <p class="draft-connect-help">Answers never leave this computer. Make sure Ollama is running.</p>
    ${ollamaModels ? (ollamaModels.length ? `<label class="q"><span class="qtext">Model</span>
      <select data-testid="ollama-model">${ollamaModels.map((m) => `<option value="${esc(m)}"${m === saved.model ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <div class="row"><button type="button" data-act="ollama-use" data-testid="ollama-use">Use this model</button></div>`
      : '<div class="notice">Ollama answered, but it has no models yet. Pull one first, for example with ollama pull in a terminal, then check again.</div>') : ''}`}
    ${connectErrorMode === 'local' && connectError ? `<div class="errors" data-testid="connect-error">${esc(connectError)}</div>` : ''}
  </div>`;
}

/**
 * Method selection. First run: Robot expanded, no radio selected, and no
 * other Build steps until a method works. Once working, the card closes
 * to the chosen method with Change. Robot/Nerd controls live inside
 * their option rectangles as accordions, never in a floating dialog.
 */
function draftModeCard(): string {
  const gate = methodGate();
  if (!draftCardOpen && !gate) {
    const o = draftOption(effectiveMode());
    return `<section class="draft-card" data-testid="draft-mode-card">
      <div class="draft-top">
        <span class="draft-choice">${o.label} <span class="mode-badge">${o.badge}</span></span>
        <button type="button" class="ghost small draft-toggle-btn" data-act="draft-change" data-testid="draft-change" aria-expanded="false" aria-controls="draft-mode-options">Change</button>
      </div>
      ${nerdHeldBack() ? `<div class="draft-body"><span class="draft-short" data-testid="nerd-unavailable">${NERD_HELD_BACK_NOTE}</span></div>` : ''}
    </section>`;
  }
  const working = workingDraftMode();
  const checkedMode = working ? effectiveMode() : null;
  return `<section class="draft-card" data-testid="draft-mode-card">
    <div class="draft-top draft-top-open">
      <div class="draft-explainer" id="draft-method-explainer" data-testid="draft-method-explainer"><h2>Choose a writing method</h2><p>Let AI draft from your answers to edit from there, or write each page yourself. Either way, you stay in control of the final copy.</p></div>
      ${working ? '<button type="button" class="ghost small draft-toggle-btn" data-act="draft-close" data-testid="draft-close" aria-expanded="true" aria-controls="draft-mode-options">Close</button>' : ''}
    </div>
    <div class="draft-body">
      <fieldset class="draft-fieldset" id="draft-mode-options" aria-label="Writing method" aria-describedby="draft-method-explainer">
      ${DRAFT_OPTIONS.filter((o) => servedLocally || o.id !== 'local').map((o) => `
      <div class="draft-option${expandedDraftMode === o.id ? ' expanded' : ''}${checkedMode === o.id ? ' checked' : ''}" data-testid="draft-option-${o.id}">
        <label class="draft-option-head"${o.id === 'api' || o.id === 'local' ? ` data-draft-head="${o.id}"` : ''}>
          <input type="radio" name="draft-mode" value="${o.id}" data-testid="draft-mode-${o.id}"${checkedMode === o.id ? ' checked' : ''}${o.id === 'api' || o.id === 'local' ? ` aria-controls="draft-panel-${o.id}" aria-expanded="${expandedDraftMode === o.id}"` : ''}>
          <span class="draft-option-text">
            <span class="draft-option-label"><span>${o.label}</span><span class="draft-badges"><span class="mode-badge">${o.badge}</span>${o.recommended ? '<span class="mode-badge" data-testid="robot-recommended-badge">Recommended</span>' : ''}</span></span>
            <span class="draft-help">${o.help}</span>
          </span>
        </label>
        ${expandedDraftMode === o.id && o.id === 'api' ? robotPanelHtml() : ''}
        ${expandedDraftMode === o.id && o.id === 'local' ? nerdPanelHtml() : ''}
      </div>`).join('')}
      </fieldset>
      ${nerdHeldBack() ? `<p class="draft-mode-note" data-testid="nerd-unavailable">${NERD_HELD_BACK_NOTE}</p>` : ''}
    </div>
  </section>`;
}

/** Writing advice that matches the AI prompt, so both modes coach the same way. */
const WRITING_ADVICE = `
  <ul class="advice">
    <li>Lead with the problem and the result, for one audience: the person deciding.</li>
    <li>Plain, specific, confident. Short sentences, in your own words.</li>
    <li>No brochure talk. Skip filler like "passionate" or "innovative."</li>
    <li>Only facts you can back up. Never invent a number.</li>
    <li>Name the problem as first stated, then what the real problem turned out to be.</li>
    <li>Put measurable results early.</li>
  </ul>`;

const EDITING_TIPS = `
  <h3 class="advice-sub">Editing on the right</h3>
  <ul class="tools">
    <li><span class="tool-ico" aria-hidden="true">T</span><span><strong>Click any text</strong> on the page and type to edit it in place.</span></li>
    <li><span class="tool-ico" aria-hidden="true">${icon('plus')}</span><span><strong>Use +</strong> between blocks to add a text block or an image.</span></li>
    <li><span class="tool-ico" aria-hidden="true">&#8596;</span><span><strong>Drag a block's right edge</strong> to set how many of the 12 columns it spans on desktop. The width slider on hover does the same.</span></li>
    <li><span class="tool-ico" aria-hidden="true">&#8597;</span><span><strong>Drag the grip</strong> on a block's left edge to move it. A focused block also moves with the arrow keys, and Options still has Move up and Move down.</span></li>
  </ul>`;

/** Advice lives behind the ? button in the header bar, not in the Build
 *  panel, so the panel holds only the drafting steps. Dialog standard:
 *  header with square close, scrolling body, footer with one primary. */
function adviceModalHtml(): string {
  if (!adviceOpen) return '';
  return `<div class="pcm-backdrop" data-advice-backdrop><div class="pcm" role="dialog" aria-modal="true" aria-label="Advice for writing" data-testid="writing-advice">
    <div class="dlg-head"><h2>Advice for writing</h2><button type="button" class="ghost" data-act="close-advice" aria-label="Close">${icon('x')}</button></div>
    <div class="dlg-body">${WRITING_ADVICE}${EDITING_TIPS}</div>
    <div class="dlg-foot"><button type="button" data-act="close-advice" data-testid="advice-done">Done</button></div>
  </div></div>`;
}

function unlockAnswers(d: PageDraft, focus?: string): void {
  workTypeAtUnlock.set(d.id, project.settings.workType ?? '');
  presentAsAtUnlock.set(d.id, project.settings.presentAs);
  d.answersUnlocked = true;
  persist();
  render();
  app.querySelector<HTMLElement>(focus ?? '[data-form] input, [data-form] textarea')?.focus();
}

function questionsSection(d: PageDraft, num: number, disabled = false): string {
  const qs = questionsFor(d.pageType, presentAsOf(project));
  const isLocked = locked(d);
  const open = questionsShown(d);
  const paste = d.startPath === 'paste';
  return `
  <section class="step step-questions${isLocked ? ' answers-locked' : '' }">
    <h2 class="acc-head"><span class="num">${num}</span> ${paste ? 'Your writing' : 'Questions'} <span class="acc-status" data-testid="questions-status">${d.content && !missingLabels(d).length ? 'Completed' : paste ? 'Paste' : 'To answer'}</span>
      <button type="button" class="acc-toggle" data-act="toggle-questions" data-testid="questions-toggle" aria-expanded="${open}" aria-controls="questions-body">${open ? 'Hide' : 'Show'} <span class="chev" aria-hidden="true"></span></button></h2>
    <div class="acc-body" id="questions-body" data-testid="questions-body"${open ? '' : ' hidden'}>
    ${!d.content || d.sourceText ? `<div class="seg start-switch" role="group" aria-label="Start this page">
      <button type="button" data-act="start-questions" data-testid="start-questions" aria-pressed="${!paste}"${disabled ? ' disabled' : ''}>Answer questions</button>
      <button type="button" data-act="start-paste" data-testid="start-paste" aria-pressed="${paste}"${disabled ? ' disabled' : ''}>Paste my writing</button>
    </div>` : ''}
    ${paste ? `<label class="q"><span class="qtext">Your writing, or copy from your existing site</span>
      <textarea data-source rows="10" data-testid="source-text" placeholder="Paste it here."${disabled ? ' disabled' : ''}>${esc(d.sourceText ?? '')}</textarea></label>
    ${effectiveMode() === 'manual' ? `<div class="q"><span class="qhelp">Your words are split into blocks below. Headings, lists, and Markdown are honored, never required. No AI.</span></div>` : `<div class="q"><span class="qtext">What should AI do with it?</span>
      <label class="check"><input type="radio" name="source-choice" value="keep" data-testid="source-keep" ${d.sourceChoice !== 'improve' ? 'checked' : ''}${disabled ? ' disabled' : ''}> Keep my words. Structure only.</label>
      <label class="check"><input type="radio" name="source-choice" value="improve" data-testid="source-improve" ${d.sourceChoice === 'improve' ? 'checked' : ''}${disabled ? ' disabled' : ''}> Improve my words.</label>
      <span class="qhelp">${d.content ? 'Edit it and rerun to rebuild the page from your writing.' : 'Answers are filled in from your writing where it supports them.'}</span>
      ${d.content ? `<div class="row"><button type="button" class="ghost small" data-act="source-rerun" data-testid="source-rerun"${(d.sourceText ?? '').trim() && (d.sourceText ?? '') !== (d.acceptedSourceText ?? '') ? '' : ' disabled'}>Rerun from my writing</button></div>` : ''}</div>`}` : ''}
    ${d.content && !paste ? `<div class="notice lock-note" data-testid="answers-notice">
      <div class="lock-head"><strong>${isLocked ? 'Answers are locked' : 'Answers are unlocked'}</strong>
      ${isLocked
        ? '<button type="button" class="ghost small" data-act="unlock" data-testid="unlock-to-edit">Unlock to Edit</button>'
        : '<button type="button" class="ghost small" data-act="cancel-edit" data-testid="cancel-edit">Cancel Edit</button>'}</div>
      <p>${effectiveMode() === 'manual' ? 'Changed answers need <em>Update page</em> below.' : 'Changed answers need <em>Revise</em>.'} Hand edits stay.</p>
    </div>` : ''}
    <div data-slot="stale">${staleNotice(d)}</div>
    <label class="q">
      <span class="qtext">${esc(WORK_TYPE_QUESTION.text)} <span class="req" aria-label="required">*</span></span>
      <input data-setting="workType" data-testid="work-type" value="${esc(project.settings.workType ?? '')}" placeholder="${esc(WORK_TYPE_QUESTION.placeholder)}"${isLocked || disabled ? ' disabled' : ''}>
    </label>
    <div class="q">
      <span class="qtext">Present as</span>
      <div class="seg" role="group" aria-label="Present as">${PRESENT_AS_OPTIONS.map((o) => `<button type="button" data-act="present-as" data-value="${o.id}" data-testid="present-as-${o.id}" aria-pressed="${presentAsOf(project) === o.id}"${isLocked || disabled ? ' disabled' : ''}>${o.label}</button>`).join('')}</div>
      <span class="qhelp">Who the site speaks to.</span>
    </div>
    ${paste ? '' : `<form class="questions" data-form="${d.id}">
      ${qs.map((q) => `
        <label class="q">
          <span class="qtext">${esc(q.text)}${q.required ? ' <span class="req" aria-label="required">*</span>' : ''}</span>
          ${q.multiline
            ? `<textarea name="${q.id}" rows="3"${isLocked || disabled ? ' disabled' : ''} placeholder="${esc(q.placeholder)}">${esc(d.answers[q.id] ?? '')}</textarea>`
            : `<input name="${q.id}" value="${esc(d.answers[q.id] ?? '')}"${isLocked || disabled ? ' disabled' : ''} placeholder="${esc(q.placeholder)}">`}
          ${q.help ? `<span class="qhelp">${esc(q.help)}</span>` : ''}
        </label>`).join('')}
    </form>`}
    </div>
  </section>
  `;
}

/** True when a connected mode has what it needs to draft. */
function aiConnected(mode: DraftMode): boolean {
  if (mode === 'api') return !!geminiKeyStore.get();
  if (mode === 'local') return servedLocally && !!ollamaStore.get().model;
  return false;
}

/** Choosing a different working option disconnects the other connected
 *  mode: erase the Gemini key and the Ollama choice from this browser.
 *  `keep` is the mode just connected. The Gemini model choice stays, so
 *  reconnecting returns to it; disconnect itself erases the key. */
function clearConnections(keep?: DraftMode): void {
  if (keep !== 'api') geminiKeyStore.clear();
  if (keep !== 'local' && servedLocally) { ollamaStore.clear(); ollamaModels = null; }
}

/** Open-project-file button plus its hidden file picker, in Publish Site. */
function projectFileOpenHtml(): string {
  return `<div class="row"><button type="button" class="ghost small" data-act="project-open" data-testid="project-open">Open project file</button>
    <input type="file" accept=".zip,.pce,application/zip" data-project-file data-testid="project-file-input" hidden></div>
    ${importError ? `<div class="errors" data-testid="project-import-error">${esc(importError)}</div>` : ''}`;
}

function passwordModalHtml(): string {
  if (!pendingExport && !pendingEncrypted) return '';
  const setting = !!pendingExport;
  const title = setting ? 'Set a password for the editable copy' : 'Password for this project file';
  const body = setting
    ? `<p>Export as editable includes an encrypted copy of your project with the site, so you can reopen and edit it later. It requires a password.</p>
    <p><strong>If you lose this password, this file cannot be opened. There is no reset.</strong> Use a long passphrase, especially if the site will be public: anyone can download the file and guess at it.</p>
    <label class="q"><span class="qtext">Password</span><input type="password" name="password" data-testid="editable-password" autocomplete="new-password"></label>
    <label class="q"><span class="qtext">Password again</span><input type="password" name="password-confirm" data-testid="editable-password-again" autocomplete="new-password"></label>`
    : `<p>This project file is encrypted. Enter its password to open it.</p>
    <label class="q"><span class="qtext">Password</span><input type="password" name="password" data-testid="editable-password" autocomplete="current-password"></label>`;
  // A real form with a username field, so password managers (Apple
  // Passwords, Chrome, 1Password) can offer to save and fill this password.
  return `<div class="pcm-backdrop"><div class="pcm" role="dialog" aria-modal="true" aria-label="${title}" data-testid="password-modal">
    <form class="password-form" data-password-form method="post" action="">
    <div class="dlg-head"><h2>${title}</h2><button type="button" class="ghost" data-act="password-cancel" aria-label="Close">${icon('x')}</button></div>
    <div class="dlg-body"><label class="visually-hidden">Project file<input type="text" name="username" autocomplete="username" value="Benchdog Works project file" readonly tabindex="-1"></label>${body}${passwordError ? `<div class="errors" data-testid="password-error">${esc(passwordError)}</div>` : ''}</div>
    <div class="dlg-foot"><button type="button" class="ghost" data-act="password-cancel" data-testid="password-cancel">Cancel</button>
    <button type="submit" data-act="password-confirm" data-testid="password-confirm">${setting ? 'Encrypt and continue' : 'Open'}</button></div>
    </form>
  </div></div>`;
}

function importModalHtml(): string {
  if (!pendingImport) return '';
  return `<div class="pcm-backdrop"><div class="pcm" role="dialog" aria-modal="true" aria-label="Replace the project in this browser?" data-testid="project-import-modal">
    <div class="dlg-head"><h2>Replace the project in this browser?</h2></div>
    <div class="dlg-body"><p>The current project's answers, copy, and edits will be replaced. This cannot be undone.</p></div>
    <div class="dlg-foot"><button type="button" class="ghost" data-act="project-import-cancel" data-testid="project-import-cancel">Cancel</button>
    <button type="button" data-act="project-import-replace" data-testid="project-import-replace">Replace</button></div>
  </div></div>`;
}

function resetModalHtml(): string {
  if (!resetConfirm) return '';
  return `<div class="pcm-backdrop"><div class="pcm" role="dialog" aria-modal="true" aria-label="Start a new site?" data-testid="reset-modal">
    <div class="dlg-head"><h2>Start a new site?</h2></div>
    <div class="dlg-body"><p>Delete all answers, pages and images in this browser? This cannot be undone. Download the project file first if you want to keep this site.</p></div>
    <div class="dlg-foot"><button type="button" class="ghost" data-act="reset-cancel" data-testid="reset-cancel">Cancel</button>
    <button type="button" class="danger solid" data-act="reset-confirm" data-testid="reset-confirm">Delete and start new</button></div>
  </div></div>`;
}

function confirmModalHtml(): string {
  if (!pendingConfirm) return '';
  const req = pendingConfirm;
  return `<div class="pcm-backdrop" data-confirm-backdrop><div class="pcm" role="dialog" aria-modal="true" aria-label="${esc(req.title)}" data-testid="confirm-modal">
    <div class="dlg-head"><h2>${esc(req.title)}</h2><button type="button" class="ghost" data-act="confirm-cancel" aria-label="Close">${icon('x')}</button></div>
    <div class="dlg-body"><p>${esc(req.body)}</p></div>
    <div class="dlg-foot"><button type="button" class="ghost" data-act="confirm-cancel" data-testid="confirm-cancel">Cancel</button>
    <button type="button"${req.danger ? ' class="danger solid"' : ''} data-act="confirm-ok" data-testid="confirm-ok">${esc(req.actionLabel)}</button></div>
  </div></div>`;
}

/** Save a picked working draft mode and collapse the card. Switching away
 *  disconnects the other connected mode. On a hosted page, picking
 *  Copypasta is only the fallback for a kept Nerd choice, so it closes
 *  without overwriting that choice. */
function saveDraftMode(mode: DraftMode): void {
  if (nerdHeldBack() && mode === 'paste') {
    draftCardOpen = false;
    expandedDraftMode = null;
    connectError = '';
    connectErrorMode = null;
    renderControls();
    app.querySelector<HTMLElement>('[data-testid=draft-change]')?.focus();
    return;
  }
  if (mode !== selectedDraftMode(project)) clearConnections(mode);
  project.settings.draftMode = mode;
  draftCardOpen = false;
  expandedDraftMode = null;
  geminiModelMenuOpen = false;
  connectError = '';
  connectErrorMode = null;
  connectModelError = false;
  countEvent(`draft-mode-${mode}`);
  persist();
  render();
  app.querySelector<HTMLElement>('[data-testid=draft-change]')?.focus();
}

/** A connected mode finished setup: it becomes the selected radio, and
 *  its connected controls stay expanded above the now-available steps. */
function finishConnect(mode: 'api' | 'local'): void {
  clearConnections(mode);
  project.settings.draftMode = mode;
  draftCardOpen = true;
  expandedDraftMode = mode;
  connectError = '';
  connectErrorMode = null;
  connectModelError = false;
  countEvent(`draft-mode-${mode}`);
  persist();
  render();
}

const aiFailureKind: Record<string, string> = {};
function aiFailureBlock(d: PageDraft): string {
  const msg = aiFailure[d.id];
  if (!msg) return '';
  const modelGone = effectiveMode() === 'api' && aiFailureKind[d.id] === 'model'
    && resolveGeminiModel(geminiModelStore.get()).id !== RECOMMENDED_GEMINI_MODEL.id;
  return `<div class="errors" data-testid="ai-failure"><strong>That draft did not happen.</strong>
    <p>${esc(msg)}</p>
    <p>Nothing is lost. Your answers and page are as they were.</p>
    <div class="row">${modelGone ? `<button type="button" class="ghost small" data-act="gemini-use-recommended" data-testid="gemini-use-recommended">Use ${esc(RECOMMENDED_GEMINI_MODEL.name)}</button>` : ''}
    <button type="button" class="ghost small" data-act="fallback-paste" data-testid="fallback-paste">Use Copypasta mode instead</button></div></div>`;
}

/** Connected drafting step: one button, same prompt, same checker. */
function aiDraftStep(d: PageDraft, mode: DraftMode): string {
  const missing = missingLabels(d);
  const busy = aiBusyId === d.id;
  const res = results[d.id];
  const verb = d.content ? 'Revise the draft' : 'Draft this page';
  return `<section class="step" id="revise">
    <h2><span class="num">2</span> ${verb}</h2>
    <p>${d.content
      ? 'Hand edits stay. Conflicts are yours to choose.'
      : 'Open questions, if any, appear below.'}</p>
    ${missing.length && !d.content ? `<div class="notice">Answer the questions above first.</div>` : ''}
    <div class="row"><button type="button" data-act="ai-draft" data-testid="ai-draft"${busy || (missing.length && !d.content) ? ' disabled' : ''}>${busy ? 'Drafting…' : verb}</button>
    ${busy ? '<span aria-live="polite">Working. <span data-ai-elapsed>0:00</span> so far. A local model can take a few minutes.</span>' : ''}</div>
    ${aiFailureBlock(d)}
    ${res ? resultBlock(res) : ''}
    ${conflictsBlock(d)}
    ${d.content ? aiNotes(d) : ''}
  </section>`;
}

/** Animal step: the answers (or pasted writing) become the page by
 *  rule, no AI. Updating merges against hand edits like a revise. */
function animalStep(d: PageDraft): string {
  const res = results[d.id];
  if (d.startPath === 'paste') {
    const changed = (d.sourceText ?? '').trim() && (d.sourceText ?? '') !== (d.acceptedSourceText ?? '');
    return `<section class="step" id="animal-make">
    <h2><span class="num">2</span> ${d.content ? 'Update the page' : 'Make the page'}</h2>
    <p>Your words, split into blocks. Headings, lists, and Markdown are honored, never required. No AI. Review and edit in the preview.</p>
    <div class="row"><button type="button" data-act="source-split" data-testid="source-split"${fromSource(d) && (!d.content || changed) ? '' : ' disabled'}>${d.content ? 'Update page from my writing' : 'Make page from my writing'}</button></div>
    ${res ? resultBlock(res) : ''}
    ${conflictsBlock(d)}
  </section>`;
  }
  const missing = missingLabels(d);
  const changed = changedAnswers(d, project).length > 0;
  return `<section class="step" id="animal-make">
    <h2><span class="num">2</span> ${d.content ? 'Update the page' : 'Make the page'}</h2>
    <p>Your answers become the page: headline, sections, and image places, in your words. No AI. Headings, lists, and Markdown inside an answer are honored, never required. Review and edit in the preview.</p>
    ${missing.length && !d.content ? '<div class="notice">Answer the questions above first.</div>' : ''}
    <div class="row"><button type="button" data-act="animal-make" data-testid="animal-make"${(missing.length && !d.content) || (d.content && !changed) ? ' disabled' : ''}>${d.content ? 'Update page from my answers' : 'Make page from my answers'}</button></div>
    ${res ? resultBlock(res) : ''}
    ${conflictsBlock(d)}
  </section>`;
}

function buildPanel(d: PageDraft): string {
  if (methodGate()) return draftModeCard();
  const chosen = effectiveMode();
  if (chosen === 'manual') return `${draftModeCard()}${questionsSection(d, 1)}<div data-slot="animal-step">${animalStep(d)}</div>`;
  const missing = missingLabels(d);
  const res = results[d.id];
  if (chosen === 'api' || chosen === 'local') {
    return `
  ${draftModeCard()}
  ${questionsSection(d, 1)}
  <div data-slot="ai-draft">${aiDraftStep(d, chosen)}</div>
`;
  }
  return `
  ${draftModeCard()}
  ${questionsSection(d, 1)}

  ${d.content ? reviseStep(d) : `<section class="step">
    <h2><span class="num">2</span> Copy prompt</h2>
    <p>Paste into your favorite chat AI.</p>
    <div data-slot="prompt">${promptBlock(d, missing)}</div>
  </section>`}

  <section class="step">
    <h2><span class="num">3</span> Paste reply</h2>
    <p>${d.content
      ? 'Paste the whole reply. Hand edits stay; conflicts are yours to choose.'
      : 'Paste the whole reply.'}</p>
    ${d.content && d.manualEdits && !d.editedFields ? '<div class="notice">Older hand edits are not tracked. A new reply may replace them; you will be asked first.</div>' : ''}
    <textarea data-reply="${d.id}" rows="5" placeholder="Paste reply…" data-testid="reply">${esc(d.rawReply ?? '')}</textarea>
    <p class="reply-hint" data-testid="reply-hint" hidden>Not a draft reply yet. Paste the whole reply.</p>
    ${res ? resultBlock(res) : ''}
    ${conflictsBlock(d)}
    ${d.content ? aiNotes(d) : ''}
  </section>
`;
}

/** In a connected mode every Revise button drafts directly; in Copypasta
 *  mode it can only take you to the copy-the-prompt step, and says so. */
function reviseButton(cls: string, testid = ''): string {
  const mode = effectiveMode();
  if (mode === 'manual') {
    const d = current();
    const paste = d?.startPath === 'paste';
    return `<button type="button" class="${cls}" data-act="${paste ? 'source-split' : 'animal-make'}"${testid ? ` data-testid="${testid}"` : ''}>Update page from my ${paste ? 'writing' : 'answers'}</button>`;
  }
  const connected = (mode === 'api' || mode === 'local') && aiConnected(mode);
  const act = connected ? 'ai-draft' : 'goto-revise';
  const label = connected ? 'Revise the draft' : 'Go to Revise the draft';
  return `<button type="button" class="${cls}" data-act="${act}"${testid ? ` data-testid="${testid}"` : ''}>${label}</button>`;
}

/** Shown when answers changed after the page was written. */
function staleNotice(d: PageDraft, withButton = false): string {
  if (!d.content) return '';
  const n = changedAnswers(d, project).length;
  if (!n) return '';
  return `<div class="notice stale" data-testid="stale">Answers changed. ${withButton ? reviseButton('small') : effectiveMode() === 'manual' ? 'Use <em>Update page</em> below.' : 'Use <em>Revise</em> below.'}</div>`;
}

function reviseStep(d: PageDraft): string {
  return `<section class="step" id="revise">
    <h2><span class="num">2</span> Revise the draft</h2>
    <p>Copy into any chat AI. Hand edits stay unless you say otherwise.</p>
    ${promptPreview(buildRevisePrompt(d, project), 'revise-prompt', 'copy-revise', 'revise-prompt')}
  </section>`;
}

const showVal = (path: string, v: unknown) => { const s = displayValue(path, v); return s ? esc(s) : '<em>(empty)</em>'; };

function conflictsBlock(d: PageDraft): string {
  const cs = d.conflicts ?? [];
  if (!cs.length) return '';
  const manual = effectiveMode() === 'manual';
  const who = manual ? (d.startPath === 'paste' ? 'Your writing' : 'Your answers') : 'AI';
  const whose = manual ? (d.startPath === 'paste' ? 'From your writing' : 'From your answers') : "AI's";
  return `<div class="conflicts" data-testid="conflicts">
    <strong>${who} changed ${cs.length === 1 ? 'a field' : `${cs.length} fields`} you edited.</strong>
    <p>Yours is on the page. Choose per field.</p>
    <div class="row"><button type="button" class="small" data-act="keep-all" data-testid="keep-all">Keep all mine</button>
      <button type="button" class="ghost small" data-act="take-all" data-testid="take-all">Use all ${manual ? `from your ${d.startPath === 'paste' ? 'writing' : 'answers'}` : "of the AI's"}</button></div>
    <ol>${cs.map((c, i) => `<li data-testid="conflict-${i}"><div class="clabel">${esc(c.label)}</div>
      <div class="cvals"><div><span>Yours</span><p>${showVal(c.path, c.mine)}</p></div><div><span>${whose}</span><p>${showVal(c.path, c.ai)}</p></div></div>
      <div class="row"><button type="button" class="small" data-conflict-keep="${i}">Keep mine</button>
        <button type="button" class="ghost small" data-conflict-take="${i}">Use ${manual ? 'that' : "AI's"}</button></div></li>`).join('')}</ol></div>`;
}

/** Compact prompt in the subbar when changed answers leave the page out of date. */
function reviseBar(d: PageDraft): string {
  const stale = changedAnswers(d, project).length > 0;
  return `<div class="revise-bar${stale ? ' stale' : ''}">${stale ? 'Answers changed.' : effectiveMode() === 'manual' ? 'Your answers, placed by rule. Hand edits stay.' : 'Rework this page? Hand edits stay.'}
    ${reviseButton('small ghost', 'goto-revise')}</div>`;
}

function promptBlock(d: PageDraft, missing: string[]): string {
  if (missing.length) {
    return `<div class="notice">Answer the questions above first.</div>`;
  }
  return promptPreview(buildPrompt(d, project), 'prompt', 'copy');
}

/** The prompt as a faded, clipped preview: Copy bottom-left, Show more
 *  bottom-right expands to the full read-only text. The textarea always holds
 *  the whole prompt, so Copy and live answer edits work in either state. */
function promptPreview(text: string, testid: string, copyTestid: string, id = ''): string {
  return `<div class="prompt-box" data-prompt-box>
    <textarea readonly class="prompt" data-testid="${testid}"${id ? ` id="${id}"` : ''} aria-label="Prompt to copy into your AI">${esc(text)}</textarea>
    <div class="prompt-bar">
      <button type="button" data-act="copy" data-testid="${copyTestid}">Copy</button>
      <span class="copied" aria-live="polite"></span>
      <button type="button" class="prompt-more" data-act="toggle-prompt" data-testid="${testid}-more" aria-expanded="false">Show more <span class="chev" aria-hidden="true"></span></button>
    </div>
  </div>`;
}

function resultBlock(r: CheckResult): string {
  const head = r.kept
    ? '<div class="notice" data-testid="kept">Kept your manual edits. The new reply was not applied.</div>'
    : r.errors.length
      ? `<div class="errors" data-testid="errors"><strong>The reply needs fixing:</strong><ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`
      : r.merged !== undefined
        ? `<div class="ok" data-testid="ok">Page updated.${r.merged ? ` Kept ${r.merged === 1 ? 'the field' : `all ${r.merged} fields`} you edited by hand.` : ''}</div>`
        : '<div class="ok" data-testid="ok">Looks good. The draft is on the page.</div>';
  return `${head}
  ${r.warnings.length ? `<div class="warnings"><strong>Heads up:</strong><ul>${r.warnings.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}`;
}

/** Assumptions and open questions, collapsed at the bottom of Build.
 *  A warning badge marks them until the user opens the accordion once; applying
 *  a new reply (build or revise) brings the badge back. */
function aiNotes(d: PageDraft): string {
  const c = d.content!;
  const total = c.assumptions.length + c.openQuestions.length;
  if (!total) return '';
  const list = (title: string, xs: string[]) => xs.length ? `<div class="notes"><strong>${title}</strong><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const badge = d.notesReviewed ? '' : `<span class="notes-badge" data-testid="ai-notes-badge" aria-hidden="true">${icon('triangleAlert')}</span><span class="visually-hidden">, not reviewed yet</span>`;
  return `<details class="ai-notes" data-testid="ai-notes" data-notes-for="${d.id}">
    <summary>${badge}<span>AI assumptions and open questions</span><span class="ai-notes-count">${total}</span><span class="chev" aria-hidden="true"></span></summary>
    ${list('The AI assumed (check these before publishing):', c.assumptions)}
    ${list('Open questions to consider:', c.openQuestions)}
  </details>`;
}

// ---------- the preview ----------
function previewPanel(d: PageDraft): string {
  return `<div class="preview-shell"><iframe class="preview ${previewMode}" title="Page preview (editable)" data-testid="preview" srcdoc="${esc(previewHtml(d))}"></iframe></div>`;
}

/** The site just started (first answer, pasted writing, kind of work):
 *  the gallery gives way to the real preview at once, swapping only the
 *  stage so the typist keeps their place in the left panel. */
function startRealPreview(): void {
  // The answer that started the site is already saved by now, so check
  // the stage itself rather than siteNotStarted.
  if ((themeGalleryDismissed && !themeGalleryOpen) || !app.querySelector('[data-testid=theme-gallery-empty], iframe[data-sample]')) return;
  themeGalleryDismissed = true;
  themeGalleryOpen = false;
  themeGalleryPick = null;
  const stage = app.querySelector<HTMLElement>('.stage');
  const d = current();
  if (!stage || !d) return;
  stage.innerHTML = previewPanel(d);
  const frame = stage.querySelector<HTMLIFrameElement>('iframe.preview');
  if (frame) {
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

function previewHtml(d: PageDraft): string {
  const byDraft: Record<string, string> = {};
  for (const p of project.pages) {
    for (const im of p.content?.images ?? []) {
      const k = `${p.id}/${im.id}`;
      if (images[k]) byDraft[`${p.content!.slug}/${im.id}`] = objectUrl(k);
    }
    if (images[`${p.id}/card`] && p.content?.pageType === 'caseStudy') {
      byDraft[`${p.content.slug}/card`] = objectUrl(`${p.id}/card`);
    }
    for (const b of p.content?.files ?? []) {
      const k = `${p.id}/${b.id}`;
      if (images[k]) byDraft[`${p.content!.slug}/${b.id}`] = objectUrl(k);
    }
    for (const b of p.content?.videos ?? []) {
      const k = `${p.id}/${b.id}-cover`;
      if (images[k]) byDraft[`${p.content!.slug}/${b.id}-cover`] = objectUrl(k);
    }
  }
  const page = previewPage(d);
  return renderPage(project, page, imagesBySlug(), { inlineCss: true, editable: true, imageUrl: (k) => byDraft[k] });
}

function fitPreview(): void {
  const stage = app.querySelector<HTMLElement>('.stage');
  const frame = stage?.querySelector<HTMLIFrameElement>('iframe.preview');
  if (!stage || !frame) return;
  // Fill the stage below the subbar; the stage scrolls if the window is very short.
  const room = Math.max(MIN_PREVIEW_H, stage.clientHeight);
  if (previewMode === 'phone') {
    frame.style.cssText = `width:${PHONE_W}px;height:${room}px;margin:0 auto;transform:none`;
    return;
  }
  // At least desktop width (scaled down to fit); wider when the drawer is closed on a big screen.
  // The stage padding is only the drawer offset, so subtract it from the usable width.
  const available = Math.max(0, stage.clientWidth - parseFloat(getComputedStyle(stage).paddingLeft));
  const w = Math.max(DESKTOP_W, available);
  const s = available / w;
  // Negative margins collapse the unscaled layout box to the scaled visual size,
  // so the stage does not gain blank scroll space around the preview.
  frame.style.cssText = `width:${w}px;height:${room / s}px;margin:0 ${available - w}px ${room - room / s}px 0;transform:scale(${s});transform-origin:top left`;
}
window.addEventListener('resize', fitPreview);
window.visualViewport?.addEventListener('resize', fitPreview);

let reloadTimer: number | undefined;
/** Redraw the preview from the saved page, keeping the scroll position. */
function reloadPreview(): void {
  // An immediate redraw supersedes a pending debounced one. Letting the
  // timer fire anyway replaced the preview document a second time, which
  // could land mid-click and eat the click (panel never opened).
  window.clearTimeout(reloadTimer);
  reloadTimer = undefined;
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  const d = current();
  if (!frame || !d) return;
  // A page still loading reports scroll 0, so only trust the one the user has been scrolling.
  if (frame.dataset.sample !== undefined && themeGalleryPick) { frame.srcdoc = sampleHtml(themeGalleryPick); return; }
  if (frame.contentDocument === wiredPreview) previewScroll = frame.contentWindow?.scrollY ?? previewScroll;
  frame.srcdoc = previewHtml(d);
}
/** Redraw soon, so typing in a panel field does not redraw the page on every key. */
function reloadPreviewSoon(): void {
  window.clearTimeout(reloadTimer);
  reloadTimer = window.setTimeout(reloadPreview, 250);
}

const SINGLE_LINE = new Set(['title', 'subtitle', 'heading', 'card-title', 'card-text', 'owner-name', 'site-name', 'work-heading', 'nav-label', 'caption', 'file-caption', 'video-caption']);
/** Fields whose text may carry bold, italic, link, and color marks. */
const FORMAT_FIELDS = new Set(['body', 'title', 'subtitle', 'heading']);
const SITE_FIELDS = new Set(['owner-name', 'site-name', 'work-heading']);

let wiredPreview: Document | null = null;

/** Make the preview iframe editable and send its edits into the page data. */
function wirePreview(frame: HTMLIFrameElement): void {
  const d = current();
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!d || !doc || !win) return;
  // An unedited page still has editable header fields (title, subtitle) on its transient
  // page, and its insert zone; only a missing draft or document stops the wiring.
  // about:blank has no fields yet. External CSS can leave readyState "loading" after the fields exist.
  if (!doc.querySelector('[data-pc-field]')) return;
  const already = doc === wiredPreview;
  wiredPreview = doc;
  markPanelTarget();
  // Say plainly what un-editing will do on this field: restore the AI's
  // original wording now, or only release it to the next revise.
  doc.querySelectorAll<HTMLElement>('[data-pc-release]').forEach((b) => {
    const target = project.pages.find((p) => p.id === b.dataset.pcReleaseDraft);
    const restore = !!target && !!b.dataset.pcRelease && canRestore(target, b.dataset.pcRelease);
    const label = restore
      ? 'Un-edit: restore the AI wording and let AI revise this again'
      : 'Un-edit: let AI revise this again (no AI original kept for this field)';
    b.title = label;
    b.setAttribute('aria-label', label);
  });

  doc.querySelectorAll<HTMLElement>('[data-pc-field]').forEach((el) => {
    try { el.contentEditable = 'plaintext-only'; } catch { /* older Firefox */ }
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.spellcheck = true;
  });
  if (already) return;
  if (previewScroll) win.scrollTo(0, previewScroll);
  if (previewRefocus) { doc.querySelector<HTMLElement>(previewRefocus)?.focus(); previewRefocus = ''; }

  const field = (t: EventTarget | null) => {
    const node = t as Node | null;
    const el = node?.nodeType === Node.ELEMENT_NODE ? node as Element : node?.parentElement;
    return el?.closest('[data-pc-field]') as HTMLElement | null;
  };
  const content = () => current()!.content!;
  /** The page (and its draft) a preview field edits. A card's fields belong to its case study; the rest belong to the page in view. On an unedited page the transient page stands in for reading; a real edit creates the content first (see apply). */
  const pageOfField = (el: HTMLElement): { page: PortfolioPageV1; draft: PageDraft } | null => {
    if (el.dataset.pcField === 'nav-label') {
      const target = project.pages.find((p) => p.pageType === el.dataset.pcNavType && p.content?.slug === el.dataset.pcNavSlug);
      return target?.content ? { page: target.content, draft: target } : null;
    }
    const slug = el.closest('[data-pc-card]')?.getAttribute('data-pc-card');
    if (slug) {
      const target = cardDraft(slug);
      return target?.content ? { page: target.content, draft: target } : null;
    }
    const d = current();
    return d ? { page: previewPage(d), draft: d } : null;
  };
  const readText = (el: HTMLElement) => {
    // Single-line fields read textContent, not innerText: innerText returns
    // the rendered case, so an uppercase-styled label would store shouting.
    if (SINGLE_LINE.has(el.dataset.pcField!)) return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    return (el.innerText ?? el.textContent ?? '').replace(/\r\n?/g, '\n');
  };
  const stored = (el: HTMLElement): string => {
    if (SITE_FIELDS.has(el.dataset.pcField!)) {
      const text = resolveSiteText(project);
      return el.dataset.pcField === 'owner-name' ? text.ownerName
        : el.dataset.pcField === 'site-name' ? text.siteName : text.workHeading;
    }
    const target = pageOfField(el);
    if (!target) return '';
    const c = target.page;
    const i = Number(el.dataset.pcSection);
    switch (el.dataset.pcField) {
      case 'nav-label': return c.navLabel;
      case 'caption': return c.images[Number(el.dataset.pcImage)]?.caption ?? '';
      case 'file-caption': return c.files?.[Number(el.dataset.pcFile)]?.caption ?? '';
      case 'video-caption': return c.videos?.[Number(el.dataset.pcVideo)]?.caption ?? '';
      case 'card-title': return c.title;
      case 'card-text': return c.metaDescription;
      case 'title': return c.title;
      case 'subtitle': return c.subtitle ?? '';
      case 'heading': return c.sections[i]?.heading ?? '';
      case 'body': return c.sections[i]?.body ?? '';
      default: return '';
    }
  };
  const apply = (el: HTMLElement, v: string): void => {
    if (SITE_FIELDS.has(el.dataset.pcField!)) {
      // Site-wide words live in settings as overrides. Empty, or the derived
      // word itself, clears the override. Answers are never touched, so no
      // revise notice can follow from editing a name in the preview.
      const key = el.dataset.pcField === 'owner-name' ? 'ownerName'
        : el.dataset.pcField === 'site-name' ? 'siteName' : 'workHeading';
      const derived = derivedSiteText(project)[key];
      const value = v.replace(/\s+/g, ' ').trim();
      if (!value || value === derived) delete project.settings[key];
      else project.settings[key] = value;
      persist();
      const shown = resolveSiteText(project);
      const foot = doc.querySelector('[data-pc-owner-name]');
      if (foot) foot.textContent = `\u00a9 ${shown.ownerName}`;
      const menu = doc.querySelector('[data-pc-work-menu]');
      if (menu) menu.textContent = shown.workHeading;
      return;
    }
    const target = pageOfField(el);
    if (!target) return;
    // Typing in the header of an unedited page creates the page first, under its name.
    const c = target.draft.content ?? ensureContent(target.draft);
    const i = Number(el.dataset.pcSection);
    let res: EditResult;
    switch (el.dataset.pcField) {
      case 'nav-label': res = setPageField(c, 'navLabel', v); break;
      case 'caption': res = setImageField(c, Number(el.dataset.pcImage), 'caption', v); break;
      case 'file-caption': res = setMediaCaption(c, 'file', Number(el.dataset.pcFile), v); break;
      case 'video-caption': res = setMediaCaption(c, 'video', Number(el.dataset.pcVideo), v); break;
      case 'card-title': res = setPageField(c, 'title', v, { takenSlugs: takenSlugs() }); break;
      case 'card-text': res = setPageField(c, 'metaDescription', v); break;
      case 'title': res = setPageField(c, 'title', v, { takenSlugs: takenSlugs() }); break;
      case 'subtitle': res = setPageField(c, 'subtitle', v); break;
      case 'heading': res = setSectionField(c, i, 'heading', v); break;
      case 'body': res = setSectionField(c, i, 'body', v); break;
      default: return;
    }
    if (!res.error) {
      commitContent(res.page, target.draft);
      // Keep the image panel's caption field in step when it is open.
      if (el.dataset.pcField === 'caption') {
        const input = document.querySelector<HTMLInputElement>('[data-testid="panel-caption"]');
        if (input && document.activeElement !== input) input.value = v.trim();
      }
    }
  };

  doc.addEventListener('focusin', (e) => {
    const el = field(e.target);
    if (!el || !FORMAT_FIELDS.has(el.dataset.pcField!) || el.dataset.editing) return;
    // Show the Markdown source while editing so bold, lists and links survive.
    // A header line with no marks yet keeps the words as shown (the headline
    // or subtitle may be derived from other fields).
    el.dataset.editing = '1';
    el.classList.add('pc-editing');
    const src = stored(el);
    el.textContent = el.dataset.pcField === 'body' || /[*{[]/.test(src) ? src : (el.textContent ?? src);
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
  // Leaving a field renders its marks again. The format toolbar is the one
  // exception: focus moving into its link/color input must keep the source
  // text (and the selection offsets into it) exactly as they are, or a
  // second color in the same block would aim past the rendered words.
  const finishField = (el: HTMLElement) => {
    if (FORMAT_FIELDS.has(el.dataset.pcField!)) {
      el.classList.remove('pc-editing');
      delete el.dataset.editing;
      if (el.dataset.pcField === 'body') el.innerHTML = markdownToHtml(stored(el));
      else if (el.dataset.pcField === 'heading') el.innerHTML = inline(stored(el));
      else {
        const target = pageOfField(el);
        const names = resolveSiteText(project);
        const parts = target ? headingParts(target.page, [names.siteName, names.ownerName]) : null;
        el.innerHTML = inline(el.dataset.pcField === 'title' ? (parts?.headline ?? stored(el)) : (parts?.subtitle ?? stored(el)));
      }
    } else el.textContent = stored(el);
  };
  doc.addEventListener('focusout', (e) => {
    const el = field(e.target);
    if (!el) return;
    const next = e.relatedTarget as Element | null;
    if (next?.closest('.pc-format-bar')) return;
    finishField(el);
  });
  // Floating B / I / Link toolbar for selected body text. It edits the
  // Markdown source in place, so the saved page keeps ordinary Markdown.
  const formatBar = doc.createElement('div');
  formatBar.className = 'pc-format-bar';
  formatBar.dataset.testid = 'format-bar';
  formatBar.hidden = true;
  formatBar.innerHTML = `
    <button type="button" data-format="bold" data-testid="format-bold" aria-label="Bold" title="Bold">${icon('bold')}</button>
    <button type="button" data-format="italic" data-testid="format-italic" aria-label="Italic" title="Italic">${icon('italic')}</button>
    <button type="button" data-format="link" data-testid="format-link" aria-label="Link" title="Link">${icon('link')}</button>
    <button type="button" data-format="color" data-testid="format-color" aria-label="Text color" title="Text color"><span class="pc-format-swatch" data-testid="format-swatch"></span></button>
    <span class="pc-format-link" hidden>
      <input type="text" inputmode="url" data-testid="format-url" placeholder="https:// or mailto:" aria-label="Link address">
      <button type="button" data-format-apply data-testid="format-apply">Apply</button>
      <span class="pc-format-error" data-testid="format-error" role="alert" hidden>Not a valid link. Try https://example.com or mailto:name@example.com.</span>
    </span>
    <span class="pc-format-color" hidden>
      <input type="text" data-testid="format-color-value" placeholder="#b02a37 or rgb(176, 42, 55)" aria-label="Text color value">
      <button type="button" data-format-color-apply data-testid="format-color-apply">Apply</button>
      <span class="pc-format-error" data-testid="format-color-error" role="alert" hidden>Not a valid color. Try ee0000, #b02a37, rgb(176, 42, 55), or rgba(176, 42, 55, 0.8). Leave empty to remove color.</span>
    </span>
    <button type="button" data-format-close data-testid="format-close" aria-label="Close formatting" title="Close">${icon('x')}</button>`;
  doc.body.append(formatBar);
  const linkBox = formatBar.querySelector<HTMLElement>('.pc-format-link')!;
  const linkInput = formatBar.querySelector<HTMLInputElement>('[data-testid="format-url"]')!;
  const linkError = formatBar.querySelector<HTMLElement>('[data-testid="format-error"]')!;
  const colorBox = formatBar.querySelector<HTMLElement>('.pc-format-color')!;
  const colorInput = formatBar.querySelector<HTMLInputElement>('[data-testid="format-color-value"]')!;
  const colorError = formatBar.querySelector<HTMLElement>('[data-testid="format-color-error"]')!;
  const swatch = formatBar.querySelector<HTMLElement>('[data-testid="format-swatch"]')!;
  let formatTarget: { el: HTMLElement; start: number; end: number } | null = null;
  const hideFormatBar = () => {
    formatBar.hidden = true;
    linkBox.hidden = true;
    linkError.hidden = true;
    linkInput.value = '';
    colorBox.hidden = true;
    colorError.hidden = true;
    colorInput.value = '';
  };
  // Dismissing by hand (close button, Escape) returns focus to the words.
  // Clicking away finishes the field instead, since focus is going
  // somewhere else and its blur into the toolbar skipped the rendering.
  const dismissFormatBar = (refocus: boolean) => {
    const el = formatTarget?.el;
    hideFormatBar();
    if (!el) return;
    if (refocus) el.focus();
    else if (el.dataset.editing) finishField(el);
  };
  const selectionOffsets = (el: HTMLElement, range: Range): { start: number; end: number } => {
    const before = range.cloneRange();
    before.selectNodeContents(el);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { start, end: start + range.toString().length };
  };
  const showFormatBar = () => {
    if (!linkBox.hidden || !colorBox.hidden) return;
    const sel = win.getSelection();
    if (!sel || sel.rangeCount !== 1 || sel.isCollapsed) { hideFormatBar(); return; }
    const range = sel.getRangeAt(0);
    const el = field(range.commonAncestorContainer);
    if (!el || !FORMAT_FIELDS.has(el.dataset.pcField!) || !el.dataset.editing || !el.contains(range.startContainer) || !el.contains(range.endContainer)) {
      hideFormatBar();
      return;
    }
    const offsets = selectionOffsets(el, range);
    if (offsets.start === offsets.end) { hideFormatBar(); return; }
    formatTarget = { el, ...offsets };
    swatch.style.background = selectionColor(el.textContent ?? '', offsets.start, offsets.end)
      || win.getComputedStyle(el).color;
    const rect = range.getBoundingClientRect();
    formatBar.hidden = false;
    const barRect = formatBar.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - barRect.width / 2, win.innerWidth - barRect.width - 8));
    const top = rect.top > barRect.height + 12 ? rect.top - barRect.height - 8 : rect.bottom + 8;
    formatBar.style.left = `${left}px`;
    formatBar.style.top = `${Math.max(8, top)}px`;
  };
  const applyFormat = (kind: InlineFormat, url = '') => {
    if (!formatTarget) return;
    const { el, start, end } = formatTarget;
    const src = el.textContent ?? '';
    const alreadyLinked = src.slice(0, start).endsWith('[') && src.slice(end).startsWith('](');
    if (kind === 'link' && !alreadyLinked && !normalizeUrl(url)) {
      linkError.hidden = false;
      linkInput.focus();
      linkInput.select();
      return;
    }
    if (kind === 'color' && url.trim() && !normalizeColor(url)) {
      colorError.hidden = false;
      colorInput.focus();
      colorInput.select();
      return;
    }
    linkError.hidden = true;
    colorError.hidden = true;
    const result = formatSelection(el.textContent ?? '', start, end, kind, url);
    if (result.text !== (el.textContent ?? '')) {
      el.textContent = result.text;
      apply(el, result.text);
    }
    el.focus();
    const node = el.firstChild;
    if (node) {
      const range = doc.createRange();
      range.setStart(node, result.start);
      range.setEnd(node, result.end);
      const sel = win.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    formatTarget = { el, start: result.start, end: result.end };
    hideFormatBar();
    showFormatBar();
  };
  formatBar.addEventListener('mousedown', (e) => {
    if ((e.target as Element).closest('button')) e.preventDefault();
  });
  formatBar.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-format-close]')) { dismissFormatBar(true); return; }
    const button = (e.target as Element).closest<HTMLElement>('[data-format]');
    if (button) {
      const kind = button.dataset.format as InlineFormat;
      if (kind === 'link') {
        colorBox.hidden = true;
        linkBox.hidden = false;
        linkInput.focus();
        linkInput.select();
      } else if (kind === 'color') {
        linkBox.hidden = true;
        colorBox.hidden = false;
        if (formatTarget) colorInput.value = selectionColor(formatTarget.el.textContent ?? '', formatTarget.start, formatTarget.end);
        colorInput.focus();
        colorInput.select();
      } else applyFormat(kind);
      return;
    }
    if ((e.target as Element).closest('[data-format-apply]')) applyFormat('link', linkInput.value);
    if ((e.target as Element).closest('[data-format-color-apply]')) applyFormat('color', colorInput.value);
  });
  linkInput.addEventListener('input', () => { linkError.hidden = true; });
  colorInput.addEventListener('input', () => { colorError.hidden = true; });
  colorInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyFormat('color', colorInput.value); }
    if (e.key === 'Escape') { e.preventDefault(); hideFormatBar(); formatTarget?.el.focus(); }
  });
  linkInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyFormat('link', linkInput.value); }
    if (e.key === 'Escape') { e.preventDefault(); hideFormatBar(); formatTarget?.el.focus(); }
  });
  doc.addEventListener('selectionchange', showFormatBar);
  win.addEventListener('scroll', showFormatBar, true);
  win.addEventListener('resize', showFormatBar);
  // The toolbar always dismisses: Escape, its close button, or a click
  // anywhere outside it. A click back into the same field only closes the
  // link/color box; the fresh selection reopens the bar.
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || formatBar.hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    dismissFormatBar(true);
  });
  doc.addEventListener('pointerdown', (e) => {
    if (formatBar.hidden) return;
    const target = e.target as Element;
    if (target.closest('.pc-format-bar')) return;
    if (formatTarget && formatTarget.el.contains(target)) { hideFormatBar(); return; }
    dismissFormatBar(false);
  });

  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closeInsertMenus(doc)) { e.preventDefault(); return; }
    if (e.key === 'Escape' && panel.onEscape()) return;
    // Escape in the preview (outside a text being edited) closes the drawer too.
    if (e.key === 'Escape' && drawerOpen && !field(e.target)) { e.preventDefault(); setDrawer(false, true); return; }
    const self = e.target as HTMLElement;
    // While a field inside a block is being edited, keys belong to the
    // text, even when focus sits on the block wrapper around it.
    const editing = field(doc.activeElement)
      ?? field(doc.getSelection()?.anchorNode ?? null);
    if (editing && self.closest('[data-pc-block]')?.contains(editing)) {
      const el = editing;
      if (SINGLE_LINE.has(el.dataset.pcField!) && e.key === 'Enter') { e.preventDefault(); el.blur(); }
      return;
    }
    if (e.key.startsWith('Arrow') && (self.hasAttribute('data-pc-block') || self.hasAttribute('data-pc-drag'))) {
      const blk = self.hasAttribute('data-pc-block') ? self : self.closest<HTMLElement>('[data-pc-block]');
      if (blk && arrowOnBlock(blk, e.key)) { e.preventDefault(); return; }
    }
    const urlInput = self.closest<HTMLInputElement>('[data-pc-video-url-input]');
    if (urlInput && e.key === 'Enter') {
      e.preventDefault();
      applyPreviewVideoUrl(Number(urlInput.dataset.pcVideoUrlInput), urlInput);
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && (self.hasAttribute('data-pc-empty-image') || self.hasAttribute('data-pc-empty-file'))) {
      e.preventDefault();
      browseEmpty(self.hasAttribute('data-pc-empty-image') ? 'image' : 'file',
        Number(self.dataset.pcEmptyImage ?? self.dataset.pcEmptyFile));
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && self.hasAttribute('data-pc-block')) {
      const empty = self.querySelector<HTMLElement>('[data-pc-empty-image], [data-pc-empty-file]');
      if (empty) {
        e.preventDefault();
        browseEmpty(empty.hasAttribute('data-pc-empty-image') ? 'image' : 'file',
          Number(empty.dataset.pcEmptyImage ?? empty.dataset.pcEmptyFile));
        return;
      }
      const emptyVideo = self.querySelector<HTMLInputElement>('[data-pc-video-url-input]');
      if (emptyVideo) { e.preventDefault(); emptyVideo.focus(); return; }
    }
    if ((e.key === 'Enter' || e.key === ' ') && (self.hasAttribute('data-pc-figure') || self.hasAttribute('data-pc-block') || self.hasAttribute('data-pc-card'))) {
      const hit = self.hasAttribute('data-pc-figure') ? figureOf(self)
        : self.hasAttribute('data-pc-card') ? cardOf(self) : targetOfBlock(self);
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
  type AnyRef = BlockRef | { kind: 'head'; field: HeaderField };
  const refOf = (blk: HTMLElement): AnyRef => blk.dataset.pcBlock === 'head'
    ? { kind: 'head', field: blk.dataset.pcHeadField as HeaderField }
    : blk.dataset.pcBlock === 'text'
    ? { kind: 'text', sectionIndex: Number(blk.dataset.pcSection) }
    : blk.dataset.pcBlock === 'file' ? { kind: 'file', fileIndex: Number(blk.dataset.pcFile) }
    : blk.dataset.pcBlock === 'video' ? { kind: 'video', videoIndex: Number(blk.dataset.pcVideo) }
    : { kind: 'image', imageIndex: Number(blk.dataset.pcImage) };
  const blockSel = (blk: HTMLElement) => blk.dataset.pcBlock === 'head'
    ? `[data-pc-block="head"][data-pc-head-field="${blk.dataset.pcHeadField}"]`
    : `[data-pc-block="${blk.dataset.pcBlock}"][data-pc-${blk.dataset.pcBlock === 'text' ? 'section' : blk.dataset.pcBlock}="${blk.dataset.pcSection ?? blk.dataset.pcImage ?? blk.dataset.pcFile ?? blk.dataset.pcVideo}"]`;
  /** Header item key for a preview block element, or null in the body. */
  const headerKeyOf = (blk: HTMLElement): string | null => {
    if (!blk.closest('.pc-head-row')) return null;
    const c = current()?.content;
    if (!c) return null;
    const ref = refOf(blk);
    if (ref.kind === 'head') return `field:${ref.field}`;
    const id = ref.kind === 'text' ? c.sections[ref.sectionIndex]?.id
      : ref.kind === 'image' ? c.images[ref.imageIndex]?.id
      : ref.kind === 'file' ? c.files?.[ref.fileIndex]?.id : c.videos?.[ref.videoIndex]?.id;
    return id ? `${ref.kind}:${id}` : null;
  };
  const setWidthOf = (page: PortfolioPageV1, ref: AnyRef, cols: Width): EditResult =>
    ref.kind === 'head' ? setHeaderFieldWidth(page, ref.field, cols) : setBlockWidth(page, ref, cols);
  const relayout = (res: EditResult, refocus: string) => {
    if (res.error) return;
    commitContent(res.page);
    previewRefocus = refocus;
    reloadPreview();
  };
  const figureOf = (el: Element | null): Target | null => {
    const fig = el?.closest<HTMLElement>('[data-pc-figure]');
    if (fig) return { kind: 'image', index: Number(fig.dataset.pcFigure) };
    const file = el?.closest<HTMLElement>('[data-pc-file-figure]');
    if (file) return { kind: 'file', index: Number(file.dataset.pcFileFigure) };
    const video = el?.closest<HTMLElement>('[data-pc-video-figure]');
    if (video) return { kind: 'video', index: Number(video.dataset.pcVideoFigure) };
    return null;
  };
  const cardOf = (el: Element | null): Target | null => {
    const card = el?.closest<HTMLElement>('[data-pc-card]');
    return card?.dataset.pcCard ? { kind: 'card', slug: card.dataset.pcCard } : null;
  };
  const targetOfBlock = (blk: HTMLElement): Target | null => blk.dataset.pcBlock === 'head'
    ? { kind: 'head', field: blk.dataset.pcHeadField as HeaderField }
    : blk.dataset.pcBlock === 'text'
    ? { kind: 'text', index: Number(blk.dataset.pcSection) }
    : figureOf(blk.querySelector('[data-pc-figure], [data-pc-file-figure], [data-pc-video-figure]'));
  /** Empty image/file: open its panel (source control at the top), then
   *  the same browse dialog its Add button opens. Cancelling leaves the
   *  panel open on the block. */
  const browseEmpty = (kind: 'image' | 'file', index: number): void => {
    panel.open({ kind, index });
    document.querySelector<HTMLInputElement>(
      kind === 'image' ? '[data-testid="panel-file"]' : '[data-testid="panel-download-file"]')?.click();
  };
  // Touch: the first tap on a media block must open its panel at once.
  // Hover reveals the block controls (toolbar, drag, crop, caption line),
  // and iOS Safari spends the first tap on that hover change instead of
  // firing click, so a click-only path needs a second tap (Gary, iPhone,
  // Dec 31). Act on pointerup for a short, still touch tap and swallow
  // the click that follows, so nothing runs twice. An empty image/file
  // opens its panel only: iOS blocks the programmatic picker click
  // browseEmpty makes, so the Add button at the top of the panel is the
  // tap that opens Photos/Files. Desktop clicks keep browseEmpty.
  const touchTargetOf = (target: Element): Target | null => {
    if (target.closest('[data-pc-field], input, textarea, select, .pc-crop-btn, .pc-cropper, .pc-video-play, [data-pc-video-url-input], [data-pc-video-url-apply], [data-pc-drag], [data-pc-resize], .pc-wctl'))
      return null;
    const empty = target.closest<HTMLElement>('[data-pc-empty-image], [data-pc-empty-file]');
    if (empty) return {
      kind: empty.hasAttribute('data-pc-empty-image') ? 'image' : 'file',
      index: Number(empty.dataset.pcEmptyImage ?? empty.dataset.pcEmptyFile),
    };
    return figureOf(target) ?? cardOf(target);
  };
  let touchTap: { id: number; x: number; y: number; at: number; hit: Target } | null = null;
  let touchSuppressClickUntil = 0;
  doc.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') { touchTap = null; return; }
    const hit = touchTargetOf(e.target as Element);
    touchTap = hit ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: Date.now(), hit } : null;
  });
  doc.addEventListener('pointerup', (e) => {
    const tap = touchTap;
    touchTap = null;
    if (!tap || e.pointerType !== 'touch' || e.pointerId !== tap.id) return;
    if (Date.now() - tap.at > 700 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) return;
    const hit = touchTargetOf(e.target as Element);
    if (!hit || hit.kind !== tap.hit.kind
      || (hit.kind === 'card' ? hit.slug !== (tap.hit as { slug?: string }).slug
        : (hit as { index?: number }).index !== (tap.hit as { index?: number }).index)) return;
    e.preventDefault();
    touchSuppressClickUntil = Date.now() + 700;
    closeInsertMenus(doc);
    panel.open(hit);
  });
  doc.addEventListener('pointercancel', () => { touchTap = null; });
  doc.addEventListener('click', (e) => {
    if (Date.now() < touchSuppressClickUntil && touchTargetOf(e.target as Element)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  /** Apply an address typed into an empty video block itself. Invalid
   *  addresses are refused in place; nothing changes. */
  const applyPreviewVideoUrl = async (index: number, input: HTMLInputElement): Promise<void> => {
    const out = doc.querySelector<HTMLElement>(`[data-pc-video-url-error="${index}"]`);
    const apply = doc.querySelector<HTMLButtonElement>(`[data-pc-video-url-apply="${index}"]`);
    // A Vimeo vanity address needs a lookup; say so on the button.
    input.disabled = true;
    if (apply) { apply.disabled = true; apply.textContent = 'Adding…'; }
    if (out) out.textContent = '';
    input.removeAttribute('aria-invalid');
    const res = await applyVideoAddress(index, input.value);
    if (res.error) {
      input.disabled = false;
      if (apply) { apply.disabled = false; apply.textContent = 'Add video'; }
      if (out) out.textContent = res.error;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      input.select();
      return;
    }
    previewRefocus = `[data-pc-video-figure="${index}"] .pc-video-play`;
    reloadPreview();
    // A failed cover fetch still added the video; open its panel so the
    // plain note (and the Add cover control) is right there.
    if (res.note || (panelTarget?.kind === 'video' && panelTarget.index === index))
      panel.open({ kind: 'video', index });
  };
  /** Crop mode: the full image with a draggable rect. Drag edges or corners
   *  in, drag inside to move, Done saves, Cancel leaves the image alone. */
  const openCropper = (fig: HTMLElement, index: number) => {
    const d = current();
    const slot = d?.content?.images[index];
    const img = fig.querySelector<HTMLImageElement>('img');
    if (!d?.content || !slot || !img) return;
    panel.close(false);
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : (slot.crop?.ratio ?? 1);
    let crop: ImageCrop = slot.crop ? { ...slot.crop, ratio } : fullCrop(ratio);
    const box = doc.createElement('div');
    box.className = 'pc-cropper';
    box.dataset.testid = 'cropper';
    box.innerHTML = `<img src="${img.src}" alt="">
      <div class="pc-crop-rect" data-testid="crop-rect"></div>
      <div class="pc-crop-bar">
        <button type="button" data-crop-reset>Reset</button>
        <button type="button" data-crop-cancel>Cancel</button>
        <button type="button" class="pc-crop-done" data-crop-done data-testid="crop-done">Done</button>
      </div>`;
    const visible = fig.querySelector<HTMLElement>('.pc-crop') ?? img;
    box.style.top = `${visible.offsetTop}px`;
    box.style.height = `${visible.offsetHeight}px`;
    box.style.bottom = 'auto';
    fig.appendChild(box);
    const rect = box.querySelector<HTMLElement>('.pc-crop-rect')!;
    const edges: CropEdge[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    const pos: Record<string, string> = { nw: 'left:0;top:0;cursor:nwse-resize', n: 'left:50%;top:0;cursor:ns-resize', ne: 'left:100%;top:0;cursor:nesw-resize', e: 'left:100%;top:50%;cursor:ew-resize', se: 'left:100%;top:100%;cursor:nwse-resize', s: 'left:50%;top:100%;cursor:ns-resize', sw: 'left:0;top:100%;cursor:nesw-resize', w: 'left:0;top:50%;cursor:ew-resize' };
    for (const edge of edges) {
      const h = doc.createElement('div');
      h.className = 'pc-crop-handle';
      h.dataset.cropEdge = edge;
      h.style.cssText = pos[edge];
      rect.appendChild(h);
    }
    const draw = () => {
      rect.style.left = `${crop.x * 100}%`;
      rect.style.top = `${crop.y * 100}%`;
      rect.style.width = `${crop.w * 100}%`;
      rect.style.height = `${crop.h * 100}%`;
    };
    draw();
    const close = () => { box.remove(); doc.removeEventListener('keydown', onKey, true); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    doc.addEventListener('keydown', onKey, true);
    box.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-crop-cancel]')) { close(); return; }
      if (t.closest('[data-crop-reset]')) { crop = fullCrop(ratio); draw(); return; }
      if (t.closest('[data-crop-done]')) {
        const res = setImageCrop(d.content!, index, isFullCrop(crop) ? undefined : crop);
        close();
        if (!res.error) {
          d.content = res.page;
          d.editedFields = addEdited(d.editedFields ?? [], [`images.${slot.id}.crop`]);
          saveEdited(d);
          reloadPreview();
        }
        return;
      }
      const edge = (t.dataset.cropEdge as CropEdge | undefined) ?? (t === rect ? 'move' : undefined);
      if (!edge) return;
      e.preventDefault();
      const startX = e.clientX, startY = e.clientY, start = { ...crop };
      const bounds = box.getBoundingClientRect();
      const move = (ev: PointerEvent) => {
        crop = dragCrop(start, edge, (ev.clientX - startX) / bounds.width, (ev.clientY - startY) / bounds.height);
        draw();
      };
      const up = () => { doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', up); };
      doc.addEventListener('pointermove', move);
      doc.addEventListener('pointerup', up);
    });
  };
  // A menu label inside the Work dropdown is edited in place. The nav
  // script would close the dropdown on that click, so stop it here and put the
  // cursor in the label instead. The dropdown toggle still opens the menu.
  doc.addEventListener('click', (e) => {
    const label = (e.target as Element).closest<HTMLElement>('.pc-dropdown-menu [data-pc-field="nav-label"]');
    if (!label) return;
    e.preventDefault();
    e.stopPropagation();
    panel.close(false);
    label.focus();
  }, true);
  doc.addEventListener('click', (e) => {
    const target = e.target as Element;
    const cropBtn = target.closest<HTMLElement>('[data-pc-crop]');
    if (cropBtn) {
      const fig = cropBtn.closest<HTMLElement>('[data-pc-figure]');
      if (fig) openCropper(fig, Number(cropBtn.dataset.pcCrop));
      return;
    }
    if (target.closest('.pc-cropper')) return;
    // Play means play, in the preview as on the published page: the
    // inline script builds the player; the panel does not open.
    if (target.closest('.pc-video-play')) { closeInsertMenus(doc); return; }
    const urlApply = target.closest<HTMLElement>('[data-pc-video-url-apply]');
    if (urlApply) {
      const index = Number(urlApply.dataset.pcVideoUrlApply);
      const input = doc.querySelector<HTMLInputElement>(`[data-pc-video-url-input="${index}"]`);
      if (input) applyPreviewVideoUrl(index, input);
      return;
    }
    if (target.closest('[data-pc-video-url-input]')) return; // typing/pasting in the block
    const emptyMedia = target.closest<HTMLElement>('[data-pc-empty-image], [data-pc-empty-file]');
    if (emptyMedia) {
      closeInsertMenus(doc);
      browseEmpty(emptyMedia.hasAttribute('data-pc-empty-image') ? 'image' : 'file',
        Number(emptyMedia.dataset.pcEmptyImage ?? emptyMedia.dataset.pcEmptyFile));
      return;
    }
    if (target.closest('a')) e.preventDefault(); // links in the preview do not navigate away
    // Clicking outside an insert zone closes any open insert menu.
    if (!target.closest('.pc-insert')) closeInsertMenus(doc);
    // The insert button opens (or closes) its zone's menu; only one menu is open at a time.
    const insertBtn = target.closest<HTMLElement>('[data-pc-insert-btn]');
    if (insertBtn) {
      const zone = insertBtn.closest('.pc-insert')!;
      const wasOpen = zone.classList.contains('pc-insert-open');
      closeInsertMenus(doc);
      if (!wasOpen) {
        zone.classList.add('pc-insert-open');
        insertBtn.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    const relSite = target.closest<HTMLElement>('[data-pc-release-site]');
    if (relSite) { releaseSiteField(relSite.dataset.pcReleaseSite as 'ownerName'); panel.close(false); return; }
    const rel = target.closest<HTMLElement>('[data-pc-release]');
    if (rel) {
      const targetDraft = project.pages.find((p) => p.id === rel.dataset.pcReleaseDraft);
      if (targetDraft && rel.dataset.pcRelease) releaseField(targetDraft, rel.dataset.pcRelease);
      panel.close(false);
      return;
    }
    const add = target.closest<HTMLElement>('[data-pc-add]');
    if (add) {
      const kind = add.dataset.pcAdd;
      insertAt(add, kind === 'image' || kind === 'file' || kind === 'video' ? kind : 'text');
      closeInsertMenus(doc);
      return;
    }
    const addHeader = target.closest<HTMLElement>('[data-pc-add-header]');
    if (addHeader) {
      const kind = addHeader.dataset.pcAddHeader;
      insertIntoHeader(addHeader, kind === 'image' || kind === 'file' || kind === 'video' ? kind : 'text');
      closeInsertMenus(doc);
      return;
    }
    // The × on a heading or body field hides that element (its words stay).
    // It is not a field click and it does not open the panel.
    const rmField = target.closest<HTMLElement>('[data-pc-remove-field]');
    if (rmField) {
      const blk = blockOf(rmField);
      if (blk?.dataset.pcBlock === 'text') {
        const idx = Number(blk.dataset.pcSection);
        const which = rmField.dataset.pcRemoveField as 'heading' | 'body';
        const res = which === 'heading' ? setHeadingLevel(content(), idx, 'none') : setBodyStyle(content(), idx, 'none');
        if (!res.error) {
          commitContent(res.page);
          previewRefocus = blockSel(blk);
          reloadPreview();
        }
      }
      return;
    }
    const breakRef = (el: HTMLElement): BlockRef => el.dataset.pcBreakSection !== undefined
      ? { kind: 'text', sectionIndex: Number(el.dataset.pcBreakSection) }
      : el.dataset.pcBreakFile !== undefined ? { kind: 'file', fileIndex: Number(el.dataset.pcBreakFile) }
      : el.dataset.pcBreakVideo !== undefined ? { kind: 'video', videoIndex: Number(el.dataset.pcBreakVideo) }
      : { kind: 'image', imageIndex: Number(el.dataset.pcBreakImage) };
    const brk = target.closest<HTMLElement>('[data-pc-break-toggle]');
    if (brk) {
      const ref = breakRef(brk);
      closeInsertMenus(doc);
      relayout(setBlockBreak(content(), ref, brk.dataset.pcBreakToggle === 'add'), selOfRef(ref));
      return;
    }
    const gone = target.closest<HTMLElement>('[data-pc-break-remove]')
      ?.closest<HTMLElement>('[data-pc-break-section], [data-pc-break-image], [data-pc-break-file], [data-pc-break-video]');
    if (gone) {
      const ref = breakRef(gone);
      relayout(setBlockBreak(content(), ref, false), selOfRef(ref));
      return;
    }
    if (!target.closest('.pc-wctl') || target.closest('[data-pc-open]')) {
      const blk = blockOf(target);
      const options = !!target.closest('[data-pc-open]') && !!blk;
      // A click on editable text edits the text; it does not open the panel.
      const onField = !!target.closest('[data-pc-field]');
      const hit = options ? targetOfBlock(blk!)
        : onField ? null
        : figureOf(target) ?? cardOf(target) ?? (blk ? targetOfBlock(blk) : null);
      // Selecting a block opens its inspector in the left panel, Options
      // included below the style controls. Empty space closes it.
      if (hit) panel.open(hit); else panel.close(false);
    }
  });
  bindWidthBars(doc, (bar, cols) => {
    const blk = blockOf(bar);
    if (!blk) return;
    relayout(setWidthOf(content(), refOf(blk), cols as Width), `${blockSel(blk)} [data-pc-width]`);
  });

  // ----- Slice D: drag to reorder, drag the right edge to resize -----
  const allBlocks = () => [...doc.querySelectorAll<HTMLElement>('[data-pc-block]')];
  const colsOf = (blk: HTMLElement) => Number(blk.dataset.pcCols ?? /pc-w-(\d+)/.exec(blk.className)?.[1] ?? 12);
  const selOfRef = (ref: BlockRef) => ref.kind === 'text'
    ? `[data-pc-block="text"][data-pc-section="${ref.sectionIndex}"]`
    : `[data-pc-block="${ref.kind}"][data-pc-${ref.kind}="${mediaIndex(ref)}"]`;
  /** Apply a drag/keyboard move: content, hand-edit paths and conflicts move
   *  together. Header items move within the header row; a body block dropped
   *  on the header joins it, an added header block dropped on the body
   *  rejoins the body. Header fields never leave the header. */
  const applyMove = (src: HTMLElement, target: HTMLElement | 'end', position: 'before' | 'after'): boolean => {
    const d = current();
    if (!d?.content) return false;
    const c = d.content;
    const ref = refOf(src);
    const srcKey = headerKeyOf(src);
    const tgtKey = target === 'end' ? null : headerKeyOf(target);
    const tgtRef = target === 'end' ? null : refOf(target);
    let page = c;
    let mapPath: (path: string) => string | null = (path) => path;
    let refocus = blockSel(src);
    if (srcKey && tgtKey) {
      const res = moveHeaderItem(c, srcKey, tgtKey, position);
      if (res.error) return false;
      page = res.page;
    } else if (srcKey) {
      if (ref.kind === 'head') return false;
      const out = moveHeaderBlockOut(c, srcKey);
      if (out.error) return false;
      const res = moveBlock(out.page, ref, target === 'end' || !tgtRef || tgtRef.kind === 'head' ? 'end' : tgtRef, position);
      if (res.error) return false;
      page = res.page; mapPath = res.mapPath; refocus = selOfRef(res.ref);
    } else if (tgtKey) {
      if (ref.kind === 'head') return false;
      const res = moveBlockIntoHeader(c, ref, tgtKey, position);
      if (res.error) return false;
      page = res.page;
    } else {
      if (ref.kind === 'head' || (tgtRef && tgtRef.kind === 'head')) return false;
      const res = moveBlock(c, ref, target === 'end' || !tgtRef ? 'end' : tgtRef, position);
      if (res.error || res.page === c) return false;
      page = res.page; mapPath = res.mapPath; refocus = selOfRef(res.ref);
    }
    if (page === c) return false;
    d.content = page;
    d.editedFields = (d.editedFields ?? []).flatMap((x) => mapPath(x) ?? []);
    d.conflicts = d.conflicts?.flatMap((x) => { const path = mapPath(x.path); return path ? [{ ...x, path }] : []; });
    saveEdited(d);
    panel.close(false);
    previewRefocus = refocus;
    reloadPreview();
    return true;
  };
  /** Arrow keys on a focused block: up/down move it, left/right resize it. */
  const arrowOnBlock = (blk: HTMLElement, key: string): boolean => {
    const ref = refOf(blk);
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const cols = Math.max(1, Math.min(12, colsOf(blk) + (key === 'ArrowRight' ? 1 : -1)));
      if (cols === colsOf(blk)) return true;
      relayout(setWidthOf(content(), ref, cols as Width), blockSel(blk));
      return true;
    }
    const list = allBlocks();
    const at = list.indexOf(blk);
    const neighbor = key === 'ArrowUp' ? list[at - 1] : list[at + 1];
    if (!neighbor) return true;
    if (ref.kind === 'text' && !headerKeyOf(blk) && !headerKeyOf(neighbor)) {
      const res = moveSection(content(), ref.sectionIndex, key === 'ArrowUp' ? 'up' : 'down');
      if (res.error) return true;
      const d = current()!;
      d.content = res.page;
      d.editedFields = (d.editedFields ?? []).flatMap((x) => res.mapPath(x) ?? []);
      d.conflicts = d.conflicts?.flatMap((x) => { const path = res.mapPath(x.path); return path ? [{ ...x, path }] : []; });
      saveEdited(d);
      previewRefocus = selOfRef({ kind: 'text', sectionIndex: res.index });
      reloadPreview();
      return true;
    }
    applyMove(blk, neighbor, key === 'ArrowUp' ? 'before' : 'after');
    return true;
  };

  let dragSuppressClickUntil = 0;
  doc.addEventListener('click', (e) => {
    if (Date.now() < dragSuppressClickUntil && (e.target as Element).closest('[data-pc-drag],[data-pc-resize]')) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);

  doc.addEventListener('pointerdown', (e) => {
    const target = e.target as Element;
    const handle = target.closest<HTMLElement>('[data-pc-drag]');
    const grip = target.closest<HTMLElement>('[data-pc-resize]');
    const blk = blockOf(handle ?? grip);
    if (!blk || (!handle && !grip) || e.button > 0) return;
    e.preventDefault();
    const ref = refOf(blk);
    const startX = e.clientX, startY = e.clientY;
    const rect = blk.getBoundingClientRect();
    let active = false;
    let cancelled = false;

    if (grip) {
      // Resize: snap live to the 12 columns, readout follows the pointer.
      const row = blk.closest('.pc-row')?.getBoundingClientRect();
      const colW = (row?.width ?? rect.width) / 12;
      const startCols = colsOf(blk);
      let cols = startCols;
      const readout = doc.createElement('div');
      readout.className = 'pc-width-readout';
      readout.dataset.testid = 'width-readout';
      const showCols = (n: number) => {
        blk.className = blk.className.replace(/pc-w-\d+/, `pc-w-${n}`);
        readout.textContent = `${n} of 12`;
        readout.style.left = `${blk.getBoundingClientRect().right}px`;
        readout.style.top = `${blk.getBoundingClientRect().top}px`;
      };
      const move = (ev: PointerEvent) => {
        if (!active && Math.abs(ev.clientX - startX) < 3) return;
        if (!active) { active = true; doc.body.classList.add('pc-resize-active'); doc.body.appendChild(readout); showCols(cols); }
        const next = Math.max(1, Math.min(12, Math.round(startCols + (ev.clientX - startX) / colW)));
        if (next !== cols) { cols = next; showCols(cols); }
        else { readout.style.left = `${blk.getBoundingClientRect().right}px`; }
      };
      const done = (commit: boolean) => {
        doc.removeEventListener('pointermove', move);
        doc.removeEventListener('pointerup', up);
        doc.removeEventListener('pointercancel', cancel);
        doc.removeEventListener('keydown', key, true);
        doc.body.classList.remove('pc-resize-active');
        readout.remove();
        if (!active) return;
        dragSuppressClickUntil = Date.now() + 250;
        if (commit && cols !== startCols) relayout(setWidthOf(content(), ref, cols as Width), blockSel(blk));
        else showCols(startCols);
      };
      const up = () => done(true);
      const cancel = () => done(false);
      const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); done(false); } };
      doc.addEventListener('pointermove', move);
      doc.addEventListener('pointerup', up);
      doc.addEventListener('pointercancel', cancel);
      doc.addEventListener('keydown', key, true);
      return;
    }

    // Reorder: ghost follows the pointer, a line marks the drop spot.
    const ghost = blk.cloneNode(true) as HTMLElement;
    ghost.className = 'pc-ghost';
    ghost.removeAttribute('data-pc-block');
    const line = doc.createElement('div');
    line.className = 'pc-drop-line';
    line.dataset.testid = 'drop-line';
    let drop: { target: HTMLElement | 'end'; position: 'before' | 'after'; side: boolean } | null = null;
    const pickDrop = (x: number, y: number) => {
      const others = allBlocks().filter((b) => b !== blk);
      if (!others.length) { drop = null; line.remove(); return; }
      let best = others[0]; let bestDist = Infinity;
      for (const b of others) {
        const r = b.getBoundingClientRect();
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) { bestDist = dist; best = b; }
      }
      const r = best.getBoundingClientRect();
      const inBand = y >= r.top - 10 && y <= r.bottom + 10;
      const position: 'before' | 'after' = inBand
        ? (x < r.left + r.width / 2 ? 'before' : 'after')
        : (y < r.top + r.height / 2 ? 'before' : 'after');
      const last = others[others.length - 1];
      drop = best === last && position === 'after' && !inBand ? { target: 'end', position, side: false } : { target: best, position, side: inBand };
      if (inBand) {
        line.style.width = '4px'; line.style.height = `${r.height}px`;
        line.style.left = `${(position === 'before' ? r.left : r.right) - 2}px`;
        line.style.top = `${r.top}px`;
      } else {
        line.style.height = '4px'; line.style.width = `${r.width}px`;
        line.style.left = `${r.left}px`;
        line.style.top = `${(position === 'before' ? r.top : r.bottom) - 2}px`;
      }
      if (!line.isConnected) doc.body.appendChild(line);
    };
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
      if (!active) {
        active = true;
        doc.body.classList.add('pc-drag-active');
        blk.classList.add('pc-dragging');
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${Math.min(rect.height, 220)}px`;
        doc.body.appendChild(ghost);
        panel.close(false);
      }
      ghost.style.left = `${ev.clientX - (startX - rect.left)}px`;
      ghost.style.top = `${ev.clientY - (startY - rect.top)}px`;
      if (ev.clientY < 60) win.scrollBy(0, -14);
      else if (ev.clientY > win.innerHeight - 60) win.scrollBy(0, 14);
      pickDrop(ev.clientX, ev.clientY);
    };
    const done = (commit: boolean) => {
      doc.removeEventListener('pointermove', move);
      doc.removeEventListener('pointerup', up);
      doc.removeEventListener('pointercancel', cancel);
      doc.removeEventListener('keydown', key, true);
      doc.body.classList.remove('pc-drag-active');
      blk.classList.remove('pc-dragging');
      ghost.remove(); line.remove();
      if (!active) return;
      dragSuppressClickUntil = Date.now() + 250;
      if (commit && !cancelled && drop) {
        if (drop.side && drop.target !== 'end') {
          // Dropping beside a block makes a two-column row: shrink both
          // to half width when they would not fit side by side.
          const d = current();
          if (d?.content) {
            const targetBlk = drop.target as HTMLElement;
            if (colsOf(blk) + colsOf(targetBlk) > 12) {
              let page = setWidthOf(d.content, ref, 6).page;
              page = setWidthOf(page, refOf(targetBlk), 6).page;
              d.content = page;
            }
            const second = drop.position === 'before' ? refOf(targetBlk) : ref;
            if (second.kind !== 'head') d.content = setBlockBreak(d.content, second, false).page;
            saveEdited(d);
          }
        }
        applyMove(blk, drop.target, drop.position);
      }
    };
    const up = () => done(true);
    const cancel = () => { cancelled = true; done(false); };
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelled = true; done(false); } };
    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', up);
    doc.addEventListener('pointercancel', cancel);
    doc.addEventListener('keydown', key, true);
  });
}

/** Store edited page content, mark the page as hand-edited, and save. Defaults to the page in view; card fields pass their case study. */
function commitContent(page: PortfolioPageV1, d: PageDraft = current()!): void {
  if (!d) return;
  const changed = d.content ? changedPaths(d.content, page) : [];
  d.content = page;
  d.editedFields = addEdited(d.editedFields, changed);
  saveEdited(d);
}

/**
 * Apply a pasted video address. A Vimeo vanity address is looked up at
 * Vimeo first and stored in its canonical numeric form; every other
 * form applies at once. When the block has no cover of the person's
 * own, the provider's cover is fetched once and stored locally like an
 * uploaded cover, so preview and the published page never hotlink it;
 * a custom cover is never replaced, and a removed cover stays removed
 * until the address changes to another video. A failed cover fetch
 * keeps the video, leaves the plain field, and returns a plain note.
 * The caller shows the loading state. If the page or block moved on
 * while a lookup ran, nothing is applied.
 */
async function applyVideoAddress(index: number, url: string): Promise<{ error?: string; url?: string; note?: string; hasCover?: boolean }> {
  const d = current();
  const block = d?.content?.videos?.[index];
  if (!d?.content || !block) return { error: 'Nothing to change.' };
  const resolved = await resolveVideoAddress(url);
  if ('error' in resolved) return { error: resolved.error };
  const now = current();
  if (!now?.content || now.id !== d.id || now.content.videos?.[index]?.id !== block.id)
    return { error: 'Nothing was changed.' };
  const before = now.content.videos[index];
  const coverKey = `${now.id}/${before.id}-cover`;
  const hasCover = !!images[coverKey];
  const parsed = resolved.parsed;
  const fetchCover = !!parsed && shouldFetchVideoCover(before, parsed, hasCover);
  const res = setVideoUrl(now.content, index, resolved.url);
  if (res.error) return { error: res.error };
  const b = res.page.videos![index];
  if (!parsed) {
    // Clearing the address takes a fetched cover with it; a custom
    // cover (and a removed cover's suppression) stays for next time.
    if (before.coverSource === 'provider') {
      discardImageFile(coverKey);
      delete b.coverSource;
      delete b.coverFor;
    }
  } else if (fetchCover) {
    // The old fetched cover belongs to another video (or its bytes are
    // gone); drop it now so a failed fetch shows the plain field, not
    // the wrong video's cover.
    if (hasCover) discardImageFile(coverKey);
    b.coverSource = 'provider';
    b.coverFor = videoCoverIdentity(parsed);
  } else if (!before.coverSource && hasCover) {
    b.coverSource = 'custom'; // older save: name the cover as their own
    delete b.coverFor;
  }
  commitContent(res.page, now);
  videoCoverNotes.delete(`${now.id}/${before.id}`);
  if (!parsed || !fetchCover) return { url: resolved.url, hasCover: !!images[coverKey] };
  const cover = await fetchVideoCover(parsed, { thumbnailUrl: resolved.thumbnailUrl });
  // The person may have changed the address, replaced the cover with
  // their own, or removed it while the fetch ran; any of those wins.
  const draft = project.pages.find((p) => p.id === now.id);
  const live = draft?.content?.videos?.find((v) => v.id === before.id);
  const stillWanted = !!draft && !!live
    && live.coverSource === 'provider'
    && live.coverFor === videoCoverIdentity(parsed)
    && live.provider === parsed.provider && live.videoId === parsed.videoId;
  if (!stillWanted) return { url: resolved.url, hasCover: !!images[coverKey] };
  if (!cover) {
    const note = videoCoverFetchNote(parsed.provider);
    videoCoverNotes.set(`${now.id}/${before.id}`, note);
    return { url: resolved.url, note, hasCover: false };
  }
  await storeImageBytes(coverKey, cover.ext, cover.data);
  persist();
  return { url: resolved.url, hasCover: true };
}

/** Keep the page's name in step after its menu label changes (the case-study name comes from it).
    Only the page in view owns the headings; in Publish Site mode the drawer heading is the
    page count, which has no data-page-name hook, so it is left alone. */
function refreshTitles(d: PageDraft): void {
  if (d.id !== view) return;
  const label = pageName(d);
  const name = app.querySelector('[data-page-name]');
  if (name) name.textContent = label;
  const t = app.querySelector('[data-stage-name]');
  if (t) t.textContent = label;
  // The page-menu button names the current page too; without this it lags
  // behind typing until the next full render. Same for its open menu item.
  const btn = app.querySelector<HTMLElement>('[data-testid="page-menu"]');
  const btnName = btn?.querySelector('.pname');
  if (btnName) btnName.textContent = label;
  else if (btn) {
    btn.setAttribute('aria-label', `Switch page, current: ${label}`);
    btn.title = `Switch page, current: ${label}`;
  }
  const item = app.querySelector(`[data-go="${d.id}"] .pname`);
  if (item) item.textContent = label;
}

/** Add a text or image block at an insert zone, and keep the page saved. On a page with no
    content yet, this creates the page first, so a block can be added straight from the
    instructions state. */
/** The preview iframe's document, when it is present. */
function previewDoc(): Document | null {
  return app.querySelector<HTMLIFrameElement>('iframe.preview')?.contentDocument ?? null;
}
/** Close any open insert menu in the preview. Returns true when one was open. */
function closeInsertMenus(doc: Document | null = previewDoc()): boolean {
  if (!doc) return false;
  let closed = false;
  doc.querySelectorAll('.pc-insert-open').forEach((z) => {
    z.classList.remove('pc-insert-open');
    z.querySelector('[data-pc-insert-btn]')?.setAttribute('aria-expanded', 'false');
    closed = true;
  });
  return closed;
}

function insertAt(el: Element, kind: 'text' | 'image' | 'file' | 'video'): void {
  const d = current();
  if (!d) return;
  const c = ensureContent(d);
  const k = Number(el.closest<HTMLElement>('[data-pc-insert]')?.dataset.pcInsert ?? 0);
  if (kind === 'text') {
    const res = insertSection(c, k);
    if (res.error) return;
    d.content = res.page;
    d.editedFields = addEdited((d.editedFields ?? []).map((x) => res.mapPath(x) ?? x), [`sections.${res.index}.heading`, `sections.${res.index}.body`]);
    d.conflicts = d.conflicts?.map((x) => ({ ...x, path: res.mapPath(x.path) ?? x.path }));
    saveEdited(d);
    previewRefocus = `[data-pc-field="body"][data-pc-section="${res.index}"]`;
    reloadPreview();
    return;
  }
  if (kind === 'file' || kind === 'video') {
    const res = kind === 'file' ? insertFile(c, k) : insertVideo(c, k);
    if (res.error) return;
    d.content = res.page;
    const added = kind === 'file' ? [`files.${res.id}.name`] : [`videos.${res.id}.url`];
    if (res.createdSection) added.push(`sections.${res.sectionIndex}.heading`, `sections.${res.sectionIndex}.body`);
    d.editedFields = addEdited((d.editedFields ?? []).map((x) => res.mapPath(x) ?? x), added);
    d.conflicts = d.conflicts?.map((x) => ({ ...x, path: res.mapPath(x.path) ?? x.path }));
    saveEdited(d);
    reloadPreview();
    panel.open({ kind, index: res.index });
    // Land the person on the one thing the new block needs: the address
    // field at the top of a video panel (the empty block has one too).
    // A file's Add button is at the top of its panel.
    if (kind === 'video') document.querySelector<HTMLInputElement>('[data-testid="panel-video-url"]')?.focus();
    return;
  }
  const res = insertImage(c, k);
  if (res.error) return;
  d.content = res.page;
  const added = [`images.${res.imageId}.alt`, `images.${res.imageId}.suggestedShot`];
  if (res.createdSection) added.push(`sections.${res.sectionIndex}.heading`, `sections.${res.sectionIndex}.body`);
  d.editedFields = addEdited((d.editedFields ?? []).map((x) => res.mapPath(x) ?? x), added);
  d.conflicts = d.conflicts?.map((x) => ({ ...x, path: res.mapPath(x.path) ?? x.path }));
  saveEdited(d);
  reloadPreview();
  panel.open({ kind: 'image', index: res.imageIndex });
}

/** Add a block into the header row from its insert zone. */
function insertIntoHeader(el: Element, kind: 'text' | 'image' | 'file' | 'video'): void {
  const d = current();
  if (!d) return;
  const c = ensureContent(d);
  const afterKey = el.closest<HTMLElement>('[data-pc-insert-header]')?.dataset.pcInsertHeader;
  const res = insertHeaderBlock(c, kind, afterKey);
  if (res.error) return;
  d.content = res.page;
  const added = kind === 'text' ? [`sections.${res.index}.heading`, `sections.${res.index}.body`]
    : kind === 'image' ? [`images.${res.id}.alt`, `images.${res.id}.suggestedShot`]
    : kind === 'file' ? [`files.${res.id}.name`] : [`videos.${res.id}.url`];
  d.editedFields = addEdited(d.editedFields ?? [], added);
  saveEdited(d);
  reloadPreview();
  if (kind === 'text') previewRefocus = `[data-pc-field="body"][data-pc-section="${res.index}"]`;
  else {
    panel.open({ kind, index: res.index });
    if (kind === 'video') document.querySelector<HTMLInputElement>('[data-testid="panel-video-url"]')?.focus();
  }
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
  refreshTitles(d);
}

/** Un-edit one hand-edited field. No AI original is stored separately, so
 *  this releases the field's protection: the next AI revise may replace it.
 *  When the last AI reply still parses and holds that field's original
 *  value, restore it now too. Site-word overrides clear back to the name
 *  from the answers. No confirmation: the words on the page only change
 *  when an original is restored or a later revise replaces them. */
function originalFor(d: PageDraft, path?: string): PortfolioPageV1 | null {
  if (!d.content) return null;
  const taken = project.pages.filter((p) => p.id !== d.id && p.content).map((p) => p.content!.slug);
  if (!d.rawReply) {
    // Animal page: the original is what the parser made from the
    // accepted answers (or pasted writing), so Un-edit restores it.
    const original = d.startPath === 'paste' && d.acceptedSourceText
      ? pageFromSource({ ...d, sourceText: d.acceptedSourceText }, taken)
      : d.acceptedAnswers
        ? pageFromAnswers({ ...d, answers: d.acceptedAnswers }, { workType: project.settings.workType, presentAs: d.acceptedPresentAs ?? presentAsOf(project), takenSlugs: taken })
        : null;
    if (!original) return null;
    const kept = dropRemoved(original, d.removed);
    if (path === 'slug' && taken.includes(kept.slug)) return null;
    return kept;
  }
  const r = extractHandback(d.rawReply, { expectedPageType: d.pageType, takenSlugs: taken, siteNames: siteNames() });
  if (!r.ok || r.page.pageType !== d.content.pageType) return null;
  const original = dropRemoved(r.page, d.removed);
  // Restoring an old slug must never collide with another page.
  if (path === 'slug' && taken.includes(original.slug)) return null;
  return original;
}
function canRestore(d: PageDraft, path: string): boolean {
  return !!d.content && releaseEditedField(d.content, d.editedFields, path, originalFor(d, path)).matched;
}
function releaseField(d: PageDraft, path: string): void {
  if (!d.content || !(d.editedFields ?? []).includes(path)) return;
  const original = originalFor(d, path);
  const res = releaseEditedField(d.content, d.editedFields, path, original);
  d.content = res.page;
  d.editedFields = res.edited;
  d.conflicts = (d.conflicts ?? []).filter((x) => x.path !== path);
  d.manualEdits = res.edited.length > 0;
  persist();
  const btn = app.querySelector(`[data-go="${d.id}"]`);
  if (btn) {
    btn.querySelector('.pname')!.textContent = pageName(d);
    const s = status(d);
    const pill = btn.querySelector('.pill')!;
    pill.className = `pill ${s.cls}`;
    pill.textContent = s.text;
  }
  refreshTitles(d);
  reloadPreview();
}
function releaseSiteField(key: 'ownerName' | 'siteName' | 'workHeading'): void {
  if (!project.settings[key]) return;
  delete project.settings[key];
  persist();
  reloadPreview();
}

// ---------- click an image or block in Preview ----------
let panelTarget: Target | null = null;
/** Keep the dotted outline on the block the panel is editing. */
function markPanelTarget(): void {
  const doc = app.querySelector<HTMLIFrameElement>('iframe.preview')?.contentDocument;
  if (!doc) return;
  doc.querySelectorAll('.pc-panel-target').forEach((el) => el.classList.remove('pc-panel-target'));
  if (!panelTarget) return;
  if (panelTarget.kind === 'head') {
    doc.querySelector(`[data-pc-block="head"][data-pc-head-field="${panelTarget.field}"]`)?.classList.add('pc-panel-target');
    return;
  }
  const sel = panelTarget.kind === 'card' ? `[data-pc-card="${panelTarget.slug}"]`
    : panelTarget.kind === 'text' ? `[data-pc-block="text"][data-pc-section="${panelTarget.index}"]`
    : `[data-pc-block="${panelTarget.kind}"][data-pc-${panelTarget.kind}="${panelTarget.index}"]`;
  doc.querySelector(sel)?.classList.add('pc-panel-target');
}

/** When an image file is added and there is no caption yet, the alt text
 * (often written by the AI) makes a good starting caption. It stays
 * editable in the image panel; clearing it there keeps it cleared. */
function captionFromAlt(d: PageDraft, im: { id: string; caption?: string; alt: string }): void {
  if (im.caption === undefined && im.alt.trim()) {
    im.caption = im.alt.trim();
    const path = `images.${im.id}.caption`;
    d.editedFields = [...new Set([...(d.editedFields ?? []), path])];
  }
}


/** Left-panel state before the inspector replaced it, restored on Back. */
let inspectorPrior: { drawerOpen: boolean; scroll: number } | null = null;

/** Stable override id for a selection. Text blocks get a section id on
 *  first selection if they somehow lack one, so fiddles survive moves
 *  and AI revise. */
function overrideIdFor(t: Target): string | null {
  if (t.kind === 'card') return `card:${t.slug}`;
  const d = current();
  if (!d) return null;
  if (t.kind === 'head') return `head:${d.id}:${t.field}`;
  const c = d.content;
  if (!c) return null;
  if (t.kind === 'image') return c.images[t.index] ? `image:${c.images[t.index].id}` : null;
  if (t.kind === 'file') return c.files?.[t.index] ? `file:${c.files[t.index].id}` : null;
  if (t.kind === 'video') return c.videos?.[t.index] ? `video:${c.videos[t.index].id}` : null;
  const sec = c.sections[t.index];
  if (!sec) return null;
  if (!sec.id) { sec.id = nextSectionId(c); persist(); }
  return `text:${sec.id}`;
}

function inspectorModel(t: Target): PanelModel['inspector'] {
  const id = overrideIdFor(t);
  if (!id) return undefined;
  const design = resolvedDesign(project);
  const style = design.style;
  const override = elementOverride(project, id);
  const d = current();
  const onBand = design.preset.id === 'classic' && d?.pageType === 'home' && t.kind === 'head';
  // An iDesign tile's field cycles white, light gray, black by position;
  // the inspector's starting swatches and contrast check follow the tile
  // the card actually sits on, not the page background.
  const tileIndex = t.kind === 'card' && design.preset.id === 'idesign'
    ? project.pages.filter((x) => x.pageType === 'caseStudy' && x.content).findIndex((x) => x.content!.slug === t.slug)
    : -1;
  const derived = derivedColors(style);
  // A Darkroom tile's text is white on the brand-tinted overlay; the
  // inspector's starting swatches and contrast check follow that field.
  const photoField = t.kind === 'card' && design.preset.id === 'darkroom' ? derived.photoOverlay : null;
  const tileField = tileIndex < 0 ? null
    : tileIndex % 3 === 2 ? derived.tileDarkBg
    : tileIndex % 3 === 1 ? (design.mode === 'dark' ? '#1d1d1f' : '#f5f5f5') : style.background;
  const background = override.background ?? (onBand ? style.header : photoField ?? tileField ?? style.background);
  return {
    kind: t.kind,
    override,
    defaults: {
      fontSize: 16,
      color: onBand ? derived.onBand : photoField ? '#ffffff' : tileField === derived.tileDarkBg && tileIndex % 3 === 2 ? derived.tileDarkInk : style.text,
      background: t.kind === 'card' && design.preset.id === 'classic' ? derived.surface : photoField ?? tileField ?? style.background,
      radius: style.radius === 'square' ? 0 : style.radius === 'round' ? 16 : 6,
      captionSize: 14,
      captionItalic: design.preset.id === 'editorial',
      treatment: design.preset.imageTreatment,
    },
    contrastWarning: overrideContrastWarningInfo(override.color, background, override.fontSize, design.mode),
    designLabel: design.preset.label,
  };
}

/** Every override id a page owns, for purging when it goes away. */
function pageOverrideIds(d: PageDraft): string[] {
  const ids = [`head:${d.id}:headline`, `head:${d.id}:subtitle`, `head:${d.id}:lede`];
  if (d.content) {
    ids.push(`card:${d.content.slug}`);
    for (const sec of d.content.sections) if (sec.id) ids.push(`text:${sec.id}`);
    for (const im of d.content.images) ids.push(`image:${im.id}`);
    for (const b of d.content.files ?? []) ids.push(`file:${b.id}`);
    for (const b of d.content.videos ?? []) ids.push(`video:${b.id}`);
  }
  return ids;
}

const panel = createPanel({
  model(t): PanelModel | null {
    if (t.kind === 'head') {
      const d = current();
      if (!d?.content) return null;
      const name = t.field === 'headline' ? 'Headline' : t.field === 'subtitle' ? 'Line under the headline' : 'Intro';
      const items = headerItems(d.content);
      const at = items.findIndex((i) => headerItemKey(i) === `field:${t.field}`);
      return { name, inspector: inspectorModel(t),
        head: { canMoveUp: at > 0, canMoveDown: at >= 0 && at < items.length - 1 } };
    }
    if (t.kind === 'card') {
      const target = cardDraft(t.slug);
      if (!target?.content) return null;
      const pc = target.content;
      const hero = pc.images[cardImageIndex(pc)];
      return {
        name: pc.navLabel,
        inspector: inspectorModel(t),
        releases: [
          ...(target.editedFields ?? []).includes('title') ? [{ path: 'title', label: 'card title', restorable: canRestore(target, 'title') }] : [],
          ...(target.editedFields ?? []).includes('metaDescription') ? [{ path: 'metaDescription', label: 'card text', restorable: canRestore(target, 'metaDescription') }] : [],
        ],
        card: {
          fit: target.card?.fit === 'contain' ? 'contain' : 'cover',
          position: target.card?.position?.trim() || 'center',
          alt: target.card?.alt ?? '',
          hasFile: !!images[`${target.id}/card`],
          heroId: hero?.id ?? 'the hero',
        },
      };
    }
    const d = current();
    const c = d?.content;
    if (!d || !c) return null;
    if (t.kind === 'text') {
      const s = c.sections[t.index];
      if (!s) return null;
      const level = headingLevels(c.sections)[t.index];
      const edited = new Set(d.editedFields ?? []);
      const rel = (path: string, label: string) => edited.has(path) ? [{ path, label, restorable: canRestore(d, path) }] : [];
      return { name: s.heading ?? 'Intro', inspector: inspectorModel(t),
        releases: [...rel(`sections.${t.index}.heading`, 'heading'), ...rel(`sections.${t.index}.body`, 'text')],
        text: { isLede: isLedeSection(c, t.index), headingLevel: s.headingLevel === 'none' ? 'none' : (level ?? (s.headingLevel ?? 2)), maxHeadingLevel: maxHeadingLevel(c.sections, t.index), bodyStyle: s.bodyStyle ?? 'normal', ...(s.id && inHeader(c, 'text', s.id)
          ? (() => { const items = headerItems(c); const at = items.findIndex((i) => headerItemKey(i) === `text:${s.id}`); return { canMoveUp: at > 0, canMoveDown: at >= 0 && at < items.length - 1 }; })()
          : { canMoveUp: canMoveSection(c, t.index, 'up'), canMoveDown: canMoveSection(c, t.index, 'down') }) } };
    }
    const canMove = (kind: MediaKind) => {
      const id = (kind === 'image' ? c.images : kind === 'file' ? c.files : c.videos)?.[t.index]?.id;
      if (id && inHeader(c, kind, id)) {
        const items = headerItems(c);
        const at = items.findIndex((i) => headerItemKey(i) === `${kind}:${id}`);
        return { canMoveUp: at > 0, canMoveDown: at >= 0 && at < items.length - 1 };
      }
      const bs = pageBlocks(c);
      const at = bs.findIndex((b) => b.kind === kind && mediaIndex(b as Exclude<BlockRef, { kind: 'text' }>) === t.index);
      return { canMoveUp: at > 0, canMoveDown: at >= 0 && at < bs.length - 1 };
    };
    if (t.kind === 'file') {
      const b = c.files?.[t.index];
      if (!b) return null;
      return { name: b.name || 'New download', inspector: inspectorModel(t), releases: [],
        file: { caption: b.caption ?? '', hasFile: !!images[`${d.id}/${b.id}`], fileName: b.name,
          meta: [fileTypeLabel(b.ext), formatFileSize(b.size)].filter(Boolean).join(' · '), ...canMove('file') } };
    }
    if (t.kind === 'video') {
      const b = c.videos?.[t.index];
      if (!b) return null;
      return { name: b.caption?.trim() || (b.videoId ? `${b.provider === 'youtube' ? 'YouTube' : 'Vimeo'} video` : 'New video'),
        inspector: inspectorModel(t), releases: [],
        video: { caption: b.caption ?? '', url: b.url, hasCover: !!images[`${d.id}/${b.id}-cover`],
          coverNote: videoCoverNotes.get(`${d.id}/${b.id}`), ...canMove('video') } };
    }
    const im = c.images[t.index];
    if (!im) return null;
    return { name: im.id, inspector: inspectorModel(t),
      releases: [],
      image: { caption: im.caption ?? '', alt: im.alt, outline: im.outline !== false, description: im.description ?? '', hasFile: !!images[`${d.id}/${im.id}`], isCardImage: d.pageType === 'caseStudy' && (d.card?.imageId ? d.card.imageId === im.id : c.images[0]?.id === im.id), canCardImage: d.pageType === 'caseStudy',
        canMoveUp: pageBlocks(c).findIndex((b) => b.kind === 'image' && b.imageIndex === t.index) > 0,
        canMoveDown: (() => { const bs = pageBlocks(c); return bs.findIndex((b) => b.kind === 'image' && b.imageIndex === t.index) < bs.length - 1; })() } };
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
  onOpen(t) {
    panelTarget = t;
    if (!t && inspectorPrior) {
      const prior = inspectorPrior;
      inspectorPrior = null;
      renderControls();
      const ctl = app.querySelector('.ctl-scroll');
      if (ctl) ctl.scrollTop = prior.scroll;
      if (!prior.drawerOpen) setDrawer(false);
    }
    markPanelTarget();
  },
  mount() {
    if (!inspectorPrior) {
      inspectorPrior = { drawerOpen, scroll: app.querySelector('.ctl-scroll')?.scrollTop ?? 0 };
    }
    if (!drawerOpen) setDrawer(true);
    const pane = app.querySelector<HTMLElement>('.ctl-pane');
    if (pane) pane.innerHTML = '';
    return pane;
  },
  setOverride(t, key, value) {
    const id = overrideIdFor(t);
    if (!id) return 'Nothing selected.';
    if (typeof value === 'number' && !Number.isFinite(value)) return 'That is not a number.';
    setElementOverride(project, id, { [key]: value });
    persist();
    reloadPreviewSoon();
    return undefined;
  },
  resetOverride(t, key) {
    const id = overrideIdFor(t);
    if (!id) return;
    if (key) resetElementProperty(project, id, key);
    else resetElement(project, id);
    persist();
    reloadPreview();
  },
  makeCardImage(index) {
    const d = current();
    const im = d?.content?.images[index];
    if (!d || !im) return;
    d.card = { ...d.card, imageId: im.id };
    saveEdited(d);
    reloadPreview();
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
    captionFromAlt(d, im);
    persist();
    reloadPreview();
  },
  removeFile(index) {
    const d = current();
    const im = d?.content?.images[index];
    if (!d || !im) return;
    discardImageFile(`${d.id}/${im.id}`);
    persist();
    renderControls();
    reloadPreview();
  },
  async replaceDownload(index, file) {
    const d = current();
    const b = d?.content?.files?.[index];
    if (!d || !b) return 'Nothing to replace.';
    if (fileTooLarge(file.size)) return fileTooLargeMessage(file.name, file.size);
    const res = setFileMeta(d.content!, index, { name: file.name, size: file.size });
    if (res.error) return res.error;
    const stored = await storeDownloadFile(`${d.id}/${b.id}`, file);
    if (stored) return stored;
    commitContent(res.page);
    reloadPreview();
    return undefined;
  },
  removeDownload(index) {
    const d = current();
    const b = d?.content?.files?.[index];
    if (!d || !b) return;
    const res = setFileMeta(d.content!, index, null);
    discardImageFile(`${d.id}/${b.id}`);
    if (!res.error) commitContent(res.page);
    renderControls();
    reloadPreview();
  },
  setMediaCaption(kind, index, value) {
    const d = current();
    if (!d?.content) return;
    const res = setMediaCaption(d.content, kind, index, value);
    if (!res.error) { commitContent(res.page); reloadPreviewSoon(); }
  },
  async setVideoUrl(index, url) {
    const res = await applyVideoAddress(index, url);
    if (res.error) return res;
    reloadPreview();
    return res;
  },
  async replaceCover(index, file) {
    const d = current();
    const b = d?.content?.videos?.[index];
    if (!d || !b) return;
    await storeImageFile(`${d.id}/${b.id}-cover`, file);
    // Their own cover: address changes never replace it with a fetched one.
    b.coverSource = 'custom';
    delete b.coverFor;
    videoCoverNotes.delete(`${d.id}/${b.id}`);
    saveEdited(d);
    reloadPreview();
  },
  removeCover(index) {
    const d = current();
    const b = d?.content?.videos?.[index];
    if (!d || !b) return;
    discardImageFile(`${d.id}/${b.id}-cover`);
    // Removed by hand: no refetch for this video; another address fetches.
    b.coverSource = 'none';
    if (b.videoId) b.coverFor = videoCoverIdentity(b);
    else delete b.coverFor;
    videoCoverNotes.delete(`${d.id}/${b.id}`);
    saveEdited(d);
    reloadPreview();
  },
  setCardField(slug, field, value) {
    const target = cardDraft(slug);
    if (!target) return;
    target.card = { ...target.card };
    if (field === 'fit') target.card.fit = value === 'contain' ? 'contain' : 'cover';
    else if (field === 'position') target.card.position = value;
    else target.card.alt = value.trim() || undefined;
    persist();
    if (field === 'alt') reloadPreviewSoon(); else reloadPreview();
  },
  release(t, path) {
    const d = t.kind === 'card' ? cardDraft(t.slug) : current();
    if (d) releaseField(d, path);
  },
  async replaceCardFile(slug, file) {
    const target = cardDraft(slug);
    if (!target) return;
    await storeImageFile(`${target.id}/card`, file);
    persist();
    reloadPreview();
  },
  removeCardFile(slug) {
    const target = cardDraft(slug);
    if (!target) return;
    discardImageFile(`${target.id}/card`);
    persist();
    reloadPreview();
  },
  remove(t) {
    if (t.kind === 'card' || t.kind === 'head') return 'That is not removed here.';
    const d = current();
    const c = d?.content;
    if (!d || !c) return 'Nothing to remove.';
    const res = t.kind === 'image' ? removeImage(c, t.index)
      : t.kind === 'file' ? removeFileBlock(c, t.index)
      : t.kind === 'video' ? removeVideoBlock(c, t.index)
      : removeSection(c, t.index);
    if (res.error || !res.removal) return res.error;
    if (t.kind === 'image') discardImageFile(`${d.id}/${c.images[t.index].id}`);
    if (t.kind === 'file') discardImageFile(`${d.id}/${c.files![t.index].id}`);
    if (t.kind === 'video') {
      discardImageFile(`${d.id}/${c.videos![t.index].id}-cover`);
      videoCoverNotes.delete(`${d.id}/${c.videos![t.index].id}`);
    }
    const goneId = overrideIdFor(t);
    if (goneId) purgeElementOverrides(project, [goneId]);
    d.content = res.page;
    d.editedFields = (d.editedFields ?? []).flatMap((x) => res.mapPath(x) ?? []);
    d.conflicts = d.conflicts?.flatMap((x) => { const path = res.mapPath(x.path); return path ? [{ ...x, path }] : []; });
    d.removed = [...(d.removed ?? []), res.removal];
    saveEdited(d);
    renderControls();
    reloadPreview();
    return undefined;
  },
  move(t, direction) {
    const d = current();
    const c = d?.content;
    if (!d || !c) return 'Nothing to move.';
    if (t.kind === 'card') return 'Cards do not move.';
    // Header fields and blocks in the header row move within that row.
    const headerKey = t.kind === 'head' ? `field:${t.field}`
      : t.kind === 'text' ? (c.sections[t.index]?.id ? `text:${c.sections[t.index].id}` : null)
      : (() => { const id = (t.kind === 'image' ? c.images : t.kind === 'file' ? c.files : c.videos)?.[t.index]?.id; return id ? `${t.kind}:${id}` : null; })();
    if (headerKey && (t.kind === 'head' || inHeader(c, t.kind as 'text' | MediaKind, headerKey.split(':')[1]))) {
      const items = headerItems(c);
      const at = items.findIndex((i) => headerItemKey(i) === headerKey);
      const neighbor = items[at + (direction === 'up' ? -1 : 1)];
      if (!neighbor) return 'That is already at the end of the header.';
      const res = moveHeaderItem(c, headerKey, headerItemKey(neighbor), direction === 'up' ? 'before' : 'after');
      if (res.error) return res.error;
      d.content = res.page;
      saveEdited(d);
      previewRefocus = t.kind === 'head'
        ? `[data-pc-block="head"][data-pc-head-field="${t.field}"]`
        : t.kind === 'text' ? `[data-pc-block="text"][data-pc-section="${t.index}"]`
        : `[data-pc-block="${t.kind}"][data-pc-${t.kind}="${t.index}"]`;
      reloadPreview();
      return t.kind === 'head' ? 0 : t.index;
    }
    if (t.kind === 'image' || t.kind === 'file' || t.kind === 'video') {
      const blocks = pageBlocks(c);
      const at = blocks.findIndex((b) => b.kind === t.kind
        && mediaIndex(b as Exclude<BlockRef, { kind: 'text' }>) === t.index);
      const neighbor = blocks[at + (direction === 'up' ? -1 : 1)];
      if (!neighbor) return `That ${t.kind} is already at the end.`;
      const ref: BlockRef = t.kind === 'image' ? { kind: 'image', imageIndex: t.index }
        : t.kind === 'file' ? { kind: 'file', fileIndex: t.index } : { kind: 'video', videoIndex: t.index };
      const res = moveBlock(c, ref, neighbor, direction === 'up' ? 'before' : 'after');
      if (res.error) return res.error;
      d.content = res.page;
      saveEdited(d);
      const idx = res.ref.kind === 'text' ? t.index : mediaIndex(res.ref);
      previewRefocus = `[data-pc-block="${t.kind}"][data-pc-${t.kind}="${idx}"]`;
      reloadPreview();
      return idx;
    }
    if (t.kind !== 'text') return 'Cards do not move.';
    // A move shifts positional paths, so it sets the content directly and
    // remaps the hand-edit paths, like insert and remove do.
    const res = moveSection(c, t.index, direction);
    if (res.error) return res.error;
    d.content = res.page;
    d.editedFields = (d.editedFields ?? []).flatMap((x) => res.mapPath(x) ?? []);
    d.conflicts = d.conflicts?.flatMap((x) => { const path = res.mapPath(x.path); return path ? [{ ...x, path }] : []; });
    saveEdited(d);
    previewRefocus = `[data-pc-block="text"][data-pc-section="${res.index}"]`;
    reloadPreview();
    return res.index;
  },
  restoreFocus(t) {
    const doc = app.querySelector<HTMLIFrameElement>('iframe.preview')?.contentDocument;
    const sel = t.kind === 'card' ? `[data-pc-card="${t.slug}"]`
      : t.kind === 'head' ? `[data-pc-block="head"][data-pc-head-field="${t.field}"]`
      : t.kind === 'text' ? `[data-pc-block="text"][data-pc-section="${t.index}"]`
      : `[data-pc-block="${t.kind}"][data-pc-${t.kind}="${t.index}"]`;
    // The block was already on screen; scrolling to it on panel close
    // shifts the preview under the next click.
    doc?.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  },
});

/** Keep image bytes (replacing any earlier ones for the same slot) in memory and in the browser's storage. */
async function storeImageBytes(key: string, ext: string, data: Uint8Array): Promise<void> {
  const f: ImageFile = { ext, data };
  images[key] = f;
  URL.revokeObjectURL(objectUrls[key] ?? '');
  delete objectUrls[key];
  await imageDb.put(key, f).catch(() => {});
}

/** Keep a chosen photo (replacing any earlier one for the same slot) in memory and in the browser's storage. */
async function storeImageFile(key: string, file: File): Promise<void> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
  await storeImageBytes(key, ext, new Uint8Array(await file.arrayBuffer()));
}

/** Store a download's bytes. Returns a plain refusal when the browser
 *  cannot keep them (storage full), leaving nothing half-stored. */
async function storeDownloadFile(key: string, file: File): Promise<string | undefined> {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const f: ImageFile = { ext, data: new Uint8Array(await file.arrayBuffer()) };
  try {
    await imageDb.put(key, f);
  } catch {
    return 'This browser could not store that file. Its storage may be full. Nothing was changed.';
  }
  images[key] = f;
  URL.revokeObjectURL(objectUrls[key] ?? '');
  delete objectUrls[key];
  return undefined;
}

function discardImageFile(key: string): void {
  delete images[key];
  URL.revokeObjectURL(objectUrls[key] ?? '');
  delete objectUrls[key];
  imageDb.del(key).catch(() => {});
}

function objectUrl(key: string): string {
  if (!objectUrls[key]) {
    const f = images[key];
    objectUrls[key] = URL.createObjectURL(new Blob([f.data as BlobPart], { type: mime(f.ext) }));
  }
  return objectUrls[key];
}
const mime = (ext: string) => ({
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown',
  csv: 'text/csv', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', epub: 'application/epub+zip',
} as Record<string, string>)[ext] ?? 'application/octet-stream';

/** Apply one Page settings control to the page. Returns the error text, if any. */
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
    default: return 'Unknown field.';
  }
  if (res.error) return res.error;
  commitContent(res.page);
  return undefined;
}

/** Publish Site: the whole-site download and GitHub publish form, in the drawer. */
function publishPanel(): string {
  const { warnings } = buildSite(project, imagesBySlug());
  const listed = project.pages.filter((p) => pageStarted(p) || p.id === view);
  const ready = listed.filter((p) => p.content).length;
  const t = publishTargetStore.get();
  const token = tokenStore.get();
  return `
  <div class="publish-view">
  <h1>Publish Site</h1>
  <p class="lead">${ready} of ${listed.length} pages have copy. Publish now, add the rest later.</p>
  <p class="warn-small" data-testid="publish-cdn-note">${styleUsesGoogleFont(resolvedDesign(project).style)
    ? "Published pages are self-contained except fonts from Google."
    : "Published pages are self-contained; no external files load."}</p>
  <section class="step">
    <h2>Site address</h2>
    <label class="q"><span class="qtext">Site address, for the sitemap. Filled in when you publish.</span>
    <input data-setting="siteUrl" value="${esc(project.settings.siteUrl)}" placeholder="https://yourname.github.io"></label>
    ${warnings.length ? `<div class="warnings"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    <label class="check"><input type="checkbox" data-show-credit data-testid="show-credit" ${project.settings.showCredit === false ? '' : 'checked'}> Show "Built with Benchdog Works" in the footer</label>
    <p class="qhelp">Optional, always.</p>
  </section>
  <section class="step">
    <h2>Download the site</h2>
    <p>Plain HTML files. Upload anywhere.</p>
    <button data-act="zip" data-testid="zip">Download site (.zip)</button>
    <label class="check"><input type="checkbox" data-export-editable data-testid="export-editable" ${exportEditable ? 'checked' : ''}> Export as editable (password required)</label>
    <p class="qhelp">Includes a password-protected copy you can reopen later. The plain project file is never included.</p>
  </section>
  <section class="step">
    <h2>Project file</h2>
    <p>Backup, or move to another browser. Keep private: it holds your answers.</p>
    <div class="row"><button type="button" class="ghost small" data-act="project-download" data-testid="project-download">Download project file</button></div>
    ${projectFileOpenHtml()}
  </section>
  <section class="step">
    <h2>Publish to GitHub Pages</h2>
    <ol class="howto">
      <li>Free GitHub account, then a <strong>public</strong> repository named <code>yourname.github.io</code>.</li>
      <li>Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a>: pick only that repository, and give it <em>Contents: Read and write</em> and <em>Pages: Read and write</em>.</li>
      <li>Paste it below, press Publish. One commit, whole site.</li>
    </ol>
    <div class="grid2">
      <label class="q"><span class="qtext">GitHub username</span><input data-pub="owner" value="${esc(t.owner)}" placeholder="yourname"></label>
      <label class="q"><span class="qtext">Repository</span><input data-pub="repo" value="${esc(t.repo)}" placeholder="yourname.github.io"></label>
      <label class="q"><span class="qtext">Branch (blank = default)</span><input data-pub="branch" value="${esc(t.branch)}" placeholder="main"></label>
      <label class="q"><span class="qtext">Token</span><input type="password" data-token value="${esc(token)}" autocomplete="off" placeholder="github_pat_…"></label>
    </div>
    <label class="check"><input type="checkbox" data-pub="enablePages" ${t.enablePages ? 'checked' : ''}> Switch on GitHub Pages if it is off</label>
    <label class="check"><input type="checkbox" data-remember ${token ? 'checked' : ''}> Remember the token in this browser</label>
    <p class="warn-small">Token goes only to api.github.com. Remembered tokens sit in this browser, readable by anyone using it. One repository, with an expiry. Untick to forget.</p>
    <button data-act="publish" data-testid="publish">Publish</button>
    <pre class="log" data-log></pre>
  </section>
  </div>`;
}

// ---------- site style drawer ----------
/** Style on screen: the active design's effective style. Fonts and
 *  colors in Site style edit this design's tokens. */
const currentStyle = (): SiteStyle => resolvedDesign(project).style;
function styleButton(): string {
  return `<button type="button" class="ghost small" data-act="open-style" data-testid="site-style" aria-haspopup="dialog" aria-expanded="${styleOpen}">Site style</button>`;
}

type FontSlot = 'headingFont' | 'bodyFont';

/**
 * Font picker for one slot. A custom listbox, not a native select, because
 * browsers do not honor font-family on native options: here the button and
 * every name in the list are set in the font they name.
 */
function fontPickerHtml(slot: FontSlot, selected: FontRef, customFonts: SiteStyle['customFonts']): string {
  const role: FontRole = slot === 'headingFont' ? 'heading' : 'body';
  const label = slot === 'headingFont' ? 'Heading font' : 'Body font';
  const options = fontOptionsFor(role, customFonts);
  const current = options.find((f) => f.id === selected) ?? options[0];
  const open = openFontPicker === slot;
  return `<div class="font-picker" data-font-picker="${slot}">
        <button type="button" class="font-picker-btn" data-act="font-picker" data-slot="${slot}" data-testid="style-${role}-font" aria-haspopup="listbox" aria-expanded="${open}" aria-label="${label}: ${esc(current.label)}"><span class="font-picker-name" style="font-family:${esc(current.stack)}">${esc(current.label)}</span><span class="chev" aria-hidden="true"></span></button>
        <div class="font-list" role="listbox" aria-label="${label}"${open ? '' : ' hidden'}>${options.map((f) =>
          `<button type="button" role="option" class="font-option${f.id === selected ? ' selected' : ''}" data-act="font-option" data-slot="${slot}" data-font="${esc(f.id)}" data-testid="style-${role}-font-option" aria-selected="${f.id === selected}" style="font-family:${esc(f.stack)}">${esc(f.label)}</button>`).join('')}</div>
      </div>`;
}

/** Rebuild both pickers from the current style, keeping the open list open. */
function syncFontPickers(): void {
  const s = currentStyle();
  for (const slot of ['headingFont', 'bodyFont'] as const) {
    const box = app.querySelector<HTMLElement>(`[data-font-picker="${slot}"]`);
    if (box) box.outerHTML = fontPickerHtml(slot, s[slot], s.customFonts);
  }
}

function closeFontPicker(refocus = false): void {
  if (!openFontPicker) return;
  const slot = openFontPicker;
  openFontPicker = null;
  syncFontPickers();
  if (refocus) app.querySelector<HTMLElement>(`[data-font-picker="${slot}"] .font-picker-btn`)?.focus();
}

function openPicker(slot: FontSlot, focus: 'selected' | 'first' | 'last' = 'selected'): void {
  openFontPicker = slot;
  syncFontPickers();
  const opts = [...app.querySelectorAll<HTMLElement>(`[data-font-picker="${slot}"] .font-option`)];
  const target = focus === 'first' ? opts[0]
    : focus === 'last' ? opts[opts.length - 1]
    : opts.find((o) => o.getAttribute('aria-selected') === 'true') ?? opts[0];
  target?.focus();
  target?.scrollIntoView({ block: 'nearest' });
}

/**
 * Load every curated family (plus added ones) into the builder once, so the
 * dropdown previews render. One css2 request; the published site still loads
 * only its two chosen fonts.
 */
function ensureBuilderFonts(): void {
  const href = builderGoogleFontsUrl(currentStyle().customFonts ?? []);
  let link = document.querySelector<HTMLLinkElement>('link[data-pc-builder-fonts]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.dataset.pcBuilderFonts = '';
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

/** Warning line under a color field, with a clickable highlight chip:
 *  the nearest passing color as the background, its hex in the surface
 *  color it was checked against. Clicking is the person's choice,
 *  never automatic. */
function styleWarningHtml(warning: StyleContrastWarning | undefined): string {
  if (!warning) return '';
  const chip = ` Consider <span class="contrast-try"><button type="button" class="contrast-chip" style="background:${warning.suggestion};color:${warning.background}" data-act="style-suggestion" data-field="${warning.field}" data-color="${warning.suggestion}" data-testid="style-suggestion-${warning.field}" aria-label="Use ${warning.suggestion} instead">${warning.suggestion}</button>.</span>`;
  return `${icon('triangleAlert')}<span>${esc(warning.message)}${chip}</span>`;
}

function styleDrawer(): string {
  if (!styleOpen) return '';
  const s = currentStyle();
  const mode = colorModeOf(project);
  const warnings = styleFieldContrastWarnings(s, resolvedDesign(project).preset.id, mode);
  const color = (key: 'primary' | 'background' | 'text' | 'header', label: string) => {
    const warning = warnings.find((w) => w.field === key);
    return `<div class="style-color-field"><label class="style-field"><span>${label}</span><input type="text" class="style-hex" data-style-hex="${key}" value="${canonicalHex(s[key])}" data-testid="style-hex-${key}" aria-label="${label} hex value" spellcheck="false" autocomplete="off"><input type="color" data-style="${key}" value="${canonicalHex(s[key])}" data-testid="style-${key}" aria-label="${label}"></label>`
      + `<div class="style-field-warn" data-style-warning="${key}" data-testid="style-warning-${key}" role="status"${warning ? '' : ' hidden'}>${styleWarningHtml(warning)}</div></div>`;
  };
  const radiusBtn = (id: CornerRadius, label: string) =>
    `<button type="button" class="ghost small" data-act="style-radius" data-radius="${id}" data-testid="radius-${id}" aria-pressed="${s.radius === id}">${label}</button>`;
  return `
  <div class="style-layer">
    <button type="button" class="style-backdrop" data-act="mask-style" tabindex="-1" aria-label="Close site style and keep changes"></button>
    <div class="style-drawer" role="dialog" aria-modal="true" aria-labelledby="style-drawer-title" tabindex="-1" data-testid="style-drawer">
      <div class="style-head">
        <h2 id="style-drawer-title">Site style</h2>
        <button type="button" class="ghost small" data-act="close-style" aria-label="Close" data-testid="style-close">${icon('x')}</button>
      </div>
      <div data-testid="style-panel-fonts">
      <div class="style-label">Colors</div>
      <span class="btn-group style-mode-group" role="group" aria-label="Color mode">
        <button type="button" class="ghost small" data-act="style-mode" data-color-mode="light" data-testid="mode-light" aria-pressed="${mode === 'light'}" aria-label="Light colors">${icon('sun')} Light</button>
        <button type="button" class="ghost small" data-act="style-mode" data-color-mode="dark" data-testid="mode-dark" aria-pressed="${mode === 'dark'}" aria-label="Dark colors">${icon('moon')} Dark</button>
      </span>
      ${color('primary', 'Primary color')}
      ${color('background', 'Page background')}
      ${color('text', 'Text color')}
      ${color('header', 'Brand color')}
      <div class="style-field"><span>Heading font</span>${fontPickerHtml('headingFont', s.headingFont, s.customFonts)}</div>
      <div class="style-field"><span>Body font</span>${fontPickerHtml('bodyFont', s.bodyFont, s.customFonts)}</div>
      <details class="style-add-font">
        <summary>Add a Google font <span class="chev" aria-hidden="true"></span></summary>
      <div class="style-custom-font">
        <input type="text" data-custom-font-name data-testid="style-custom-font-name" placeholder="Libre Baskerville, then Enter" aria-label="Google font family name" spellcheck="false" autocomplete="off">
        <span class="warn-small" data-testid="style-custom-font-msg" role="status">${esc(customFontMsg || 'Exactly as Google Fonts lists it.')}</span>
      </div>
      </details>
      <div class="style-label">Corners</div>
      <span class="btn-group" role="group" aria-label="Corners">
        ${radiusBtn('square', 'Square')}${radiusBtn('soft', 'Soft')}${radiusBtn('round', 'Round')}
      </span>
      <button type="button" class="ghost" data-act="style-reset" data-testid="style-reset">Reset to default</button>
      </div>
      <div class="style-foot">
        <button type="button" class="ghost" data-act="cancel-style" data-testid="style-cancel">Cancel</button>
        <button type="button" data-act="done-style" data-testid="style-done">Done</button>
      </div>
    </div>
  </div>`;
}

const STYLE_FIELDS = ['primary', 'background', 'text', 'header', 'headingFont', 'bodyFont'] as const;
type StyleField = (typeof STYLE_FIELDS)[number];
function isStyleField(v: string | undefined): v is StyleField {
  return !!v && (STYLE_FIELDS as readonly string[]).includes(v);
}

/** Apply one drawer control. Returns true when the event belonged to the drawer. */
function onStyleField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return false;
  const key = target.dataset.style;
  if (!isStyleField(key)) return false;
  const cur = currentStyle();
  if (key === 'primary' || key === 'background' || key === 'text' || key === 'header') {
    const hex = canonicalHex(target.value);
    if (hex) setStyle({ ...cur, [key]: hex });
    return true;
  }
  const role: FontRole = key === 'headingFont' ? 'heading' : 'body';
  if (!isFontChoiceForRole(target.value, role, cur.customFonts)) return true;
  setStyle({ ...cur, [key]: target.value });
  return true;
}

/** Commit a typed hex value beside a color swatch. Runs on change (blur) and
 *  Enter, never per keystroke, so typing is not fought by re-renders. A valid
 *  value applies and normalizes to lowercase #rrggbb; an invalid one quietly
 *  reverts to the current color. Returns true when the event was a hex field. */
function commitStyleHex(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement)) return false;
  const key = target.dataset.styleHex;
  if (key !== 'primary' && key !== 'background' && key !== 'text' && key !== 'header') return false;
  const cur = currentStyle();
  const hex = canonicalHex(target.value);
  if (hex) {
    setStyle({ ...cur, [key]: hex });
    target.value = hex;
  } else {
    target.value = canonicalHex(cur[key]) ?? target.value;
  }
  return true;
}

function refreshPreviewCss(): void {
  const frame = app.querySelector<HTMLIFrameElement>('iframe.preview');
  if (!frame) return;
  const resolved = resolvedDesign(project);
  const css = `${siteCss(resolved.style, resolved.preset.id, { media: projectHasMedia(project) })}${EDIT_CSS}`;
  const tag = frame.contentDocument?.querySelector('style');
  if (tag) tag.textContent = css;
  else if (current()?.content) frame.srcdoc = previewHtml(current()!);
}

function setStyle(next: SiteStyle): void {
  // Fonts, colors, and corners are tokens of the design on screen.
  // See recordStyleEdit.
  recordStyleEdit(project, next);
  persist();
  refreshPreviewCss();
  if (styleOpen) syncStyleControls();
}

function syncStyleControls(): void {
  const s = currentStyle();
  const mode = colorModeOf(project);
  for (const key of ['primary', 'background', 'text', 'header'] as const) {
    const input = app.querySelector<HTMLInputElement>(`[data-style="${key}"]`);
    const hex = canonicalHex(s[key]);
    if (input && hex) input.value = hex;
    const hexInput = app.querySelector<HTMLInputElement>(`[data-style-hex="${key}"]`);
    if (hexInput && hex && document.activeElement !== hexInput) hexInput.value = hex;
  }
  syncFontPickers();
  app.querySelectorAll<HTMLButtonElement>('[data-color-mode]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.colorMode === mode));
  });
  app.querySelectorAll<HTMLButtonElement>('[data-radius]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.radius === s.radius));
  });
  const warnings = styleFieldContrastWarnings(s, resolvedDesign(project).preset.id, mode);
  for (const key of ['primary', 'background', 'text', 'header'] as const) {
    const box = app.querySelector<HTMLElement>(`[data-style-warning="${key}"]`);
    if (!box) continue;
    const warning = warnings.find((w) => w.field === key);
    box.hidden = !warning;
    // Rebuilding an unchanged warning would replace the suggestion chip
    // mid-click: blurring the hex field syncs controls on mousedown,
    // and a fresh chip node never receives the click.
    const signature = warning ? `${warning.message}|${warning.suggestion}` : '';
    if (box.dataset.warningSignature !== signature) {
      box.dataset.warningSignature = signature;
      box.innerHTML = styleWarningHtml(warning);
    }
  }
}

function setCustomFontMsg(msg: string): void {
  customFontMsg = msg;
  const el = app.querySelector<HTMLElement>('[data-testid=style-custom-font-msg]');
  if (el) el.textContent = msg;
}

/**
 * Add any Google font by family name. The css2 stylesheet is the check: it
 * answers only for families that exist, first at 400 and 700, then at 400
 * alone for display families with no bold. No API key needed.
 */
async function addCustomFont(): Promise<void> {
  if (customFontBusy) return;
  const input = app.querySelector<HTMLInputElement>('[data-custom-font-name]');
  const name = sanitizeCustomFontName(input?.value ?? '');
  if (!name) {
    setCustomFontMsg('Type a family name using letters, numbers, spaces, and hyphens, as Google Fonts lists it.');
    return;
  }
  const cur = currentStyle();
  const curated = FONT_OPTIONS.find((f) => f.label.toLowerCase() === name.toLowerCase());
  if (curated) {
    setCustomFontMsg(`${curated.label} is already in the lists.`);
    return;
  }
  customFontBusy = true;
  setCustomFontMsg('Checking…');
  try {
    let bold = true;
    let res = await fetch(customFontCssUrl(name, true));
    if (!res.ok) {
      bold = false;
      res = await fetch(customFontCssUrl(name, false));
    }
    if (!res.ok) {
      setCustomFontMsg(`"${name}" was not found on Google Fonts. Check the spelling against the family name there.`);
      return;
    }
    const customFonts = [
      ...(cur.customFonts ?? []).filter((f) => f.name.toLowerCase() !== name.toLowerCase()),
      { name, bold },
    ];
    setStyle({ ...cur, customFonts });
    ensureBuilderFonts();
    if (input) input.value = '';
    setCustomFontMsg(`Added ${name} to both lists.`);
  } catch {
    setCustomFontMsg('Could not reach Google Fonts to check that name. Check your connection and try again.');
  } finally {
    customFontBusy = false;
  }
}

function closeStyle(commit = false): void {
  if (!styleOpen) return;
  if (commit) {
    // Done and a mask click keep the edits (already recorded as made).
    persist();
  } else if (styleSnapshot) {
    if (styleModeSnapshot) applyColorMode(project, styleModeSnapshot);
    setStyle(styleSnapshot);
  }
  styleSnapshot = null;
  styleModeSnapshot = null;
  styleOpen = false;
  openFontPicker = null;
  render();
  requestAnimationFrame(fitPreview);
  app.querySelector<HTMLElement>('[data-testid=site-style]')?.focus();
}

function trapStyleFocus(e: KeyboardEvent): void {
  const drawer = app.querySelector<HTMLElement>('[data-testid=style-drawer]');
  if (!drawer) return;
  const items = [...drawer.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, summary')]
    .filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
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
  if (el.dataset.testid === 'gemini-key') {
    geminiKeyDraft = el.value;
    const btn = app.querySelector<HTMLButtonElement>('[data-testid=gemini-connect]');
    if (btn) btn.disabled = connectBusy || !plausibleGeminiKey(geminiKeyDraft);
    return;
  }
  if (el.dataset.testid === 'ollama-address') { ollamaAddressDraft = el.value; return; }
  const form = el.closest('[data-form]');
  if (form && d) {
    d.answers[el.name] = el.value;
    if (!pageNotStarted(d)) startRealPreview();
    persist();
    refreshPromptAndNav(d);
    // The unedited page's header comes from the answers (projectName), so
    // refresh the preview as the name is typed while there is no content yet.
    if (!d.content) reloadPreviewSoon();
  } else if (el.dataset.reply && d) {
    d.rawReply = el.value;
    persist();
  } else if (el.dataset.edit && d?.content && el.type !== 'checkbox') {
    const err = applyEditKey(d, el.dataset.edit, el.value);
    const out = app.querySelector<HTMLElement>(`[data-err-for="${el.dataset.edit}"]`);
    if (out) out.textContent = err ?? '';
    el.toggleAttribute('aria-invalid', !!err);
    if (!err) { reloadPreviewSoon(); refreshTitles(d); }
  } else if (el.dataset.source !== undefined && d) {
    d.sourceText = el.value;
    if (el.value.trim()) startRealPreview();
    persist();
    const rerun = app.querySelector<HTMLButtonElement>('[data-testid=source-rerun]');
    if (rerun) rerun.disabled = !el.value.trim() || el.value === (d.acceptedSourceText ?? '');
    refreshPromptAndNav(d);
  } else if (el.dataset.setting === 'workType') {
    project.settings.workType = el.value;
    if (el.value.trim()) startRealPreview();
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
  if (commitStyleHex(e.target)) return;
  if (onStyleField(e.target)) return;
  const el = e.target as HTMLInputElement;
  const d = current();
  if (el.name === 'draft-mode' && isDraftMode(el.value)) {
    // Copypasta/Animal save at once. Robot/Nerd expand inline and do not
    // become the selected radio until connected; the previous working
    // mode (or no mode on first run) remains selected meanwhile.
    if (el.value === 'local' && !servedLocally) return;
    if ((el.value === 'api' || el.value === 'local') && !aiConnected(el.value)) {
      draftCardOpen = true;
      expandedDraftMode = el.value;
      geminiModelMenuOpen = false;
      connectError = '';
      connectErrorMode = null;
      connectModelError = false;
      renderControls();
      app.querySelector<HTMLElement>(el.value === 'api' ? '[data-testid=gemini-key]' : '[data-testid=ollama-address]')?.focus();
    } else if ((el.value === 'api' || el.value === 'local') && selectedDraftMode(project) === el.value) {
      draftCardOpen = true;
      expandedDraftMode = el.value;
      renderControls();
    } else {
      saveDraftMode(el.value);
    }
    return;
  }
  if (el.dataset.testid === 'ollama-model' && selectedDraftMode(project) === 'local' && aiConnected('local')) {
    const model = (el as unknown as HTMLSelectElement).value;
    if (model) {
      ollamaStore.set({ address: normalizeOllamaAddress(ollamaAddressDraft), model });
      renderControls();
      app.querySelector<HTMLElement>('[data-testid=ollama-model]')?.focus();
    }
    return;
  }
  if (el.name === 'source-choice' && d) {
    d.sourceChoice = el.value === 'improve' ? 'improve' : 'keep';
    persist();
    refreshPromptAndNav(d);
  } else if (el.dataset.showCredit !== undefined) {
    project.settings.showCredit = el.checked;
    persist();
    reloadPreview();
  } else if (el.dataset.exportEditable !== undefined) {
    exportEditable = el.checked;
  } else if (el.dataset.projectFile !== undefined && el.files?.[0]) {
    try {
      const bytes = new Uint8Array(await el.files[0].arrayBuffer());
      if (isEncryptedProjectFile(bytes)) {
        pendingEncrypted = bytes;
        passwordError = '';
        pendingImport = null;
      } else {
        pendingImport = parseProjectFile(bytes);
      }
      importError = '';
    } catch (err) {
      pendingImport = null;
      importError = (err as Error).message;
    }
    el.value = '';
    renderControls();
    app.querySelector<HTMLElement>(pendingEncrypted ? '[data-testid=editable-password]' : '[data-testid=project-import-replace]')?.focus();
  } else if (el.dataset.img && el.files?.[0]) {
    await storeImageFile(el.dataset.img, el.files[0]); // same key, so the image is replaced in place
    if (d) {
      d.manualEdits = d.manualEdits ?? false;
      const im = d.content?.images.find((x) => `${d.id}/${x.id}` === el.dataset.img);
      if (im) captionFromAlt(d, im);
      persist();
    }
    render();
  } else if (el.dataset.editOutline !== undefined && d?.content) {
    const res = setImageOutline(d.content, Number(el.dataset.editOutline), el.checked);
    if (!res.error) { commitContent(res.page); reloadPreview(); }
  } else if (el.dataset.edit && d?.content && el.type === 'checkbox') {
    if (!applyEditKey(d, el.dataset.edit, el.checked)) reloadPreview();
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
  refreshTitles(d); // the project name typed in the answers names the page
  const stale = app.querySelector('[data-slot=stale]');
  if (stale) stale.innerHTML = staleNotice(d);
  const revise = app.querySelector('[data-slot=revise-bar]');
  if (revise) {
    revise.innerHTML = changedAnswers(d, project).length ? reviseBar(d) : '';
    fitPreview();
  }
  const animalSlot = app.querySelector('[data-slot=animal-step]');
  if (animalSlot && effectiveMode() === 'manual') animalSlot.innerHTML = animalStep(d);
  const aiSlot = app.querySelector('[data-slot=ai-draft]');
  const aiMode = effectiveMode();
  if (aiSlot && (aiMode === 'api' || aiMode === 'local') && aiBusyId !== d.id) aiSlot.innerHTML = aiDraftStep(d, aiMode);
  const rp = app.querySelector<HTMLTextAreaElement>('#revise-prompt');
  if (rp && d.content) rp.value = buildRevisePrompt(d, project);
  const slot = app.querySelector('[data-slot=prompt]');
  const missing = missingLabels(d);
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

function focusGeminiModelOption(index: number): void {
  geminiModelActive = (index + GEMINI_MODELS.length) % GEMINI_MODELS.length;
  renderControls();
  app.querySelector<HTMLElement>(`[data-testid="gemini-model-${GEMINI_MODELS[geminiModelActive].id}"]`)?.focus();
}
function openGeminiModelMenu(index?: number): void {
  const current = resolveGeminiModel(geminiModelStore.get());
  geminiModelMenuOpen = true;
  geminiModelActive = index ?? GEMINI_MODELS.findIndex((m) => m.id === current.id);
  renderControls();
  app.querySelector<HTMLElement>(`[data-testid="gemini-model-${GEMINI_MODELS[geminiModelActive].id}"]`)?.focus();
}
function closeGeminiModelMenu(focusButton = false): void {
  if (!geminiModelMenuOpen) return;
  geminiModelMenuOpen = false;
  renderControls();
  if (focusButton) app.querySelector<HTMLElement>('[data-testid=gemini-model]')?.focus();
}
function chooseGeminiModel(id: string): void {
  geminiModelStore.set(resolveGeminiModel(id).id);
  geminiModelMenuOpen = false;
  connectError = '';
  connectErrorMode = null;
  connectModelError = false;
  renderControls();
  app.querySelector<HTMLElement>('[data-testid=gemini-model]')?.focus();
}

app.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement;
  if (target.matches?.('[data-testid=gemini-key]') && e.key === 'Enter') {
    e.preventDefault();
    app.querySelector<HTMLButtonElement>('[data-testid=gemini-connect]')?.click();
    return;
  }
  const draftRadio = target.closest?.('input[name=draft-mode]') as HTMLInputElement | null;
  if (draftRadio && (draftRadio.value === 'api' || draftRadio.value === 'local')
    && (e.key === 'Enter' || e.key === ' ')
    && (expandedDraftMode === draftRadio.value
      || (selectedDraftMode(project) === draftRadio.value && aiConnected(draftRadio.value)))) {
    e.preventDefault();
    toggleDraftAccordion(draftRadio.value);
    return;
  }
  const modelButton = target.closest?.('[data-testid=gemini-model]');
  if (modelButton && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const current = GEMINI_MODELS.findIndex((m) => m.id === resolveGeminiModel(geminiModelStore.get()).id);
    openGeminiModelMenu(e.key === 'ArrowDown' ? current : current - 1);
    return;
  }
  const modelOption = target.closest?.('[data-act=gemini-model-option]') as HTMLElement | null;
  if (modelOption) {
    const index = Number(modelOption.dataset.index ?? geminiModelActive);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusGeminiModelOption(e.key === 'Home' ? 0 : e.key === 'End' ? GEMINI_MODELS.length - 1 : index + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      chooseGeminiModel(modelOption.dataset.model ?? '');
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); closeGeminiModelMenu(true); return; }
    if (e.key === 'Tab') { closeGeminiModelMenu(false); return; }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const now = Date.now();
      geminiModelTypeahead = now - geminiModelTypeaheadAt > 700 ? e.key.toLowerCase() : geminiModelTypeahead + e.key.toLowerCase();
      geminiModelTypeaheadAt = now;
      const found = GEMINI_MODELS.findIndex((m) => m.name.toLowerCase().replace(/^gemini\s+/, '').startsWith(geminiModelTypeahead)
        || m.name.toLowerCase().startsWith(geminiModelTypeahead));
      if (found >= 0) { e.preventDefault(); focusGeminiModelOption(found); }
      return;
    }
  }
  if (e.key === 'Escape' && geminiModelMenuOpen) {
    e.preventDefault();
    closeGeminiModelMenu(true);
    return;
  }
  if (e.key === 'Escape' && adviceOpen) {
    e.preventDefault();
    adviceOpen = false;
    render();
    app.querySelector<HTMLElement>('[data-testid=advice-open]')?.focus();
    return;
  }
  if (e.key === 'Escape' && (pendingExport || pendingEncrypted)) {
    e.preventDefault();
    pendingExport = null; pendingEncrypted = null; passwordError = '';
    renderControls();
    return;
  }
  if (e.key === 'Escape' && pendingConfirm) {
    e.preventDefault();
    settleConfirm(false);
    return;
  }
  if (e.key === 'Escape' && resetConfirm) {
    e.preventDefault();
    resetConfirm = false;
    render();
    return;
  }
  if (e.key === 'Escape' && pendingImport) {
    e.preventDefault();
    pendingImport = null;
    renderControls();
    return;
  }
  if (e.key === 'Escape' && closeInsertMenus()) { e.preventDefault(); return; }
  if (e.key === 'Escape' && themeGalleryOpen && !styleOpen) {
    e.preventDefault();
    themeGalleryOpen = false;
    themeGalleryPick = null;
    render();
    requestAnimationFrame(fitPreview);
    app.querySelector<HTMLElement>('[data-testid=designs]')?.focus();
    return;
  }
  if (styleOpen) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (openFontPicker) closeFontPicker(true); else closeStyle();
      return;
    }
    const pickerBtn = (e.target as HTMLElement).closest?.('[data-act=font-picker]') as HTMLElement | null;
    if (pickerBtn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      openPicker(pickerBtn.dataset.slot as FontSlot, e.key === 'ArrowDown' ? 'selected' : 'last');
      return;
    }
    const fontOpt = (e.target as HTMLElement).closest?.('[data-act=font-option]') as HTMLElement | null;
    if (fontOpt) {
      const opts = [...fontOpt.parentElement!.querySelectorAll<HTMLElement>('.font-option')];
      const i = opts.indexOf(fontOpt);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const next = e.key === 'Home' ? opts[0]
          : e.key === 'End' ? opts[opts.length - 1]
          : opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length];
        next.focus();
        next.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); closeFontPicker(true); return; }
    }
    if (e.key === 'Enter' && (e.target as HTMLElement).matches?.('[data-custom-font-name]')) {
      e.preventDefault(); void addCustomFont(); return;
    }
    if (e.key === 'Enter' && commitStyleHex(e.target)) { e.preventDefault(); return; }
    if (e.key === 'Tab') trapStyleFocus(e);
    return;
  }
  // Escape closes the drawer (an open Options panel closes first, on its own).
  if (e.key === 'Escape' && drawerOpen && !panel.isOpen() && !e.defaultPrevented) {
    e.preventDefault();
    setDrawer(false, true);
  }
});


/** Copy text, with the Copied feedback. On clipboard failure, reveal and
 *  select the prompt text (or a temporary field) for copying by hand. */
async function copyText(text: string, feedback: Element | null, ta?: HTMLTextAreaElement): Promise<void> {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    let field = ta;
    if (!field) {
      field = document.createElement('textarea');
      field.value = text;
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
    } else {
      const box = field.closest('[data-prompt-box]');
      if (box && !box.classList.contains('open')) {
        box.classList.add('open');
        const more = box.querySelector<HTMLElement>('[data-act=toggle-prompt]');
        if (more) {
          more.setAttribute('aria-expanded', 'true');
          more.innerHTML = 'Show less <span class="chev" aria-hidden="true"></span>';
        }
      }
    }
    field.select();
    ok = document.execCommand('copy');
    if (!ta) field.remove();
  }
  if (feedback) feedback.textContent = ok ? 'Copied! Now paste it into your AI.' : 'Select the text and copy it by hand.';
}

/** Pasting a reply checks it, once the paste has landed in the box. A paste
 *  with no portfolio-page block only earns a hint; nothing is checked or lost. */
function scheduleReplyCheck(el: HTMLTextAreaElement): void {
  const d = current();
  if (!d) return;
  setTimeout(() => {
    if (!el.isConnected || current()?.id !== d.id) return;
    if (looksLikeReply(el.value)) checkReply(d);
    else {
      const hint = app.querySelector<HTMLElement>('[data-testid=reply-hint]');
      if (hint) hint.hidden = false;
    }
  }, 0);
}

app.addEventListener('toggle', (e) => {
  const el = e.target as HTMLElement;
  if (!(el instanceof HTMLDetailsElement) || !el.classList.contains('ai-notes') || !el.open) return;
  const d = project.pages.find((x) => x.id === el.dataset.notesFor);
  if (!d || d.notesReviewed) return;
  d.notesReviewed = true;
  persist();
  el.querySelector('[data-testid=ai-notes-badge]')?.remove();
  el.querySelector('.visually-hidden')?.remove();
}, true);

app.addEventListener('paste', (e) => {
  const el = e.target as HTMLElement;
  if (el instanceof HTMLTextAreaElement && el.dataset.reply) scheduleReplyCheck(el);
});
app.addEventListener('drop', (e) => {
  const el = e.target as HTMLElement;
  if (el instanceof HTMLTextAreaElement && el.dataset.reply && e.dataTransfer?.getData('text')) scheduleReplyCheck(el);
});

/** Check the pasted reply and build or update the page. Fired by paste, not a button. */
function checkReply(d: PageDraft): void {
  acceptReply(d, app.querySelector<HTMLTextAreaElement>('[data-reply]')!.value);
}

/** Animal make/update: place the parsed page, merging against hand
 *  edits exactly like an AI revise. Hand edits stay; where the new
 *  parse differs, the conflict is named for the person to choose. */
function applyAnimalPage(d: PageDraft, parsed: PortfolioPageV1): void {
  const page = dropRemoved(parsed, d.removed);
  const warnings: string[] = [];
  if (page.images.length < parsed.images.length || page.sections.length < parsed.sections.length)
    warnings.push('Something you removed earlier would have come back, so it was left out again.');
  const accept = () => {
    d.acceptedAnswers = { ...d.answers };
    d.acceptedPresentAs = presentAsOf(project);
    if (fromSource(d)) d.acceptedSourceText = d.sourceText;
    d.answersUnlocked = false;
    questionsOpen.set(d.id, false);
    workTypeAtUnlock.delete(d.id); presentAsAtUnlock.delete(d.id);
  };
  if (d.content && d.manualEdits && !d.editedFields) {
    pendingConfirm = {
      title: 'Replace your hand edits?',
      body: 'This page has edits you made by hand that are not tracked field by field. Replacing it will overwrite them (text and widths).',
      actionLabel: 'Replace anyway',
      danger: true,
      onConfirm: () => {
        d.content = page; d.manualEdits = false; d.editedFields = []; d.conflicts = []; accept();
        results[d.id] = { errors: [], warnings, merged: 0 };
        persist(); render();
      },
      onCancel: () => {
        results[d.id] = { errors: [], warnings: [], kept: true };
        persist(); render();
      },
    };
  } else if (d.content) {
    const m = mergeRevision(d.content, page, d.editedFields ?? []);
    d.content = m.page;
    d.editedFields = m.edited;
    d.conflicts = m.conflicts;
    d.manualEdits = m.edited.length > 0;
    if (m.dropped.length)
      warnings.push(`The new parse no longer has ${m.dropped.length === 1 ? 'a part' : 'some parts'} you had edited (${m.dropped.map((x) => x.label).join('; ')}), so ${m.dropped.length === 1 ? 'that edit was' : 'those edits were'} dropped.`);
    results[d.id] = { errors: [], warnings, merged: m.edited.length };
    accept();
  } else {
    d.content = page;
    d.conflicts = [];
    d.editedFields = [];
    d.manualEdits = false;
    countEvent('page-drafted');
    results[d.id] = { errors: [], warnings };
    accept();
  }
  persist();
  render();
  if (pendingConfirm) app.querySelector<HTMLElement>('[data-testid=confirm-cancel]')?.focus();
}

/** The one accept path, shared by paste and connected modes: check the reply
 *  and build or update the page. Returns true when the reply was usable. */
function acceptReply(d: PageDraft, reply: string): boolean {
  d.rawReply = reply;
  const taken = project.pages.filter((p) => p.id !== d.id && p.content).map((p) => p.content!.slug);
  const r = extractHandback(reply, { expectedPageType: d.pageType, takenSlugs: taken, siteNames: siteNames() });
  results[d.id] = { errors: r.ok ? [] : r.errors, warnings: r.warnings };
  if (r.ok) {
    const fromAi = r.page;
    r.page = dropRemoved(fromAi, d.removed);
    if (r.page.images.length < fromAi.images.length || r.page.sections.length < fromAi.sections.length)
      r.warnings.push('The reply brought back something you removed earlier, so it was left out again.');
    const firstContent = !d.content;
    const accept = () => {
      if (firstContent) countEvent('page-drafted');
      d.acceptedAnswers = { ...d.answers }; d.acceptedPresentAs = presentAsOf(project); d.answersUnlocked = false;
      if (fromSource(d)) d.acceptedSourceText = d.sourceText;
      d.notesReviewed = undefined;
      questionsOpen.set(d.id, false); workTypeAtUnlock.delete(d.id); presentAsAtUnlock.delete(d.id);
    };
    if (d.content && d.manualEdits && !d.editedFields) {
      // Saved before edits were tracked field by field: we cannot merge, so ask before replacing.
      // The reply is usable either way; the choice settles asynchronously.
      const page = r.page;
      pendingConfirm = {
        title: 'Replace your hand edits?',
        body: 'This page has edits you made by hand. Replacing it with this reply will overwrite them (text and widths).',
        actionLabel: 'Replace anyway',
        danger: true,
        onConfirm: () => {
          d.content = page; d.manualEdits = false; d.editedFields = []; d.conflicts = []; accept();
          persist(); render();
        },
        onCancel: () => {
          results[d.id] = { errors: [], warnings: [], kept: true };
          persist(); render();
        },
      };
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
      if (r.answers) for (const [k, v] of Object.entries(r.answers))
        if (!(d.answers[k] ?? '').trim()) d.answers[k] = v;
      d.content = r.page; d.conflicts = [];
      if (fromSource(d) && d.sourceChoice !== 'improve') {
        d.editedFields = ['title', ...(r.page.subtitle ? ['subtitle'] : []),
          ...r.page.sections.flatMap((_, i) => [`sections.${i}.heading`, `sections.${i}.body`])];
        d.manualEdits = true;
      } else { d.manualEdits = false; d.editedFields = []; }
      accept();
    }
  }
  persist();
  render();
  if (pendingConfirm) app.querySelector<HTMLElement>('[data-testid=confirm-cancel]')?.focus();
  return r.ok;
}

async function runAiDraft(d: PageDraft): Promise<void> {
  const mode = effectiveMode();
  if ((mode !== 'api' && mode !== 'local') || aiBusyId) return;
  aiBusyId = d.id;
  aiBusySince = Date.now();
  delete aiFailure[d.id];
  delete aiFailureKind[d.id];
  renderControls();
  clearInterval(aiBusyTimer);
  aiBusyTimer = setInterval(() => {
    const el = app.querySelector('[data-ai-elapsed]');
    if (!el) return;
    const sec = Math.floor((Date.now() - aiBusySince) / 1000);
    el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }, 1000);
  try {
    const prompt = d.content ? buildRevisePrompt(d, project) : buildPrompt(d, project);
    const reply = mode === 'api'
      ? await geminiGenerate(geminiKeyStore.get(), prompt, resolveGeminiModel(geminiModelStore.get()).id)
      : await ollamaGenerate(ollamaStore.get().address || OLLAMA_DEFAULT_ADDRESS, ollamaStore.get().model, prompt);
    if (!acceptReply(d, reply)) {
      aiFailure[d.id] = 'The AI reply did not pass the checker, so nothing was applied. The problems are listed above. Trying again spends another request.';
      aiFailureKind[d.id] = 'checker';
    }
  } catch (e) {
    aiFailure[d.id] = e instanceof AiError ? e.message : 'Something went wrong while drafting. Try again.';
    aiFailureKind[d.id] = e instanceof AiError ? e.kind : 'http';
  } finally {
    aiBusyId = '';
    clearInterval(aiBusyTimer);
    renderControls();
  }
}

app.addEventListener('submit', (e) => {
  const form = (e.target as HTMLElement).closest('[data-password-form]');
  if (!form) return;
  e.preventDefault();
  // A click on the submit button already ran the confirm handler; Enter in
  // a field reaches here alone, so forward it to that button.
  if (!(e as SubmitEvent).submitter) form.querySelector<HTMLElement>('[data-testid=password-confirm]')?.click();
});

function loadExample(): void {
countEvent('example-loaded');
styleOpen = false;
questionsOpen.clear(); workTypeAtUnlock.clear(); presentAsAtUnlock.clear(); themeGalleryPick = null; themeGalleryDismissed = false; themeGalleryOpen = false;
project = migrateProject(exampleProject());
syncDraftCardState();
const cs = project.pages.find((p) => p.pageType === 'caseStudy')!;
cs.rawReply = EXAMPLE_REPLIES.caseStudy;
images = {};
for (const k of Object.keys(results)) delete results[k];
for (const k of Object.keys(objectUrls)) { URL.revokeObjectURL(objectUrls[k]); delete objectUrls[k]; }
persist();
view = cs.id;
mode = 'build';
render();
// IndexedDB cleanup must never block the visible change: in Safari a
// blocked clear would leave the old site on screen and in storage.
void imageDb.clear().catch(() => {});

}

app.addEventListener('click', async (e) => {
  // A click on the confirmation mask itself (not the dialog) cancels.
  if ((e.target as HTMLElement).hasAttribute?.('data-confirm-backdrop')) { settleConfirm(false); return; }
  if ((e.target as HTMLElement).hasAttribute?.('data-advice-backdrop')) { adviceOpen = false; render(); return; }
  // Clicking in the app chrome (outside the preview) closes any open insert menu.
  closeInsertMenus();
  if (geminiModelMenuOpen && !(e.target as HTMLElement).closest('[data-gemini-model-menu]')) closeGeminiModelMenu(false);
  if (openFontPicker && !(e.target as HTMLElement).closest('[data-font-picker]')) closeFontPicker();
  const draftHead = (e.target as HTMLElement).closest<HTMLElement>('[data-draft-head]');
  if (draftHead && !(e.target as HTMLElement).closest('a')) {
    const mode = draftHead.dataset.draftHead;
    if ((mode === 'api' || mode === 'local')
      && (expandedDraftMode === mode
        || (selectedDraftMode(project) === mode && aiConnected(mode)))) {
      // Accordion toggle only: do not let the label check/uncheck the
      // radio. An unconnected collapsed header falls through to the
      // radio change handler, which expands its setup.
      e.preventDefault();
      toggleDraftAccordion(mode);
      return;
    }
  }
  // Clicking a locked answer field offers to unlock, right where the
  // person tried to type. Disabled fields do not fire clicks themselves,
  // so this listens on the label around them.
  const lockedField = (e.target as HTMLElement).closest('.step-questions label.q, .step-questions .seg');
  const cur = current();
  if (lockedField && cur && locked(cur) && !(e.target as HTMLElement).closest('[data-act="unlock"]')) {
    const field = lockedField.querySelector<HTMLElement>('input, textarea, button');
    const focus = field?.dataset.testid
      ? `[data-testid="${field.dataset.testid}"]`
      : field?.getAttribute('name') ? `[data-form] [name="${field.getAttribute('name')}"]` : undefined;
    askConfirm({
      title: 'Answers are locked',
      body: 'Unlock to change them. Changed answers need Revise; hand edits stay.',
      actionLabel: 'Unlock to Edit',
      onConfirm: () => unlockAnswers(cur, focus),
    });
    return;
  }
  const el = (e.target as HTMLElement).closest('button');
  if (!el) return;
  if (el.dataset.act === 'font-picker') {
    const slot = el.dataset.slot as FontSlot;
    if (openFontPicker === slot) closeFontPicker(true); else openPicker(slot);
    return;
  }
  if (el.dataset.act === 'font-option') {
    const slot = el.dataset.slot as FontSlot;
    const role: FontRole = slot === 'headingFont' ? 'heading' : 'body';
    const cur = currentStyle();
    openFontPicker = null;
    if (el.dataset.font && isFontChoiceForRole(el.dataset.font, role, cur.customFonts)) {
      setStyle({ ...cur, [slot]: el.dataset.font });
    } else {
      syncFontPickers();
    }
    app.querySelector<HTMLElement>(`[data-font-picker="${slot}"] .font-picker-btn`)?.focus();
    return;
  }
  if (el.dataset.releasePath) {
    const d = current();
    if (d) { releaseField(d, el.dataset.releasePath); renderControls(); }
    return;
  }
  if (el.dataset.act === 'close-style') { closeStyle(); return; }
  if (el.dataset.act === 'cancel-style') { closeStyle(); return; }
  if (el.dataset.act === 'done-style' || el.dataset.act === 'mask-style') { closeStyle(true); return; }
  if (el.dataset.act === 'open-style') {
    ensureDesignState(project);
    const cur = currentStyle();
    styleSnapshot = { ...cur, ...(cur.customFonts ? { customFonts: cur.customFonts.map((f) => ({ ...f })) } : {}) };
    styleModeSnapshot = colorModeOf(project);
    styleOpen = true;
    openFontPicker = null;
    ensureBuilderFonts();
    render();
    requestAnimationFrame(fitPreview);
    app.querySelector<HTMLElement>('[data-testid=style-drawer]')?.focus();
    return;
  }
  if (el.dataset.act === 'open-designs') {
    // The gallery is the design picker. Opening it on a started site
    // shows sample miniatures; picking applies at once. On an unstarted
    // site it is the empty state, same as before.
    if (themeGalleryPick) {
      // Full-size sample on an unstarted site: Design reopens the
      // gallery. (This used to only focus a gallery card, which is
      // not on screen in the sample view, so the click did nothing.)
      themeGalleryPick = null;
      render();
      app.querySelector<HTMLElement>(`[data-testid=theme-${project.activeDesignId}]`)?.focus();
    } else if (!themeGalleryOpen && showThemeGallery()) {
      app.querySelector<HTMLElement>(`[data-testid=theme-${project.activeDesignId}]`)?.focus();
    } else if (themeGalleryOpen) {
      themeGalleryOpen = false;
      themeGalleryPick = null;
      render();
      requestAnimationFrame(fitPreview);
      app.querySelector<HTMLElement>('[data-testid=designs]')?.focus();
    } else {
      themeGalleryOpen = true;
      themeGalleryPick = null;
      render();
      app.querySelector<HTMLElement>(`[data-testid=theme-${project.activeDesignId}]`)?.focus();
    }
    return;
  }
  if (el.dataset.act === 'style-suggestion') {
    const key = el.dataset.field;
    const hex = canonicalHex(el.dataset.color);
    if ((key === 'primary' || key === 'text') && hex) {
      setStyle({ ...currentStyle(), [key]: hex });
      app.querySelector<HTMLElement>(`[data-style-hex="${key}"]`)?.focus();
    }
    return;
  }
  if (el.dataset.act === 'style-mode') {
    if (isColorMode(el.dataset.colorMode)) {
      applyColorMode(project, el.dataset.colorMode);
      persist();
      refreshPreviewCss();
      if (styleOpen) syncStyleControls();
    }
    return;
  }
  if (el.dataset.act === 'style-radius') {
    if (isRadius(el.dataset.radius)) setStyle({ ...currentStyle(), radius: el.dataset.radius });
    return;
  }
  if (el.dataset.act === 'style-add-font') { void addCustomFont(); return; }
  if (el.dataset.act === 'style-reset') {
    const { customFonts } = currentStyle();
    const preset = resolvedDesign(project).preset;
    applyColorMode(project, 'light');
    setStyle({ ...preset.style, ...(customFonts ? { customFonts } : {}) });
    return;
  }
  if (el.dataset.act === 'page-menu') { pageMenuOpen = !pageMenuOpen; addMenuOpen = false; render(); return; }
  if (el.dataset.act === 'add-menu') { addMenuOpen = !addMenuOpen; render(); return; }
  if (el.dataset.go) {
    styleOpen = false;
    pageMenuOpen = false;
    addMenuOpen = false;
    // Pages list only. The mode is left alone, so switching pages on Publish Site
    // stays on Publish Site while the preview follows the clicked page.
    view = project.pages.some((p) => p.id === el.dataset.go) ? el.dataset.go : project.pages[0].id;
    render();
    app.querySelector<HTMLElement>(`[data-go="${el.dataset.go}"]`)?.focus();
    return;
  }
  if (el.dataset.mode) {
    if (el.dataset.mode === 'settings') { const c = current(); if (!c?.content && c?.pageType !== 'caseStudy') return; }
    mode = el.dataset.mode as Mode;
    renderControls();
    app.querySelector<HTMLElement>(`[data-mode="${mode}"]`)?.focus();
    return;
  }
  if (el.dataset.act === 'toggle-drawer') { setDrawer(!drawerOpen, true); return; }
  if (el.dataset.pmode) { previewMode = el.dataset.pmode as 'desktop' | 'phone'; render(); return; }
  if (el.dataset.rmimg) {
    discardImageFile(el.dataset.rmimg); // the image goes; its frame (and placeholder) stays
    render();
    return;
  }
  if (el.dataset.delimg) {
    const index = Number(el.dataset.delimg);
    const d0 = current();
    const im = d0?.content?.images[index];
    if (im) askConfirm({
      title: 'Delete this image?',
      body: `${im.id}: it comes off the page, the downloaded site and Page settings. You can't undo this.`,
      actionLabel: 'Delete', danger: true,
      onConfirm: () => {
        const d1 = current(); const c1 = d1?.content;
        if (!d1 || !c1) return;
        const res = removeImage(c1, index);
        if (res.error || !res.removal) return;
        discardImageFile(`${d1.id}/${c1.images[index].id}`);
        d1.content = res.page;
        d1.editedFields = (d1.editedFields ?? []).flatMap((x) => res.mapPath(x) ?? []);
        d1.conflicts = d1.conflicts?.flatMap((x) => { const path = res.mapPath(x.path); return path ? [{ ...x, path }] : []; });
        d1.removed = [...(d1.removed ?? []), res.removal];
        saveEdited(d1);
        render();
      },
    });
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
    render();
    return;
  }
  switch (el.dataset.act) {
    case 'open-advice':
      adviceOpen = true;
      render();
      app.querySelector<HTMLElement>('[data-testid=advice-done]')?.focus();
      break;
    case 'close-advice':
      adviceOpen = false;
      render();
      app.querySelector<HTMLElement>('[data-testid=advice-open]')?.focus();
      break;
    case 'example': {
      askConfirm({
        title: 'Load the example?',
        body: 'Replace everything with the example (fictional consultant Dana Reyes)? Your current answers, pages and images in this browser will be replaced.',
        actionLabel: 'Replace with example',
        danger: true,
        onConfirm: () => { loadExample(); },
        onCancel: () => { render(); },
      });
      break;
    }
    case 'confirm-cancel':
      settleConfirm(false);
      break;
    case 'confirm-ok':
      settleConfirm(true);
      break;
    case 'reset':
      resetConfirm = true;
      render();
      app.querySelector<HTMLElement>('[data-testid=reset-cancel]')?.focus();
      break;
    case 'reset-cancel':
      resetConfirm = false;
      render();
      break;
    case 'theme-pick': {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-theme]')?.dataset.theme;
      if (!id || !isPresetId(id)) break;
      applyDesignChoice(project, { id });
      persist();
      if (siteNotStarted(project)) {
        // Empty state: show the pick full size, still sample content.
        themeGalleryPick = id;
        render();
        app.querySelector<HTMLElement>('[data-testid=designs]')?.focus();
      } else {
        // Started site: no see-before-committing step. The pick applies
        // at once and the real page returns in the new design; changing
        // back is the same gallery.
        themeGalleryOpen = false;
        themeGalleryPick = null;
        render();
        requestAnimationFrame(fitPreview);
        app.querySelector<HTMLElement>('[data-testid=designs]')?.focus();
      }
      break;
    }
    case 'theme-close':
      themeGalleryOpen = false;
      themeGalleryPick = null;
      render();
      requestAnimationFrame(fitPreview);
      app.querySelector<HTMLElement>('[data-testid=designs]')?.focus();
      break;
    case 'theme-blank':
      themeGalleryDismissed = true;
      themeGalleryOpen = false;
      themeGalleryPick = null;
      render();
      break;
    case 'reset-confirm':
      resetConfirm = false;
      styleOpen = false;
      questionsOpen.clear(); workTypeAtUnlock.clear(); presentAsAtUnlock.clear(); themeGalleryPick = null; themeGalleryDismissed = false; themeGalleryOpen = false;
      project = blank();
      geminiKeyDraft = '';
      syncDraftCardState();
      images = {};
      for (const k of Object.keys(results)) delete results[k];
      for (const k of Object.keys(objectUrls)) { URL.revokeObjectURL(objectUrls[k]); delete objectUrls[k]; }
      openSections.clear();
      previewScroll = 0;
      // Persist the blank project synchronously, before anything async, so
      // storage can never still hold the old site after this point. The
      // IndexedDB image clear runs in the background: awaiting it first
      // meant a hung or blocked clear in Safari left the old pages, and
      // their Selected Work cards, on screen and in storage.
      persist();
      view = project.pages[0].id;
      mode = 'build';
      render();
      void imageDb.clear().catch(() => {});
      break;
    case 'add-case': {
      // Unstarted case studies are omitted from both menus (no duplicate
      // labels), so New case study is their only way in: land on the
      // existing unstarted draft instead of creating another beside it.
      let nd = project.pages.find((p) => p.pageType === 'caseStudy' && !pageStarted(p));
      if (!nd) {
        nd = newDraft('caseStudy');
        const lastCase = project.pages.map((p) => p.pageType).lastIndexOf('caseStudy');
        project.pages.splice(lastCase + 1, 0, nd);
        persist();
      }
      view = nd.id;
      mode = 'build';
      pageMenuOpen = false;
      addMenuOpen = false;
      render();
      break;
    }
    case 'start-over': {
      if (!d?.content) return;
      const page = d;
      askConfirm({
        title: 'Start this page over?',
        body: 'Its copy, hand-added blocks, placed images, and your edits on this page will be removed. Your answers stay.',
        actionLabel: 'Start over',
        danger: true,
        onConfirm: () => {
          purgeElementOverrides(project, pageOverrideIds(page));
          page.content = undefined; page.manualEdits = false; page.editedFields = undefined; page.conflicts = undefined; page.removed = undefined;
          page.acceptedAnswers = undefined; page.acceptedPresentAs = undefined; page.answersUnlocked = undefined; page.notesReviewed = undefined; delete results[page.id];
          questionsOpen.set(page.id, true); workTypeAtUnlock.delete(page.id); presentAsAtUnlock.delete(page.id); 
          mode = 'build'; persist(); render();
        },
        onCancel: () => { render(); },
      });
      break;
    }
    case 'remove-case': {
      if (!d) return;
      const page = d;
      askConfirm({
        title: `Remove "${pageName(page)}"?`,
        body: 'Its answers and copy will be deleted. This cannot be undone.',
        actionLabel: 'Remove',
        danger: true,
        onConfirm: () => {
          purgeElementOverrides(project, pageOverrideIds(page));
          questionsOpen.delete(page.id); workTypeAtUnlock.delete(page.id); presentAsAtUnlock.delete(page.id); 
          project.pages = project.pages.filter((p) => p.id !== page.id);
          for (const k of Object.keys(images)) if (k.startsWith(`${page.id}/`)) { delete images[k]; imageDb.del(k).catch(() => {}); }
          persist();
          view = project.pages[0].id;
          mode = 'build';
          render();
        },
        onCancel: () => { render(); },
      });
      break;
    }
    case 'draft-close':
      // Close only collapses a working method card; setup in progress is
      // abandoned and the working radio remains selected.
      if (!workingDraftMode()) break;
      draftCardOpen = false;
      expandedDraftMode = null;
      geminiModelMenuOpen = false;
      connectError = '';
      connectErrorMode = null;
      connectModelError = false;
      renderControls();
      app.querySelector<HTMLElement>('[data-testid=draft-change]')?.focus();
      break;
    case 'draft-change': {
      draftCardOpen = true;
      const selected = selectedDraftMode(project);
      expandedDraftMode = (selected === 'api' || selected === 'local') && aiConnected(selected) ? selected : null;
      renderControls();
      app.querySelector<HTMLElement>(`[data-testid=draft-mode-${effectiveMode()}]`)?.focus();
      break;
    }
    case 'gemini-model-toggle':
      if (geminiModelMenuOpen) closeGeminiModelMenu(true);
      else openGeminiModelMenu();
      break;
    case 'gemini-model-option':
      chooseGeminiModel(el.dataset.model ?? '');
      break;
    case 'gemini-use-recommended': {
      geminiModelStore.set(RECOMMENDED_GEMINI_MODEL.id);
      connectError = '';
      connectErrorMode = null;
      connectModelError = false;
      for (const id of Object.keys(aiFailure)) { delete aiFailure[id]; delete aiFailureKind[id]; }
      if (selectedDraftMode(project) === 'api' && aiConnected('api')) {
        draftCardOpen = true;
        expandedDraftMode = 'api';
      }
      renderControls();
      app.querySelector<HTMLElement>('[data-testid=gemini-model]')?.focus();
      break;
    }
    case 'gemini-connect': {
      const key = geminiKeyDraft.trim();
      if (!plausibleGeminiKey(key)) break;
      const model = resolveGeminiModel(geminiModelStore.get());
      connectBusy = true; connectError = ''; connectErrorMode = null; connectModelError = false; renderControls();
      try {
        await validateGeminiKey(key, model.id);
        geminiKeyStore.set(key);
        if (!geminiModelStore.get()) geminiModelStore.set(RECOMMENDED_GEMINI_MODEL.id);
        geminiKeyDraft = '';
        finishConnect('api');
      } catch (err) {
        connectError = err instanceof AiError ? err.message : 'That key did not check out. Nothing was saved.';
        connectErrorMode = 'api';
        connectModelError = err instanceof AiError && err.kind === 'model' && model.id !== RECOMMENDED_GEMINI_MODEL.id;
      } finally {
        connectBusy = false;
        renderControls();
        if (connectErrorMode === 'api') app.querySelector<HTMLElement>('[data-testid=gemini-key]')?.focus();
      }
      break;
    }
    case 'ollama-check': {
      const address = normalizeOllamaAddress(ollamaAddressDraft);
      ollamaAddressDraft = address;
      connectBusy = true; connectError = ''; connectErrorMode = null; renderControls();
      try {
        ollamaModels = await ollamaListModels(address);
        // Remember the address without pretending a model is connected:
        // only a saved model makes Nerd the selected working radio.
        if (selectedDraftMode(project) === 'local' && ollamaStore.get().model)
          ollamaStore.set({ address, model: ollamaStore.get().model });
      } catch (err) {
        ollamaModels = null;
        connectError = err instanceof AiError ? err.message : 'Could not reach Ollama.';
        connectErrorMode = 'local';
      } finally {
        connectBusy = false;
        renderControls();
        if (connectErrorMode === 'local') app.querySelector<HTMLElement>('[data-testid=ollama-address]')?.focus();
      }
      break;
    }
    case 'ollama-use': {
      const address = normalizeOllamaAddress(ollamaAddressDraft);
      const model = app.querySelector<HTMLSelectElement>('[data-testid=ollama-model]')?.value ?? '';
      if (model) { ollamaStore.set({ address, model }); finishConnect('local'); }
      break;
    }
    case 'ai-disconnect': {
      clearConnections();
      geminiKeyDraft = '';
      project.settings.draftMode = 'paste';
      draftCardOpen = true;
      expandedDraftMode = null;
      geminiModelMenuOpen = false;
      connectError = '';
      connectErrorMode = null;
      connectModelError = false;
      persist();
      renderControls();
      app.querySelector<HTMLElement>('[data-testid=draft-mode-paste]')?.focus();
      break;
    }
    case 'ai-draft':
      if (d) await runAiDraft(d);
      break;
    case 'fallback-paste':
      clearConnections();
      geminiKeyDraft = '';
      project.settings.draftMode = 'paste';
      draftCardOpen = false;
      expandedDraftMode = null;
      geminiModelMenuOpen = false;
      persist();
      render();
      break;
    case 'present-as': {
      const v = el.dataset.value as PresentAs;
      if (!d || presentAsOf(project) === v) break;
      project.settings.presentAs = v;
      persist();
      renderControls();
      app.querySelector<HTMLElement>(`[data-testid=present-as-${v}]`)?.focus();
      break;
    }
    case 'start-questions':
    case 'start-paste': {
      if (!d) return;
      d.startPath = el.dataset.act === 'start-paste' ? 'paste' : 'questions';
      questionsOpen.set(d.id, true);
      persist();
      renderControls();
      app.querySelector<HTMLElement>(d.startPath === 'paste' ? '[data-testid=source-text]' : '[data-form] input, [data-form] textarea')?.focus();
      break;
    }
    case 'animal-make': {
      if (!d || d.startPath === 'paste') return;
      applyAnimalPage(d, pageFromAnswers(d, {
        workType: project.settings.workType,
        presentAs: presentAsOf(project),
        takenSlugs: project.pages.filter((x) => x.id !== d.id && x.content).map((x) => x.content!.slug),
      }));
      break;
    }
    case 'source-split':
    case 'source-rerun': {
      if (!d || !fromSource(d)) return;
      applyAnimalPage(d, pageFromSource(d,
        project.pages.filter((x) => x.id !== d.id && x.content).map((x) => x.content!.slug)));
      break;
    }
    case 'toggle-questions':
      if (!d) return;
      questionsOpen.set(d.id, !questionsShown(d));
      renderControls();
      app.querySelector<HTMLElement>('[data-testid=questions-toggle]')?.focus();
      break;
    case 'unlock':
      if (!d) return;
      unlockAnswers(d);
      break;
    case 'cancel-edit': {
      if (!d) return;
      // Back to the answers the page was written from, work type included.
      if (d.acceptedAnswers) d.answers = { ...d.acceptedAnswers };
      const wt = workTypeAtUnlock.get(d.id);
      if (wt !== undefined) { project.settings.workType = wt; workTypeAtUnlock.delete(d.id); }
      if (presentAsAtUnlock.has(d.id)) { project.settings.presentAs = presentAsAtUnlock.get(d.id); presentAsAtUnlock.delete(d.id); }
      d.answersUnlocked = false;
      persist();
      render();
      app.querySelector<HTMLElement>('[data-testid=unlock-to-edit]')?.focus();
      break;
    }
    case 'goto-revise':
      mode = 'build';
      setDrawer(true);
      renderControls();
      // Scroll only the drawer, never the outer document: scrollIntoView
      // drags the fixed-height shell up and blanks the bottom half.
      const reviseEl = document.getElementById('revise');
      const scroller = reviseEl?.closest<HTMLElement>('.ctl-scroll');
      if (reviseEl && scroller) scroller.scrollTop += reviseEl.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      app.querySelector<HTMLElement>('[data-testid=copy-revise]')?.focus({ preventScroll: true });
      break;
    case 'keep-all':
      if (d) { d.conflicts = []; persist(); render(); }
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
        render();
      }
      break;
    case 'toggle-prompt': {
      const box = el.closest('[data-prompt-box]');
      if (!box) return;
      const open = box.classList.toggle('open');
      el.setAttribute('aria-expanded', String(open));
      el.innerHTML = `${open ? 'Show less' : 'Show more'} <span class="chev" aria-hidden="true"></span>`;
      break;
    }
    case 'copy': {
      const box = el.closest('[data-prompt-box]');
      const ta = box?.querySelector<HTMLTextAreaElement>('textarea.prompt');
      if (!ta) return;
      await copyText(ta.value, el.parentElement!.querySelector('.copied'), ta);
      break;
    }
    case 'zip': {
      if (exportEditable) { pendingExport = 'zip'; passwordError = ''; renderControls(); app.querySelector<HTMLElement>('[data-testid=editable-password]')?.focus(); break; }
      ensureSiteUrl();
      const { files } = buildSite(project, imagesBySlug());
      const blob = new Blob([makeZip(files, 'site') as BlobPart], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'portfolio-site.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      countEvent('zip-downloaded');
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      break;
    }
    case 'project-download': {
      if (app.querySelector('[data-pub=owner]')) savePublishFields();
      const blob = new Blob([makeProjectFile(project, images, publishTargetStore.get()) as BlobPart], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'benchdog-works-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      break;
    }
    case 'project-open':
      app.querySelector<HTMLInputElement>('[data-project-file]')?.click();
      break;
    case 'project-import-cancel':
      pendingImport = null;
      renderControls();
      break;
    case 'project-import-replace': {
      if (!pendingImport) break;
      const incoming = pendingImport;
      pendingImport = null;
      importError = '';
      styleOpen = false;
      questionsOpen.clear(); workTypeAtUnlock.clear(); presentAsAtUnlock.clear(); themeGalleryPick = null; themeGalleryDismissed = false; themeGalleryOpen = false;
      project = incoming.project;
      if (!selectedDraftMode(project) && geminiKeyStore.get()) project.settings.draftMode = 'api';
      else if (!selectedDraftMode(project) && servedLocally && ollamaStore.get().model) project.settings.draftMode = 'local';
      syncDraftCardState();
      images = incoming.images;
      for (const k of Object.keys(results)) delete results[k];
      for (const k of Object.keys(objectUrls)) { URL.revokeObjectURL(objectUrls[k]); delete objectUrls[k]; }
      publishTargetStore.set(incoming.publishTarget);
      persist();
      view = project.pages[0].id;
      mode = 'build';
      render();
      // Swap the stored images in the background, like the other resets:
      // a blocked IndexedDB must never leave the old project on screen.
      void (async () => {
        await imageDb.clear();
        for (const [k, f] of Object.entries(incoming.images)) await imageDb.put(k, f);
      })().catch(() => {});
      break;
    }
    case 'password-cancel':
      pendingExport = null; pendingEncrypted = null; passwordError = '';
      renderControls();
      break;
    case 'password-confirm': {
      const pw = app.querySelector<HTMLInputElement>('[data-testid=editable-password]')?.value ?? '';
      if (pendingEncrypted) {
        try {
          pendingImport = parseProjectFile(await decryptProjectFile(pendingEncrypted, pw));
          pendingEncrypted = null; passwordError = ''; importError = '';
          renderControls();
          app.querySelector<HTMLElement>('[data-testid=project-import-replace]')?.focus();
        } catch (err) {
          passwordError = (err as Error).message;
          renderControls();
          app.querySelector<HTMLElement>('[data-testid=editable-password]')?.focus();
        }
        break;
      }
      if (!pendingExport) break;
      const again = app.querySelector<HTMLInputElement>('[data-testid=editable-password-again]')?.value ?? '';
      if (!pw) { passwordError = 'Enter a password. Export as editable requires one.'; renderControls(); break; }
      if (pw !== again) { passwordError = 'The two passwords do not match.'; renderControls(); break; }
      const action = pendingExport;
      pendingExport = null; passwordError = '';
      if (app.querySelector('[data-pub=owner]')) savePublishFields();
      ensureSiteUrl();
      const encrypted = await encryptProjectFile(makeProjectFile(project, images, publishTargetStore.get()), pw);
      if (action === 'zip') {
        const files = withEditableFile(buildSite(project, imagesBySlug()).files, encrypted);
        const blob = new Blob([makeZip(files, 'site') as BlobPart], { type: 'application/zip' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'portfolio-site.zip';
        document.body.appendChild(a); a.click(); a.remove();
        countEvent('zip-downloaded');
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        renderControls();
      } else {
        renderControls();
        const btn = app.querySelector<HTMLButtonElement>('[data-testid=publish]');
        if (btn) await doPublish(btn, encrypted);
      }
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

async function doPublish(btn: HTMLButtonElement, encrypted: Uint8Array | null = null): Promise<void> {
  savePublishFields();
  if (exportEditable && !encrypted) {
    pendingExport = 'publish'; passwordError = ''; renderControls();
    app.querySelector<HTMLElement>('[data-testid=editable-password]')?.focus();
    return;
  }
  const log = app.querySelector<HTMLElement>('[data-log]')!;
  const t = publishTargetStore.get();
  const token = app.querySelector<HTMLInputElement>('[data-token]')!.value.trim();
  if (!t.owner || !t.repo || !token) { log.textContent = 'Fill in your GitHub username, the repository, and a token.'; return; }
  ensureSiteUrl();
  const files = withEditableFile(buildSite(project, imagesBySlug()).files, encrypted);
  btn.disabled = true;
  log.textContent = '';
  try {
    const r = await publishToGitHub({
      token, owner: t.owner, repo: t.repo, branch: t.branch || undefined, files,
      enablePages: t.enablePages, onProgress: (m) => { log.textContent = m; },
    });
    countEvent('published');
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
initStats();
render();
imageDb.all().then((all) => { images = all; if (Object.keys(all).length) render(); }).catch(() => {});
