// Slice B: file download blocks and click-to-play video blocks.
import { describe, expect, it } from 'vitest';
import { pageBlocks } from '../src/core/blocks.ts';
import {
  insertFile, insertVideo, moveBlock, setBlockWidth, setFileMeta, setMediaCaption, setVideoUrl,
} from '../src/core/edit.ts';
import {
  MAX_FILE_BYTES, VIDEO_RESOLVE_ERROR, fetchVideoCover, fileTooLargeMessage, formatFileSize,
  parseVideoUrl, resolveVideoAddress, shouldFetchVideoCover, videoCoverFetchNote,
  videoEmbedUrl, vimeoVanityUrl,
} from '../src/core/file-video.ts';
import { extractHandback } from '../src/core/extract.ts';
import { mergeRevision } from '../src/core/merge.ts';
import { migrateProject } from '../src/core/migrate.ts';
import { buildRevisePrompt } from '../src/core/prompt.ts';
import { makeProjectFile, parseProjectFile } from '../src/core/project-file.ts';
import { removeFileBlock, removeVideoBlock } from '../src/core/remove.ts';
import { buildSite, renderPage } from '../src/core/render.ts';
import { filledExample } from './helpers.ts';
import type { ImageStore, PortfolioPageV1, SiteProject } from '../src/core/types.ts';

const csOf = (p: SiteProject) => p.pages.find((d) => d.pageType === 'caseStudy')!;
const pageOf = (p: SiteProject): PortfolioPageV1 => csOf(p).content!;

