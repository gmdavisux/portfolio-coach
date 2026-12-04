// Shared types for Portfolio Coach v0. Matches "schemaVersion 1" in the Notion plan.

export type PageType = 'home' | 'about' | 'caseStudy' | 'contact';
export const PAGE_TYPES: readonly PageType[] = ['home', 'about', 'caseStudy', 'contact'];

export const WIDTHS = ['full', 'half', 'third'] as const;
/** Block width at desktop size (full / half / third of the row). Always full on mobile. */
export type Width = (typeof WIDTHS)[number];

export interface Section {
  heading: string | null;
  body: string; // limited Markdown
  /** Optional. Missing means full. */
  width?: Width;
}

export const IMAGE_PURPOSES = ['hero', 'inline', 'gallery'] as const;
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

export interface ImageSlot {
  id: string;
  suggestedShot: string;
  /** Exactly one of hero, inline, or gallery. */
  purpose: ImagePurpose;
  /** Optional notes about the shot. Used when an AI writes a paragraph in "purpose". */
  description?: string;
  /** Optional. Missing means full (gallery images: third). Ignored for hero images. */
  width?: Width;
  alt: string;
  sectionIndex: number;
  optional: boolean;
}

export interface Fact {
  label: string;
  value: string;
}

/** The hand-back block the AI returns (```portfolio-page). */
export interface PortfolioPageV1 {
  schemaVersion: 1;
  pageType: PageType;
  slug: string;
  title: string;
  metaDescription: string;
  navLabel: string;
  includeInNav: boolean;
  sections: Section[];
  images: ImageSlot[];
  openQuestions: string[];
  assumptions: string[];
  facts: Fact[];
}

/** An image file the user attached to a placeholder. */
export interface ImageFile {
  /** File extension without dot, e.g. "jpg". */
  ext: string;
  /** Raw bytes. */
  data: Uint8Array;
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
}

export interface SiteSettings {
  /** Public base URL, used for the sitemap and canonical links, e.g. https://jane.github.io */
  siteUrl: string;
}

export interface SiteProject {
  version: 1;
  settings: SiteSettings;
  pages: PageDraft[];
}

/** Map of "slug/imageId" -> file. */
export type ImageStore = Record<string, ImageFile>;

/** A generated output file. */
export interface OutFile {
  path: string; // POSIX, no leading slash
  content: string | Uint8Array;
}
