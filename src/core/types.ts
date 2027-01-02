// Shared types for Benchdog Works v0.9. Matches "schemaVersion 1" in the Notion plan.
import type { ImageCrop } from './crop.ts';

export type { ImageCrop };

export type PageType = 'home' | 'about' | 'caseStudy' | 'contact';
export const PAGE_TYPES: readonly PageType[] = ['home', 'about', 'caseStudy', 'contact'];

/**
 * Block width at desktop size, in grid columns: 1 to 12 (12 = full row, 6 = half,
 * 4 = third, 8 = two thirds, 3 = quarter...). Always full width on phones.
 * Saved data from before this change may still hold "full" / "half" / "third"; see toCols().
 */
export type Width = number;

export const HEADING_LEVELS = [2, 3, 4, 5] as const;
/** 'none' hides the heading (its words stay, so picking a level brings it back). */
export type HeadingLevel = (typeof HEADING_LEVELS)[number] | 'none';
export const BODY_STYLES = ['none', 'normal', 'lead', 'small'] as const;
/** 'none' hides the body text (its words stay, so picking a style brings it back). */
export type BodyStyle = (typeof BODY_STYLES)[number];

export interface Section {
  /**
   * Stable id for this block, so a hand-made order survives an AI revise:
   * the merge matches sections by id and keeps the person's order. Assigned
   * when the page is first saved (migration), when the AI writes it
   * (extract keeps an echoed id, or assigns a fresh one), and when a block
   * is added by hand. Missing on older saves; migration fills it in.
   */
  id?: string;
  heading: string | null;
  body: string; // limited Markdown
  /** Optional. Missing means 12 (full). */
  width?: Width;
  /** Optional. Missing means 2 (H2). 'none' hides the heading; its words stay, so picking a level brings it back. */
  headingLevel?: HeadingLevel;
  /** Optional. Missing means "normal". "lead" is larger lead text, "small" is small text. 'none' hides the body text; its words stay. */
  bodyStyle?: BodyStyle;
  /** Optional. True starts a new row at this block even when it would fit beside the one before. Stored only when on. Added by hand; not in the AI prompt. */
  breakBefore?: boolean;
  /**
   * Added by hand in the preview, not written by the AI. A revised AI reply
   * never carries it (extract strips it), so the merge can put the block
   * back after a revise. Stored only when true.
   */
  handAdded?: boolean;
}

export const IMAGE_PURPOSES = ['inline', 'gallery'] as const;
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

export interface ImageSlot {
  id: string;
  suggestedShot: string;
  /** Exactly one of inline or gallery. */
  purpose: ImagePurpose;
  /** Optional notes about the shot. Used when an AI writes a paragraph in "purpose". */
  description?: string;
  /** Optional. Missing means 12 (gallery images: 4). */
  width?: Width;
  /**
   * Optional. A thin border on the image itself. Missing means on.
   * Set false to turn it off. Stored only when off.
   */
  outline?: boolean;
  /** Optional hand-set crop, fractions of the full image. Missing means uncropped. The AI never writes this. */
  crop?: ImageCrop;
  /** Optional. True starts a new row at this image even when it would fit beside the block before. Stored only when on. Added by hand; not in the AI prompt. */
  breakBefore?: boolean;
  /** Optional. True shows the image before its section's text instead of after it. Stored only when on. Added by hand; not in the AI prompt. */
  beforeSection?: boolean;
  /** Optional order among the media attached to one section (images, files, videos share it).
   *  Missing reads as the image's own index, so older saves keep their order. The AI never writes it. */
  seq?: number;
  /** Optional. A short line shown under the image. Missing or empty means no caption. */
  caption?: string;
  alt: string;
  sectionIndex: number;
  optional: boolean;
  /**
   * Added by hand in the preview, not written by the AI. A revised AI reply
   * never carries it (extract strips it), so the merge can put the image
   * back after a revise. Stored only when true.
   */
  handAdded?: boolean;
}

