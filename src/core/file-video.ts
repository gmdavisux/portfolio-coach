// File downloads and click-to-play videos: the size limit, plain labels,
// and YouTube/Vimeo address parsing. Pure functions, shared by the editor,
// the renderer, and migration, so a stored block is judged the same way
// everywhere.
import type { VideoBlock, VideoProvider } from './types.ts';

/**
 * Largest downloadable file, 10 MB. The bytes live in the browser's
 * IndexedDB beside the images, and ride in the published zip and the
 * project file; past this size a portfolio download stops being a
 * handout and starts being a burden on every copy. Bigger files belong
 * behind a link in the text.
 */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_LABEL = '10 MB';

export const fileTooLarge = (size: number): boolean => size > MAX_FILE_BYTES;

export function fileTooLargeMessage(name: string, size: number): string {
  return `"${name}" is ${formatFileSize(size)}. Downloads are limited to ${MAX_FILE_LABEL}, because the file is stored in this browser and copied into the published site. Link to a bigger file from the text instead. Nothing was changed.`;
}

/** "840 B", "12 KB", "1.2 MB" — one decimal at most, no trailing .0. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u += 1; }
  const text = v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
  return `${text} ${units[u]}`;
}

const TYPE_LABELS: Record<string, string> = {
  pdf: 'PDF', doc: 'Word document', docx: 'Word document', odt: 'Document',
  xls: 'Spreadsheet', xlsx: 'Spreadsheet', ods: 'Spreadsheet', csv: 'CSV spreadsheet',
  ppt: 'Slides', pptx: 'Slides', odp: 'Slides', txt: 'Text file', md: 'Text file',
  rtf: 'Document', zip: 'Zip file', mp3: 'Audio', wav: 'Audio', m4a: 'Audio',
  mp4: 'Video', mov: 'Video', epub: 'Ebook', pages: 'Pages document',
  numbers: 'Numbers spreadsheet', key: 'Keynote slides', fig: 'Figma file',
  sketch: 'Sketch file', ai: 'Illustrator file', psd: 'Photoshop file',
  indd: 'InDesign file', dwg: 'CAD drawing', step: 'CAD file', stp: 'CAD file',
  stl: '3D model', obj: '3D model',
};

/** Plain type label for the download card: "PDF", "Word document", or the extension itself. */
export function fileTypeLabel(ext: string): string {
  const e = ext.trim().toLowerCase().replace(/^\./, '');
  if (!e) return 'File';
  return TYPE_LABELS[e] ?? e.toUpperCase();
}

/** Extension (no dot, lowercase) from a file name; '' when there is none. */
export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,12})$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

// ---------- video addresses ----------

export interface ParsedVideo {
  provider: VideoProvider;
  videoId: string;
  hash?: string;
}

const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;
const VIMEO_ID = /^\d{5,15}$/;
const VIMEO_HASH = /^[A-Za-z0-9]{6,20}$/;

/**
 * A YouTube or Vimeo address, parsed to provider + id, or null when it is
 * not one we can embed. Accepts watch, shorts, live, embed and youtu.be
 * forms (with or without scheme or www), and vimeo.com/<id>, its unlisted
 * /<id>/<hash> form, and player.vimeo.com/video/<id>. Anything else —
 * another site, a channel page, a playlist with no video — is refused, so
 * the editor can say so plainly instead of embedding a guess.
 */
export function parseVideoUrl(raw: string): ParsedVideo | null {
  const text = raw.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const parts = url.pathname.split('/').filter(Boolean);
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (parts[0] === 'watch' && v && YT_ID.test(v)) return { provider: 'youtube', videoId: v };
    if (['shorts', 'live', 'embed', 'v'].includes(parts[0]) && parts[1] && YT_ID.test(parts[1]))
      return { provider: 'youtube', videoId: parts[1] };
    return null;
  }
  if (host === 'youtu.be') {
    return parts[0] && YT_ID.test(parts[0]) ? { provider: 'youtube', videoId: parts[0] } : null;
  }
  if (host === 'vimeo.com') {
    // /<id>, /<id>/<hash> (unlisted), and channel/group paths ending in the id.
    const idAt = parts.findIndex((p) => VIMEO_ID.test(p));
    if (idAt < 0) return null;
    const hash = parts[idAt + 1];
    return {
      provider: 'vimeo', videoId: parts[idAt],
      ...(hash && VIMEO_HASH.test(hash) ? { hash } : {}),
    };
  }
  if (host === 'player.vimeo.com' && parts[0] === 'video' && parts[1] && VIMEO_ID.test(parts[1])) {
    const h = url.searchParams.get('h');
    return { provider: 'vimeo', videoId: parts[1], ...(h && VIMEO_HASH.test(h) ? { hash: h } : {}) };
  }
  return null;
}

export const VIDEO_URL_ERROR =
  'That is not a YouTube or Vimeo video address. Paste the address from the video page, like https://www.youtube.com/watch?v=… or https://vimeo.com/123456789. Nothing was changed.';

/** True when a stored block still names an embeddable video (migration's check). */
export function validStoredVideo(v: Pick<VideoBlock, 'provider' | 'videoId' | 'hash'>): boolean {
  if (v.provider === 'youtube') return YT_ID.test(v.videoId);
  if (v.provider === 'vimeo')
    return VIMEO_ID.test(v.videoId) && (v.hash === undefined || VIMEO_HASH.test(v.hash));
  return false;
}

/**
 * The player address built when (and only when) the visitor clicks play.
 * YouTube goes through youtube-nocookie; Vimeo gets dnt=1 (do not track).
 * Autoplay is on because the click was the play press.
 */
export function videoEmbedUrl(v: Pick<VideoBlock, 'provider' | 'videoId' | 'hash'>): string {
  if (v.provider === 'youtube')
    return `https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&rel=0`;
  const h = v.hash ? `h=${v.hash}&` : '';
  return `https://player.vimeo.com/video/${v.videoId}?${h}autoplay=1&dnt=1`;
}

/** The video's page on the provider, for the no-script fallback link. */
export function videoWatchUrl(v: Pick<VideoBlock, 'provider' | 'videoId' | 'hash'>): string {
  if (v.provider === 'youtube') return `https://www.youtube.com/watch?v=${v.videoId}`;
  return `https://vimeo.com/${v.videoId}${v.hash ? `/${v.hash}` : ''}`;
}

export const providerLabel = (p: VideoProvider): string => (p === 'youtube' ? 'YouTube' : 'Vimeo');