/** Example project with a file block (bytes attached) and a video block (cover attached). */
function withMedia() {
  const project = filledExample();
  const draft = csOf(project);
  let page = pageOf(project);
  const f = insertFile(page, page.sections.length);
  page = setFileMeta(f.page, f.index, { name: 'Capability Sheet.pdf', size: 1_258_291 }).page;
  page = setMediaCaption(page, 'file', f.index, 'The one-page version').page;
  const v = insertVideo(page, page.sections.length);
  page = setVideoUrl(v.page, v.index, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=4').page;
  page = setMediaCaption(page, 'video', v.index, 'The loop in use').page;
  draft.content = page;
  const pdf = new Uint8Array([37, 80, 68, 70, 45, 49]); // %PDF-1
  const cover = new Uint8Array([137, 80, 78, 71]);
  const bySlug: ImageStore = {
    [`${page.slug}/${f.id}`]: { ext: 'pdf', data: pdf },
    [`${page.slug}/${v.id}-cover`]: { ext: 'png', data: cover },
  };
  const byDraft: Record<string, { ext: string; data: Uint8Array }> = {
    [`${draft.id}/${f.id}`]: { ext: 'pdf', data: pdf },
    [`${draft.id}/${v.id}-cover`]: { ext: 'png', data: cover },
  };
  return { project, draft, page, fileId: f.id, videoId: v.id, pdf, cover, bySlug, byDraft };
}

describe('video address parsing', () => {
  it('accepts YouTube watch, shorts, live, embed and youtu.be forms', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'youtu.be/dQw4w9WgXcQ',
    ]) expect(parseVideoUrl(url), url).toEqual({ provider: 'youtube', videoId: 'dQw4w9WgXcQ' });
  });

  it('accepts Vimeo, unlisted hash, and player forms', () => {
    expect(parseVideoUrl('https://vimeo.com/123456789')).toEqual({ provider: 'vimeo', videoId: '123456789' });
    expect(parseVideoUrl('https://vimeo.com/123456789/abcdef1234'))
      .toEqual({ provider: 'vimeo', videoId: '123456789', hash: 'abcdef1234' });
    expect(parseVideoUrl('https://player.vimeo.com/video/123456789?h=abcdef1234'))
      .toEqual({ provider: 'vimeo', videoId: '123456789', hash: 'abcdef1234' });
  });

  it('refuses anything that is not an embeddable video', () => {
    for (const url of [
      '', 'not a url', 'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/@somechannel',
      'https://www.youtube.com/playlist?list=PL1234567890',
      'https://www.youtube.com/watch?v=',
      'https://vimeo.com/about', 'https://vimeo.com/channels/staffpicks',
      'javascript:alert(1)', 'ftp://youtube.com/watch?v=dQw4w9WgXcQ',
    ]) expect(parseVideoUrl(url), url).toBeNull();
  });

  it('builds privacy-respecting embed addresses', () => {
    expect(videoEmbedUrl({ provider: 'youtube', videoId: 'dQw4w9WgXcQ' }))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0');
    expect(videoEmbedUrl({ provider: 'vimeo', videoId: '123456789' }))
      .toBe('https://player.vimeo.com/video/123456789?autoplay=1&dnt=1');
    expect(videoEmbedUrl({ provider: 'vimeo', videoId: '123456789', hash: 'abcdef1234' }))
      .toBe('https://player.vimeo.com/video/123456789?h=abcdef1234&autoplay=1&dnt=1');
  });

  it('setVideoUrl refuses plainly and changes nothing', () => {
    const { page } = withMedia();
    const res = setVideoUrl(page, 0, 'https://example.com/video/1');
    expect(res.error).toMatch(/not a YouTube or Vimeo video address/);
    expect(res.page).toBe(page);
  });

  it('recognizes Vimeo vanity addresses, share parameters dropped', () => {
    expect(vimeoVanityUrl('https://vimeo.com/donhertzfeldt/papertrail?share=copy&fl=cl&fe=ci'))
      .toBe('https://vimeo.com/donhertzfeldt/papertrail');
    expect(vimeoVanityUrl('vimeo.com/some-user/my_video-2')).toBe('https://vimeo.com/some-user/my_video-2');
    for (const url of [
      'https://vimeo.com/123456789', 'https://vimeo.com/123456789/abcdef1234',
      'https://vimeo.com/donhertzfeldt', 'https://vimeo.com/channels/staffpicks',
      'https://vimeo.com/about/team', 'https://player.vimeo.com/video/123456789',
      'https://example.com/donhertzfeldt/papertrail',
    ]) expect(vimeoVanityUrl(url), url).toBeNull();
  });

  it('resolves a vanity address through oEmbed to the canonical numeric form', async () => {
    const calls: string[] = [];
    const fetchFn = async (input: string) => {
      calls.push(input);
      return {
        ok: true,
        json: async () => ({
          html: '<iframe src="https://player.vimeo.com/video/1234190827?app_id=122963" width="640"></iframe>',
          thumbnail_url: 'https://i.vimeocdn.com/video/2210099538-d_1280?region=us',
        }),
      };
    };
    const res = await resolveVideoAddress(
      'https://vimeo.com/donhertzfeldt/papertrail?share=copy&fl=cl&fe=ci', fetchFn);
    expect(calls).toEqual([
      'https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2Fdonhertzfeldt%2Fpapertrail&width=1280',
    ]);
    expect(res).toEqual({
      parsed: { provider: 'vimeo', videoId: '1234190827' },
      url: 'https://vimeo.com/1234190827',
      thumbnailUrl: 'https://i.vimeocdn.com/video/2210099538-d_1280?region=us',
    });
    // Stored exactly like a pasted numeric address.
    const { page } = withMedia();
    if (!('url' in res)) throw new Error('expected a resolved address');
    const stored = setVideoUrl(page, 0, res.url);
    expect(stored.error).toBeUndefined();
    expect(stored.page.videos![0]).toMatchObject({
      provider: 'vimeo', videoId: '1234190827', url: 'https://vimeo.com/1234190827',
    });
  });

  it('numeric, unlisted, player, and YouTube forms never touch the network', async () => {
    const fetchFn = async () => { throw new Error('network must not be called'); };
    for (const url of [
      'https://vimeo.com/123456789',
      'https://vimeo.com/123456789/abcdef1234',
      'https://player.vimeo.com/video/123456789?h=abcdef1234',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      '',
    ]) {
      const res = await resolveVideoAddress(url, fetchFn);
      expect('error' in res, url).toBe(false);
    }
    const bad = await resolveVideoAddress('https://vimeo.com/channels/staffpicks', fetchFn);
    expect(bad).toEqual({ error: expect.stringMatching(/not a YouTube or Vimeo/) });
  });

  it('a failed lookup refuses plainly: offline, private, or no player in the reply', async () => {
    const vanity = 'https://vimeo.com/donhertzfeldt/papertrail';
    const offline = await resolveVideoAddress(vanity, async () => { throw new Error('offline'); });
    expect(offline).toEqual({ error: VIDEO_RESOLVE_ERROR });
    const priv = await resolveVideoAddress(vanity, async () => ({
      ok: false, json: async () => ({}),
    }));
    expect(priv).toEqual({ error: VIDEO_RESOLVE_ERROR });
    const empty = await resolveVideoAddress(vanity, async () => ({
      ok: true, json: async () => ({ html: '<p>no player</p>' }),
    }));
    expect(empty).toEqual({ error: VIDEO_RESOLVE_ERROR });
    expect(VIDEO_RESOLVE_ERROR).toMatch(/Nothing was changed/);
  });
});