/**
 * A downloadable file added by hand (a PDF, a document, a sheet). The bytes
 * live in the same browser store as image files, keyed by this id; the name,
 * extension and size ride in the page so the download card can render before
 * the bytes load. Always handAdded: the AI never writes one, and a revise
 * puts it back untouched. Missing from older saves; absent means none.
 */
export interface FileBlock {
  id: string;
  /** Original file name, shown on the card and used as the download name. Empty until a file is picked. */
  name: string;
  /** File extension without dot, lowercase. Empty until a file is picked. */
  ext: string;
  /** Size in bytes. 0 until a file is picked. */
  size: number;
  /** Optional. Missing means 12. */
  width?: Width;
  breakBefore?: boolean;
  beforeSection?: boolean;
  /** Order among the media attached to one section; see ImageSlot.seq. */
  seq?: number;
  /** Optional. A short line shown under the card. */
  caption?: string;
  sectionIndex: number;
  handAdded?: boolean;
}

export type VideoProvider = 'youtube' | 'vimeo';

/** Where a video cover came from. Missing on older saves: cover bytes
 *  present means the person's own ('custom'), absent means none yet. */
export type VideoCoverSource = 'provider' | 'custom' | 'none';

/**
 * A YouTube or Vimeo video added by hand, shown click-to-play: the cover
 * (bytes keyed "<id>-cover" in the image store, fetched once from the
 * provider when the address is added or the person's own upload) or a plain
 * field with a play button, and nothing loads from the provider until the
 * visitor clicks. Always handAdded; the AI never writes one.
 */
export interface VideoBlock {
  id: string;
  provider: VideoProvider;
  /** The provider's video id, parsed from the pasted address. Empty until an address is pasted. */
  videoId: string;
  /** Vimeo unlisted hash (the second part of a vimeo.com/<id>/<hash> address), when present. */
  hash?: string;
  /** The address as pasted, kept so the panel can show and re-edit it. */
  url: string;
  /** Cover origin: fetched from the provider, the person's own upload, or
   *  removed by hand ('none' suppresses refetching for coverFor's video). */
  coverSource?: VideoCoverSource;
  /** Which video the cover state belongs to, "youtube:<id>" / "vimeo:<id>".
   *  A fetched cover is replaced when the address changes to another
   *  video; a removed cover stays removed until then. Custom covers
   *  carry no coverFor and survive address changes. */
  coverFor?: string;
  /** Optional. Missing means 12. */
  width?: Width;
  breakBefore?: boolean;
  beforeSection?: boolean;
  seq?: number;
  /** Optional. A short line shown under the video; also the player's title. */
  caption?: string;
  sectionIndex: number;
  handAdded?: boolean;
}

/** Something the user removed from a page by hand. Kept so a revised AI reply cannot bring it back. */
export type Removal =
  | { kind: 'image'; id: string }
  | { kind: 'file'; id: string }
  | { kind: 'video'; id: string }
  | { kind: 'section'; heading: string | null; body: string }
  | { kind: 'fact'; label: string; value: string };

export interface Fact {
  label: string;
  value: string;
  /**
   * Added by hand in the preview, not written by the AI. A revised AI reply
   * never carries it (extract strips it), so the merge can put the fact
   * back after a revise. Stored only when true.
   */
  handAdded?: boolean;
}

/** The three header text fields. They keep their roles (h1 headline,
 *  subtitle line, intro/lede) wherever they sit in the header row. */
export type HeaderField = 'headline' | 'subtitle' | 'lede';
export const HEADER_FIELDS: readonly HeaderField[] = ['headline', 'subtitle', 'lede'];

/**
 * One item in the header section: a header field, or a block added into
 * the header row by hand. Added blocks keep their content where it always
 * lives (sections / images / files / videos, marked handAdded) and are
 * referenced here by stable id, so the AI never writes or drops them and
 * a revise puts them back. The header row is its own section: body blocks
 * never wrap onto it.
 */
export type HeaderItem =
  | { kind: 'field'; field: HeaderField }
  | { kind: 'text' | 'image' | 'file' | 'video'; id: string };

/**
 * Header layout, present only once the person fiddles with it (moves a
 * field, sets a field width, adds a block). Absent means the design's own
 * intro composition: headline, subtitle, intro stacked as designed.
 * Field widths are structural, like block widths, and carry across
 * designs; per-element style fiddles stash per design as always.
 */
