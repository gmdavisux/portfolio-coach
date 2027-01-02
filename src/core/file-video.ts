// File downloads and click-to-play videos: the size limit, plain labels,
// and YouTube/Vimeo address parsing. Shared by the editor, the renderer,
// and migration, so a stored block is judged the same way everywhere.
// The network calls here resolve a Vimeo vanity address and fetch the
// provider's cover image once, and only when the editor asks (the user
// pasted and applied the address). The cover bytes are stored locally;
// preview and published pages never hotlink the provider.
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

export const VIDEO_RESOLVE_ERROR =
  'Could not look up that Vimeo address. It may be private, or the connection failed. Paste the numeric address from the video page, like https://vimeo.com/123456789. Nothing was changed.';

/** First path parts that are Vimeo's own pages, never a username. */
const VIMEO_RESERVED = new Set([
  'about', 'blog', 'categories', 'channels', 'groups', 'help', 'join',
  'log_in', 'ondemand', 'search', 'settings', 'showcase', 'upgrade',
  'upload', 'users', 'watch',
]);
const VIMEO_SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/**
 * A Vimeo vanity address — vimeo.com/<username>/<video-slug> — carries no
 * numeric id, so it cannot be embedded as pasted. Returns the canonical
 * vanity address (share parameters dropped) when the pasted text is that
 * form, else null. Resolving it needs Vimeo's oEmbed lookup; see
 * resolveVideoAddress.
 */