describe('provider cover fetch', () => {
  const jpeg = (bytes = [255, 216, 255, 224]) => ({
    ok: true,
    headers: { get: (n: string) => (n === 'content-type' ? 'image/jpeg' : String(bytes.length)) },
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  });
  const notFound = {
    ok: false,
    headers: { get: () => 'image/jpeg' },
    arrayBuffer: async () => new ArrayBuffer(0),
  };

  it('fetches the YouTube maxres cover, stored as local bytes', async () => {
    const calls: string[] = [];
    const cover = await fetchVideoCover(
      { provider: 'youtube', videoId: 'dQw4w9WgXcQ' },
      { fetchFn: async (input) => { calls.push(input); return jpeg(); } });
    expect(calls).toEqual(['https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg']);
    expect(cover?.ext).toBe('jpg');
    expect([...cover!.data]).toEqual([255, 216, 255, 224]);
  });

  it('falls back to hqdefault when maxres does not exist', async () => {
    const calls: string[] = [];
    const cover = await fetchVideoCover(
      { provider: 'youtube', videoId: 'dQw4w9WgXcQ' },
      { fetchFn: async (input) => { calls.push(input); return input.includes('maxres') ? notFound : jpeg([1, 2]); } });
    expect(calls).toEqual([
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    ]);
    expect([...cover!.data]).toEqual([1, 2]);
  });

  it('a failed fetch is null, never a guess: offline, non-image, oversize', async () => {
    const yt = { provider: 'youtube', videoId: 'dQw4w9WgXcQ' } as const;
    expect(await fetchVideoCover(yt, { fetchFn: async () => { throw new Error('offline'); } })).toBeNull();
    expect(await fetchVideoCover(yt, {
      fetchFn: async () => ({
        ok: true,
        headers: { get: () => 'text/html' },
        arrayBuffer: async () => new Uint8Array([60]).buffer,
      }),
    })).toBeNull();
    expect(await fetchVideoCover(yt, {
      fetchFn: async () => ({
        ok: true,
        headers: { get: (n: string) => (n === 'content-type' ? 'image/jpeg' : String(9 * 1024 * 1024)) },
        arrayBuffer: async () => new ArrayBuffer(0),
      }),
    })).toBeNull();
    expect(videoCoverFetchNote('youtube')).toMatch(/Could not fetch the YouTube cover image\. The video was added/);
  });

  it('Vimeo cover reuses the vanity lookup thumbnail, no second oEmbed', async () => {
    const calls: string[] = [];
    const cover = await fetchVideoCover(
      { provider: 'vimeo', videoId: '1234190827' },
      {
        thumbnailUrl: 'https://i.vimeocdn.com/video/2210099538-d_1280?region=us',
        fetchFn: async (input) => { calls.push(input); return jpeg(); },
      });
    expect(calls).toEqual(['https://i.vimeocdn.com/video/2210099538-d_1280?region=us']);
    expect(cover?.ext).toBe('jpg');
  });

  it('numeric Vimeo looks up oEmbed at 1280 wide, hash included', async () => {
    const calls: string[] = [];
    const cover = await fetchVideoCover(
      { provider: 'vimeo', videoId: '123456789', hash: 'abcdef1234' },
      {
        fetchFn: async (input) => {
          calls.push(input);
          if (input.includes('oembed')) {
            return {
              ok: true,
              json: async () => ({ thumbnail_url: 'https://i.vimeocdn.com/video/99-d_1280' }),
            };
          }
          return jpeg();
        },
      });
    expect(calls).toEqual([
      'https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F123456789%2Fabcdef1234&width=1280',
      'https://i.vimeocdn.com/video/99-d_1280',
    ]);
    expect(cover).not.toBeNull();
  });

  it('refuses a thumbnail address off the provider CDN', async () => {
    const calls: string[] = [];
    const cover = await fetchVideoCover(
      { provider: 'vimeo', videoId: '123456789' },
      {
        thumbnailUrl: 'https://evil.example.com/cover.jpg',
        fetchFn: async (input) => {
          calls.push(input);
          return { ok: true, json: async () => ({ thumbnail_url: 'https://evil.example.com/cover.jpg' }) };
        },
      });
    expect(cover).toBeNull();
    expect(calls.every((c) => !c.includes('evil.example.com'))).toBe(true);
  });

  it('decides fetch by cover origin: custom protected, removal sticks per video', () => {
    const yt = { provider: 'youtube', videoId: 'dQw4w9WgXcQ' } as const;
    const other = { provider: 'vimeo', videoId: '123456789' } as const;
    // Fresh block, or older save with no cover bytes: fetch.
    expect(shouldFetchVideoCover({}, yt, false)).toBe(true);
    // Older save with cover bytes: their own cover, never replaced.
    expect(shouldFetchVideoCover({}, yt, true)).toBe(false);
    expect(shouldFetchVideoCover({ coverSource: 'custom' }, other, true)).toBe(false);
    // Fetched cover for this video: no refetch; another video: replace.
    expect(shouldFetchVideoCover({ coverSource: 'provider', coverFor: 'youtube:dQw4w9WgXcQ' }, yt, true)).toBe(false);
    expect(shouldFetchVideoCover({ coverSource: 'provider', coverFor: 'youtube:dQw4w9WgXcQ' }, other, true)).toBe(true);
    // Fetched cover bytes missing: refetch on re-apply.
    expect(shouldFetchVideoCover({ coverSource: 'provider', coverFor: 'youtube:dQw4w9WgXcQ' }, yt, false)).toBe(true);
    // Removed by hand: sticks for this video, another address fetches.
    expect(shouldFetchVideoCover({ coverSource: 'none', coverFor: 'youtube:dQw4w9WgXcQ' }, yt, false)).toBe(false);
    expect(shouldFetchVideoCover({ coverSource: 'none', coverFor: 'youtube:dQw4w9WgXcQ' }, other, false)).toBe(true);
  });

  it('migration keeps known cover origins and drops malformed ones', () => {
    const { project } = withMedia();
    const raw = structuredClone(project);
    const v = csOf(raw).content!.videos![0];
    v.coverSource = 'provider';
    v.coverFor = 'youtube:dQw4w9WgXcQ';
    let migrated = migrateProject(raw);
    expect(csOf(migrated).content!.videos![0]).toMatchObject({
      coverSource: 'provider', coverFor: 'youtube:dQw4w9WgXcQ',
    });
    const bad = structuredClone(project);
    const bv = csOf(bad).content!.videos![0];
    (bv as { coverSource?: string }).coverSource = 'stolen';
    bv.coverFor = 'https://evil.example.com/x.jpg';
    migrated = migrateProject(bad);
    expect(csOf(migrated).content!.videos![0].coverSource).toBeUndefined();
    expect(csOf(migrated).content!.videos![0].coverFor).toBeUndefined();
    const orphan = structuredClone(project);
    csOf(orphan).content!.videos![0].coverSource = 'none';
    migrated = migrateProject(orphan);
    expect(csOf(migrated).content!.videos![0].coverSource).toBeUndefined();
  });
});