export interface HeaderLayout {
  items: HeaderItem[];
  /** Desktop column span per header field. Missing means the design's default. */
  widths?: Partial<Record<HeaderField, Width>>;
}

/** Stable reference to one body block, by kind and stable block id. */
export type BlockKey = `text:${string}` | `image:${string}` | `file:${string}` | `video:${string}`;

/**
 * One column in a body row. A column contains blocks stacked vertically
 * in reading order; every block in the column shares the column span.
 * Column widths are structure and carry across designs.
 */
export interface LayoutColumn {
  id: string;
  span: Width;
  blocks: BlockKey[];
}

/** One body row: columns side by side on desktop, stacked column by
 *  column on narrow screens. Row alignment is a per-design fiddle and
 *  deliberately does not live here. */
export interface LayoutRow {
  id: string;
  columns: LayoutColumn[];
}

/**
 * Body layout by reference, following the header-layout precedent:
 * content stays in sections/images/files/videos, structure lives here.
 * Absent on older saves and AI replies; migration derives it from the
 * legacy flat packing. The header row and the intro stay outside it.
 */
export interface PageLayout {
  version: 1;
  rows: LayoutRow[];
}

/** The hand-back block the AI returns (```portfolio-page). */
export interface PortfolioPageV1 {
  schemaVersion: 1;
  pageType: PageType;
  slug: string;
  /** The headline alone (no site name, no "|" parts). */
  title: string;
  /** Optional smaller line under the headline: client, project type, year. */
  subtitle?: string;
  metaDescription: string;
  navLabel: string;
  includeInNav: boolean;
  sections: Section[];
  images: ImageSlot[];
  /** Downloadable files added by hand. Missing on older saves and AI replies; absent means none. */
  files?: FileBlock[];
  /** Click-to-play videos added by hand. Missing on older saves and AI replies; absent means none. */
  videos?: VideoBlock[];
  /** Header section layout. Missing on older saves and AI replies; absent means as designed. */
  header?: HeaderLayout;
  /** Body row/column layout. Missing on older saves and AI replies; migration derives it. */
  layout?: PageLayout;
  openQuestions: string[];
  assumptions: string[];
  facts: Fact[];
}

export interface Conflict {
  path: string;
  label: string;
  mine: unknown;
  ai: unknown;
}

/** An image file the user attached to a placeholder. */
export interface ImageFile {
  /** File extension without dot, e.g. "jpg". */
  ext: string;
  /** Raw bytes. */
  data: Uint8Array;
}

/** How a case study's photo is cropped on its home-page card. */
export type CardImageFit = 'cover' | 'contain';

/**
 * Home-page card display for a case study, set by hand in Page settings.
 * The AI never writes this, so a revised AI reply leaves it alone.
 */
export interface CardSettings {
  /** Missing means 'cover' (crop to fill the square). 'contain' shows the whole image. */
  fit?: CardImageFit;
  /** CSS object-position, e.g. 'center' or 'top'. Missing means 'center'. */
  position?: string;
  /** Alt text for the card photo when it is a separate image. Missing means the card image's alt. */
  alt?: string;
  /** Id of the page image the card shows. Missing means the first image. A separate card file still wins. */
  imageId?: string;
}