export function vimeoVanityUrl(raw: string): string | null {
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
  if (host !== 'vimeo.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  const [user, slug] = parts;
  if (VIMEO_RESERVED.has(user.toLowerCase())) return null;
  if (!VIMEO_SLUG.test(user) || !VIMEO_SLUG.test(slug)) return null;
  if (VIMEO_ID.test(user) || VIMEO_ID.test(slug)) return null;
  return `https://vimeo.com/${user}/${slug}`;
}

export type ResolvedVideoAddress =
  | { parsed: ParsedVideo | null; url: string; thumbnailUrl?: string }
  | { error: string };

type OEmbedFetch = (input: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * A pasted address, ready to store. Numeric, unlisted, player, and
 * YouTube forms parse locally with no network. A Vimeo vanity address is
 * resolved through Vimeo's oEmbed endpoint — the one moment the pasted
 * address is sent to Vimeo — and comes back as the canonical numeric
 * address, which is what gets stored, plus the cover thumbnail address
 * from the same reply so the cover fetch needs no second lookup. A
 * failed lookup (offline, private, no such video) is a plain refusal;
 * nothing is guessed.
 */
export async function resolveVideoAddress(
  raw: string,
  fetchFn: OEmbedFetch = (input) => fetch(input),
): Promise<ResolvedVideoAddress> {
  const text = raw.trim();
  if (!text) return { parsed: null, url: '' };
  const parsed = parseVideoUrl(text);
  if (parsed) return { parsed, url: text };
  const vanity = vimeoVanityUrl(text);
  if (!vanity) return { error: VIDEO_URL_ERROR };
  try {
    const res = await fetchFn(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(vanity)}&width=1280`);
    if (!res.ok) return { error: VIDEO_RESOLVE_ERROR };
    const data = await res.json() as { html?: unknown; thumbnail_url?: unknown };
    const html = typeof data?.html === 'string' ? data.html : '';
    const m = /player\.vimeo\.com\/video\/(\d{5,15})(?:[?"'&]|$)/.exec(html);
    if (!m) return { error: VIDEO_RESOLVE_ERROR };
    const hash = /[?&]h=([A-Za-z0-9]{6,20})/.exec(html)?.[1];
    const video: ParsedVideo = {
      provider: 'vimeo', videoId: m[1],
      ...(hash && VIMEO_HASH.test(hash) ? { hash } : {}),
    };
    const thumbnailUrl = typeof data?.thumbnail_url === 'string' ? data.thumbnail_url : undefined;
    return { parsed: video, url: videoWatchUrl(video), ...(thumbnailUrl ? { thumbnailUrl } : {}) };
  } catch {
    return { error: VIDEO_RESOLVE_ERROR };
  }
}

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

// ---------- provider cover fetch ----------

/** Which video a cover state belongs to: "youtube:<id>" / "vimeo:<id>".
 *  The unlisted hash is not part of it; the cover is the same video's. */
export function videoCoverIdentity(v: Pick<ParsedVideo, 'provider' | 'videoId'>): string {
  return `${v.provider}:${v.videoId}`;
}

const COVER_IDENTITY = /^(youtube:[A-Za-z0-9_-]{6,20}|vimeo:\d{5,15})$/;
export const validCoverIdentity = (s: unknown): s is string =>
  typeof s === 'string' && COVER_IDENTITY.test(s);

/**
 * Should applying this address fetch the provider's cover? Yes when the
 * block has no cover of the person's own: a fresh block, a fetched cover
 * belonging to a different video (it is replaced), a cover removed by
 * hand for a different video, or a fetched cover whose bytes went
 * missing. No when a custom cover exists (older saves: cover bytes with
 * no recorded source count as custom), when the fetched cover already
 * matches this video, or when the person removed the cover for this
 * exact video — removing sticks until the address changes to another
 * video.
 */
export function shouldFetchVideoCover(
  block: Pick<VideoBlock, 'coverSource' | 'coverFor'>,
  parsed: ParsedVideo,
  hasCoverBytes: boolean,
): boolean {
  const identity = videoCoverIdentity(parsed);
  if (block.coverSource === 'custom') return false;
  if (block.coverSource === 'none') return block.coverFor !== identity;
  if (block.coverSource === 'provider')
    return block.coverFor !== identity || !hasCoverBytes;
  return !hasCoverBytes; // older save: bytes present means their own cover
}

export interface FetchedCover { ext: string; data: Uint8Array }

type CoverFetch = (input: string) => Promise<{
  ok: boolean;
  headers?: { get(name: string): string | null };
  json?: () => Promise<unknown>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
}>;

/** A cover bigger than this is not a thumbnail; refuse rather than store it. */
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const COVER_EXTS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/avif': 'avif',
};

/** Only the provider's own image CDN is fetched, whatever oEmbed said. */
function trustedThumbnailUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.hostname !== 'i.vimeocdn.com') return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchCoverImage(url: string, fetchFn: CoverFetch): Promise<FetchedCover | null> {
  const res = await fetchFn(url);
  if (!res.ok || !res.arrayBuffer) return null;
  const type = (res.headers?.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = COVER_EXTS[type];
  if (!ext) return null;
  const declared = Number(res.headers?.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_COVER_BYTES) return null;
  const data = new Uint8Array(await res.arrayBuffer());
  if (!data.length || data.length > MAX_COVER_BYTES) return null;
  return { ext, data };
}

/**
 * The provider's cover image, fetched once when the address is applied
 * so it can be stored in the project and published as a local file.
 * YouTube thumbnails live at a predictable address (maxresdefault,
 * falling back to hqdefault, which always exists). Vimeo's comes from
 * oEmbed's thumbnail_url — passed in when the vanity lookup already
 * fetched it, looked up here otherwise. Any failure returns null; the
 * caller keeps the video and shows the plain field with a note.
 */
export async function fetchVideoCover(
  parsed: ParsedVideo,
  opts: { thumbnailUrl?: string; fetchFn?: CoverFetch; timeoutMs?: number } = {},
): Promise<FetchedCover | null> {
  const fetchFn: CoverFetch = opts.fetchFn ?? ((input) => fetch(input));
  const work = (async (): Promise<FetchedCover | null> => {
    if (parsed.provider === 'youtube') {
      for (const name of ['maxresdefault', 'hqdefault']) {
        const cover = await fetchCoverImage(
          `https://i.ytimg.com/vi/${parsed.videoId}/${name}.jpg`, fetchFn);
        if (cover) return cover;
      }
      return null;
    }
    let thumb = opts.thumbnailUrl ? trustedThumbnailUrl(opts.thumbnailUrl) : null;
    if (!thumb) {
      const res = await fetchFn(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(videoWatchUrl(parsed))}&width=1280`);
      if (!res.ok || !res.json) return null;
      const data = await res.json() as { thumbnail_url?: unknown };
      thumb = typeof data?.thumbnail_url === 'string' ? trustedThumbnailUrl(data.thumbnail_url) : null;
      if (!thumb) return null;
    }
    return fetchCoverImage(thumb, fetchFn);
  })();
  try {
    return await Promise.race([
      work,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), opts.timeoutMs ?? 15_000)),
    ]);
  } catch {
    return null;
  }
}

export function videoCoverFetchNote(provider: VideoProvider): string {
  return `Could not fetch the ${providerLabel(provider)} cover image. The video was added; a plain field shows instead. You can add your own cover.`;
}