describe('file size limit', () => {
  it('is 10 MB, refused plainly, boundary allowed', () => {
    const { page } = withMedia();
    expect(MAX_FILE_BYTES).toBe(10 * 1024 * 1024);
    expect(setFileMeta(page, 0, { name: 'big.pdf', size: MAX_FILE_BYTES }).error).toBeUndefined();
    const res = setFileMeta(page, 0, { name: 'big.pdf', size: MAX_FILE_BYTES + 1 });
    expect(res.error).toBe(fileTooLargeMessage('big.pdf', MAX_FILE_BYTES + 1));
    expect(res.error).toMatch(/limited to 10 MB/);
    expect(res.page).toBe(page);
  });

  it('formats sizes plainly', () => {
    expect(formatFileSize(840)).toBe('840 B');
    expect(formatFileSize(12_288)).toBe('12 KB');
    expect(formatFileSize(1_258_291)).toBe('1.2 MB');
    expect(formatFileSize(MAX_FILE_BYTES)).toBe('10 MB');
  });
});

describe('rendering', () => {
  it('renders the download card with name, type, size, action and caption', () => {
    const { project, page, bySlug } = withMedia();
    const html = renderPage(project, page, bySlug);
    expect(html).toContain('class="pc-file-card"');
    expect(html).toContain('href="../../files/pocket-loop/Capability-Sheet.pdf"');
    expect(html).toContain('download="Capability Sheet.pdf"');
    expect(html).toContain('Capability Sheet.pdf');
    expect(html).toContain('PDF · 1.2 MB');
    expect(html).toContain('Download</span>');
    expect(html).toContain('The one-page version');
  });

  it('renders click-to-play: cover, play button, no iframe, no provider fetch', () => {
    const { project, page, bySlug, videoId } = withMedia();
    const html = renderPage(project, page, bySlug);
    expect(html).toContain(`src="../../images/pocket-loop/${videoId}-cover.png"`);
    expect(html).toContain('class="pc-video-play"');
    expect(html).toContain('aria-label="Play video: The loop in use"');
    expect(html).toContain('data-pc-video-embed="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&amp;rel=0"');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('ytimg');
    expect(html).not.toContain('youtube.com/embed');
    // The click script is present and builds the iframe from the embed address.
    expect(html).toContain("document.createElement('iframe')");
    expect(html).toContain("getAttribute('data-pc-video-embed')");
    expect(html).toContain('Watch on YouTube');
  });

  it('without a cover, a plain field shows and nothing is fetched from the provider', () => {
    const { project, page } = withMedia();
    const html = renderPage(project, page, {});
    expect(html).toContain('pc-video-field');
    expect(html).toContain('YouTube video');
    expect(html).not.toContain('ytimg');
    expect(html).not.toContain('<iframe');
    // The missing download is a placeholder, not a dead link.
    expect(html).toContain('pc-file-missing');
    expect(html).not.toContain('class="pc-file-card" href');
  });

  it('preview offers Add file and Add video, with editable captions', () => {
    const { project, page, bySlug } = withMedia();
    const preview = renderPage(project, page, bySlug, { inlineCss: true, editable: true });
    expect(preview).toContain('data-pc-add="file">Add file</button>');
    expect(preview).toContain('data-pc-add="video">Add video</button>');
    expect(preview).toContain('data-pc-field="file-caption"');
    expect(preview).toContain('data-pc-field="video-caption"');
    expect(preview).toContain('data-pc-block="file"');
    expect(preview).toContain('data-pc-block="video"');
    const built = renderPage(project, page, bySlug);
    expect(built).not.toContain('data-pc-block=');
    expect(built).not.toContain('data-pc-add');
    expect(built).not.toContain('contenteditable');
  });

  it('preview empty media invites the direct gesture; built site has no edit hooks', () => {
    const project = filledExample();
    const page = insertVideo(insertFile(pageOf(project), 99).page, 99).page;
    csOf(project).content = page;
    const preview = renderPage(project, page, {}, { inlineCss: true, editable: true });
    // Empty image and file are keyboard-focusable browse targets.
    expect(preview).toMatch(/data-pc-empty-image="\d+" tabindex="0" role="button"/);
    expect(preview).toContain('Click to choose an image');
    expect(preview).toMatch(/data-pc-empty-file="\d+" tabindex="0" role="button"/);
    expect(preview).toContain('Click to choose a file. It will download from here.');
    // Empty video carries its own address field and error slot.
    expect(preview).toContain('data-pc-video-url-input="0"');
    expect(preview).toContain('data-testid="preview-video-url"');
    expect(preview).toContain('data-pc-video-url-apply="0"');
    expect(preview).toContain('data-pc-video-url-error="0"');
    const built = renderPage(project, page, {});
    expect(built).not.toContain('data-pc-empty-');
    expect(built).not.toContain('preview-video-url');
    expect(built).not.toContain('Click to choose');
    expect(built).toContain('role="img"');
  });

  it('preview video plays on the same click as the published page', () => {
    const { project, page, bySlug } = withMedia();
    const preview = renderPage(project, page, bySlug, { inlineCss: true, editable: true });
    expect(preview).toContain('class="pc-video-cover"');
    expect(preview).toContain('class="pc-video-play"');
    expect(preview).not.toContain('<iframe');
    // The click script no longer excludes editable blocks.
    expect(preview).toContain("closest('.pc-video-play')");
    expect(preview).not.toContain("btn.closest('[data-pc-block]')");
  });

  it('published zip carries the file bytes, the cover, and media CSS', () => {
    const { project, bySlug, pdf, cover, videoId } = withMedia();
    const { files, warnings } = buildSite(project, bySlug);
    const dl = files.find((f) => f.path === 'files/pocket-loop/Capability-Sheet.pdf');
    expect(dl).toBeTruthy();
    expect([...(dl!.content as Uint8Array)]).toEqual([...pdf]);
    const cov = files.find((f) => f.path === `images/pocket-loop/${videoId}-cover.png`);
    expect([...(cov!.content as Uint8Array)]).toEqual([...cover]);
    const css = files.find((f) => f.path === 'assets/site.css')!.content as string;
    expect(css).toContain('.pc-file-card{');
    expect(css).toContain('.pc-video-play{');
    expect(warnings.join(' ')).not.toMatch(/file download|video block/);
  });

  it('warns plainly when a download or video is still empty', () => {
    const project = filledExample();
    const page = pageOf(project);
    csOf(project).content = insertVideo(insertFile(page, 99).page, 99).page;
    const { warnings } = buildSite(project, {});
    expect(warnings.join(' ')).toMatch(/file download with no file yet/);
    expect(warnings.join(' ')).toMatch(/video block with no YouTube or Vimeo address yet/);
  });

  it('a project without file/video blocks publishes no media CSS or script', () => {
    const project = filledExample();
    const { files } = buildSite(project, {});
    const css = files.find((f) => f.path === 'assets/site.css')!.content as string;
    expect(css).not.toContain('.pc-file-card');
    expect(css).not.toContain('.pc-video');
    for (const f of files) {
      if (typeof f.content === 'string') {
        expect(f.content).not.toContain('pc-video-play');
        expect(f.content).not.toContain('data-pc-video-embed');
      }
    }
  });
});