/** One page as the app keeps it: answers + (optionally) the validated AI content. */
export interface PageDraft {
  /** Stable id inside the app (not the slug). */
  id: string;
  pageType: PageType;
  answers: Record<string, string>;
  /** Last validated hand-back, if any. */
  content?: PortfolioPageV1;
  /** Last raw reply the user pasted (kept so they can fix it). */
  rawReply?: string;
  /** True once the user has changed the AI's copy or layout by hand. */
  manualEdits?: boolean;
  /** Home-page card display for case studies: a separate card photo plus its crop. Missing means the first image, cover, center. */
  card?: CardSettings;
  /** Images, text blocks, and facts the user removed by hand. */
  removed?: Removal[];
  /** Field paths the user changed by hand, e.g. "title", "sections.2.body", "images.hero.alt". */
  editedFields?: string[];
  /** The answers as they were when the current page copy was accepted (to show what changed). */
  acceptedAnswers?: Record<string, string>;
  /** The Present as setting when the current page copy was accepted, so
   *  switching audience raises the same out-of-date notice as an answer change. */
  acceptedPresentAs?: PresentAs;
  /** Answers are read-only once the AI has written the page, unless the user unlocks them. */
  answersUnlocked?: boolean;
  /** Older saves only: steering note from the Revise step, migrated into answers.steering on load. */
  reviseNotes?: string;
  /** Fields where a revised AI reply differs from a hand edit; the hand edit was kept. */
  conflicts?: Conflict[];
  /** True once the user has opened the AI assumptions and open questions.
   *  Absent means not reviewed yet; a new applied reply clears it. */
  notesReviewed?: boolean;
  /** How this page started: answering questions, or pasting writing. Missing means questions. */
  startPath?: 'questions' | 'paste';
  /** Writing the person pasted to start this page, kept as the source. */
  sourceText?: string;
  /** Keep the pasted words verbatim, or let AI improve them. Missing means keep. */
  sourceChoice?: 'keep' | 'improve';
  /** The pasted writing as it was when the current page was made from it. */
  acceptedSourceText?: string;
}

/** Who the site speaks to: a hiring manager, a prospective client, or both. */
export type PresentAs = 'employee' | 'consultant' | 'either';
export const PRESENT_AS: readonly PresentAs[] = ['employee', 'consultant', 'either'];

/**
 * How the person plans to draft text, site-wide. 'paste' is Copypasta mode
 * (copy a prompt into any AI, paste the draft reply back); 'api' is Robot
 * mode (Gemini by API key); 'local' is Nerd mode (Ollama on this computer);
 * 'manual' is Animal mode (write it themselves). A saved value this build
 * does not know is dropped by migration rather than guessed at.
 */
export type DraftMode = 'paste' | 'api' | 'local' | 'manual';
export const DRAFT_MODES: readonly DraftMode[] = ['paste', 'api', 'local', 'manual'];

export interface SiteSettings {
  /** Public base URL, used for the sitemap and canonical links, e.g. https://jane.github.io */
  siteUrl: string;
  /**
   * Kind of work this portfolio is for, in a few words.
   * Missing or blank means not answered yet; it is never prefilled.
   */
  workType?: string;
  /**
   * Who the site presents as. Missing on older saves means 'consultant',
   * which is what the prompt assumed before this setting existed.
   */
  presentAs?: PresentAs;
  /**
   * How the person plans to draft text, site-wide. Missing means no
   * working method has been selected yet (Robot is offered first);
   * migration fills Copypasta for older projects with work under way.
   */
  draftMode?: DraftMode;
  /**
   * Site-wide words edited in the preview. Missing or blank means derive:
   * ownerName from the Home name answer, siteName from the Home site-name
   * answer (or the owner), workHeading from "Work". Editing these never
   * touches the answers, so it cannot trigger a revise notice.
   */
  ownerName?: string;
  siteName?: string;
  workHeading?: string;
  /**
   * Show the Benchdog Works credit in the site footer. Missing means
   * true, the historical default. Turning it off is free and final:
   * no nag, and the generator metadata still names the tool.
   */
  showCredit?: boolean;
}

/** Free fonts offered in Site style. System stacks need no download. */
export const FONT_IDS = [
  'system', 'georgia', 'inter', 'source-sans', 'dm-sans', 'manrope', 'work-sans',
  'open-sans', 'space-grotesk', 'source-serif', 'lora', 'fraunces', 'playfair-display',
] as const;
export type FontId = (typeof FONT_IDS)[number];

/** A Google font the person added by name. Bold records whether the family
 *  actually has a 700 weight; some display families only ship regular. */
export interface CustomFont {
  name: string;
  bold: boolean;
}

/** A font slot holds a curated id, or `custom:<family name>` for an added font. */
export type FontRef = FontId | `custom:${string}`;

export const CORNER_RADII = ['square', 'soft', 'round'] as const;
export type CornerRadius = (typeof CORNER_RADII)[number];

/**
 * Look of the generated site. Missing on a project means the built-in default
 * (dark header band, blue primary). Older saves with no style are pinned
 * to the old orange default by migration, so they render unchanged.
 */
export interface SiteStyle {
  /** Brand color for links, buttons, and labels: the primary color. */
  primary: string;
  /** Page background behind the copy. */
  background: string;
  /** Body text color. */
  text: string;
  /** Top bar, home-page band, and footer. */
  header: string;
  headingFont: FontRef;
  bodyFont: FontRef;
  /** Google fonts added by name, kept as a small library for both slots. */
  customFonts?: CustomFont[];
  radius: CornerRadius;
}

export const COLOR_MODES = ['light', 'dark'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** The four colors a design's Light/Dark palette sets. Nothing else moves. */
export interface ColorPalette {
  primary: string;
  background: string;
  text: string;
  header: string;
}

export const PRESET_IDS = ['classic', 'editorial', 'gallery', 'index', 'idesign', 'darkroom'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** Site-level fiddles inside one design. Absolute values; switching designs
 *  does not carry them, switching back restores them. */
export type DesignTokens = Partial<SiteStyle>;

export interface SlotChoices {
  nav: 'top-bar' | 'quiet-ruled' | 'minimal-corner' | 'table-row' | 'frosted-slim' | 'quiet';
  intro: 'band' | 'statement' | 'exhibition' | 'spec-sheet' | 'centered-statement' | 'photo-statement';
  listing: 'cards' | 'index' | 'offset' | 'table' | 'tiles' | 'photo-grid';
  caseStudy: 'reading-column' | 'bleed-breaks' | 'spec-rail' | 'centered-column' | 'photo-bleed';
}

/** How an image sits on the page. A preset names its default; a per-element
 *  override that differs from that default wins. */
export type ImageTreatment = 'plain' | 'framed' | 'field';

/** Per-element style fiddles inside one design. Absolute values, keyed by
 *  stable block id in the stash. Only properties the person changed are
 *  stored; missing means the design's own value. */
export interface ElementOverride {
  fontSize?: number; // px, base text size (headings scale from it)
  tracking?: number; // em
  leading?: number; // unitless line-height
  align?: 'left' | 'center' | 'right';
  color?: string; // hex
  spaceBefore?: number; // px
  spaceAfter?: number; // px
  background?: string; // hex, section/card background
  paddingTop?: number; // px
  paddingBottom?: number; // px
  bleed?: boolean; // full-width background on wide screens
  radius?: number; // px, image/card/section corners
  borderWidth?: number; // px, image border (0 = none)
  borderColor?: string; // hex
  treatment?: ImageTreatment;
  captionSize?: number; // px
  captionItalic?: boolean;
  captionAlign?: 'left' | 'center' | 'right';
}
export type ElementOverrideKey = keyof ElementOverride;

/** One design's stash: everything that belongs to the design, not the content. */
export interface DesignStash {
  presetId: PresetId;
  /** Pinned preset version this site was built with. */
  presetVersion: number;
  /** Light or dark colors for this design. Absent on older saves; inferred
   *  from the saved background so nothing changes visually on load. */
  mode?: ColorMode;
  tokens: DesignTokens;
  slots: SlotChoices;
  /** Per-element overrides by stable block id (see inspector.ts). They
   *  reset on switching designs and restore on switching back. */
  elements: Record<string, ElementOverride>;
}

export interface SiteProject {
  version: 1;
  settings: SiteSettings;
  pages: PageDraft[];
  /** Effective style of the active design, kept in sync for older readers.
   *  The design state below is the source of truth. */
  style?: SiteStyle;
  activeDesignId?: PresetId;
  designs?: Partial<Record<PresetId, DesignStash>>;
}

/** Map of "slug/imageId" -> file. */
export type ImageStore = Record<string, ImageFile>;

/** A generated output file. */
export interface OutFile {
  path: string; // POSIX, no leading slash
  content: string | Uint8Array;
}