describe('project file round-trip', () => {
  it('file bytes and cover survive export/import, block data intact', () => {
    const { project, draft, pdf, cover, fileId, videoId, byDraft } = withMedia();
    const bytes = makeProjectFile(project, byDraft, { owner: '', repo: '', branch: '', enablePages: true });
    const back = parseProjectFile(bytes);
    expect([...back.images[`${draft.id}/${fileId}`].data]).toEqual([...pdf]);
    expect(back.images[`${draft.id}/${fileId}`].ext).toBe('pdf');
    expect([...back.images[`${draft.id}/${videoId}-cover`].data]).toEqual([...cover]);
    const page = back.project.pages.find((d) => d.id === draft.id)!.content!;
    expect(page.files).toHaveLength(1);
    expect(page.files![0]).toMatchObject({ id: fileId, name: 'Capability Sheet.pdf', ext: 'pdf', size: 1_258_291, caption: 'The one-page version' });
    expect(page.videos).toHaveLength(1);
    expect(page.videos![0]).toMatchObject({ id: videoId, provider: 'youtube', videoId: 'dQw4w9WgXcQ', caption: 'The loop in use' });
  });
});

describe('AI revise protection', () => {
  it('the revise prompt never shows file/video blocks to the AI', () => {
    const { project, draft } = withMedia();
    const prompt = buildRevisePrompt(draft, project);
    expect(prompt).not.toContain('Capability Sheet.pdf');
    expect(prompt).not.toContain('dQw4w9WgXcQ');
    expect(prompt).not.toContain('"files"');
    expect(prompt).not.toContain('"videos"');
  });

  it('a revised reply cannot drop or alter them; echoed copies are ignored', () => {
    const { page } = withMedia();
    const incoming = structuredClone(page);
    delete incoming.files;
    delete incoming.videos;
    incoming.sections[1].body = 'Revised words.';
    const merged = mergeRevision(page, incoming, []);
    expect(merged.page.files).toEqual(page.files);
    expect(merged.page.videos).toEqual(page.videos);
    expect(merged.page.sections[1].body).toBe('Revised words.');

    // Even if a reply echoes files/videos (an old prompt), extract drops them.
    const reply = '```portfolio-page\n' + JSON.stringify({ ...incoming, files: page.files, videos: page.videos }) + '\n```';
    const r = extractHandback(reply, { expectedPageType: 'caseStudy' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.page.files).toBeUndefined();
      expect(r.page.videos).toBeUndefined();
      expect(r.warnings.join(' ')).not.toMatch(/files|videos/);
    }
  });
});

describe('ordering, width, removal, migration', () => {
  it('blocks render in inserted order and move among images', () => {
    const { page } = withMedia();
    const kinds = pageBlocks(page).map((b) => b.kind);
    expect(kinds.indexOf('file')).toBeLessThan(kinds.indexOf('video'));
    const moved = moveBlock(page, { kind: 'video', videoIndex: 0 }, { kind: 'file', fileIndex: 0 }, 'before');
    const after = pageBlocks(moved.page).map((b) => b.kind);
    expect(after.indexOf('video')).toBeLessThan(after.indexOf('file'));
    const wide = setBlockWidth(page, { kind: 'file', fileIndex: 0 }, 6);
    expect(wide.page.files![0].width).toBe(6);
  });

  it('remove deletes the block and records the removal', () => {
    const { page, fileId, videoId } = withMedia();
    const rf = removeFileBlock(page, 0);
    expect(rf.page.files).toBeUndefined();
    expect(rf.removal).toEqual({ kind: 'file', id: fileId });
    const rv = removeVideoBlock(page, 0);
    expect(rv.page.videos).toBeUndefined();
    expect(rv.removal).toEqual({ kind: 'video', id: videoId });
  });

  it('migration keeps valid blocks, drops broken ones, leaves absent lists absent', () => {
    const { project, page } = withMedia();
    const raw = structuredClone(project);
    const c = csOf(raw).content!;
    c.videos!.push({ id: 'video-bad', provider: 'youtube', videoId: '!!', url: 'x', sectionIndex: 0 });
    c.files!.push({ id: c.images[0].id, name: 'clash.pdf', ext: 'pdf', size: 3, sectionIndex: 0 });
    c.files![0].sectionIndex = 99;
    const migrated = migrateProject(raw);
    const mc = csOf(migrated).content!;
    expect(mc.videos).toHaveLength(1);
    expect(mc.files).toHaveLength(1);
    expect(mc.files![0].sectionIndex).toBe(mc.sections.length - 1);
    expect(mc.files![0].handAdded).toBe(true);
    expect(page.files).toHaveLength(1);

    const plain = migrateProject(filledExample());
    for (const d of plain.pages) {
      if (!d.content) continue;
      expect(d.content.files).toBeUndefined();
      expect(d.content.videos).toBeUndefined();
    }
  });
});
