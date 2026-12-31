// Removing an image or a text block from a page, and keeping the removal when the AI revises it.
//
// Images have stable ids, so removing one never moves another. Text blocks are positional
// (sections.<index>), so removing one renumbers the sections after it: the hand-edit list
// is renumbered with it, and images that sat on the removed block move to the block before.
// Each removal is also remembered on the draft, so a revised AI reply that brings the
// block back is trimmed (dropRemoved) before it is merged.
import { hasLede, mediaList, type MediaKind } from './blocks.ts';
import type { PortfolioPageV1, Removal } from './types.ts';

export interface RemoveResult {
  page: PortfolioPageV1;
  removal?: Removal;
  /** Where a hand-edit path (or conflict path) points after the removal; null when its field is gone. */
  mapPath: (path: string) => string | null;
  error?: string;
}

const pruneHeader = (p: PortfolioPageV1, kind: string, id: string | undefined) => {
  if (p.header && id) p.header.items = p.header.items.filter((i) => i.kind === 'field' || !(i.kind === kind && i.id === id));
};
const keepPath = (path: string): string | null => path;
const fail = (page: PortfolioPageV1, error: string): RemoveResult => ({ page, error, mapPath: keepPath });

const norm = (s: string | null) => (s ?? '').trim().toLowerCase();

/** Drop the sections at these indexes. Images on a dropped section move to the nearest section before it. */
function withoutSections(page: PortfolioPageV1, drop: Set<number>): PortfolioPageV1 {
  const p = structuredClone(page);
  const newIndex: number[] = [];
  let next = 0;
  page.sections.forEach((_, i) => { newIndex[i] = drop.has(i) ? Math.max(0, next - 1) : next++; });
  p.sections = page.sections.filter((_, i) => !drop.has(i)).map((s) => structuredClone(s));
  for (const kind of ['image', 'file', 'video'] as MediaKind[])
    for (const b of mediaList(p, kind)) b.sectionIndex = newIndex[b.sectionIndex] ?? 0;
  return p;
}

export function removeImage(page: PortfolioPageV1, index: number): RemoveResult {
  const im = page.images[index];
  if (!im) return fail(page, 'No such image.');
  const p = structuredClone(page);
  pruneHeader(p, 'image', im.id);
  p.images.splice(index, 1);
  return {
    page: p,
    removal: { kind: 'image', id: im.id },
    mapPath: (path) => (path.startsWith(`images.${im.id}.`) ? null : path),
  };
}

export function removeFileBlock(page: PortfolioPageV1, index: number): RemoveResult {
  const b = page.files?.[index];
  if (!b) return fail(page, 'No such file.');
  const p = structuredClone(page);
  pruneHeader(p, 'file', b.id);
  p.files!.splice(index, 1);
  if (!p.files!.length) delete p.files;
  return { page: p, removal: { kind: 'file', id: b.id }, mapPath: (path) => (path.startsWith(`files.${b.id}.`) ? null : path) };
}

export function removeVideoBlock(page: PortfolioPageV1, index: number): RemoveResult {
  const b = page.videos?.[index];
  if (!b) return fail(page, 'No such video.');
  const p = structuredClone(page);
  pruneHeader(p, 'video', b.id);
  p.videos!.splice(index, 1);
  if (!p.videos!.length) delete p.videos;
  return { page: p, removal: { kind: 'video', id: b.id }, mapPath: (path) => (path.startsWith(`videos.${b.id}.`) ? null : path) };
}

export function removeSection(page: PortfolioPageV1, index: number): RemoveResult {
  const s = page.sections[index];
  if (!s) return fail(page, 'No such text block.');
  if (index === 0 && hasLede(page)) return fail(page, 'The intro under the headline can be edited but not removed.');
  if (page.sections.length === 1) return fail(page, 'A page needs at least one block of text.');
  const pruned = withoutSections(page, new Set([index]));
  pruneHeader(pruned, 'text', s.id);
  return {
    page: pruned,
    removal: { kind: 'section', heading: s.heading, body: s.body },
    mapPath: (path) => {
      const m = /^sections\.(\d+)\.(.+)$/.exec(path);
      if (!m) return path;
      const n = Number(m[1]);
      if (n === index) return null;
      return n > index ? `sections.${n - 1}.${m[2]}` : path;
    },
  };
}

/** Trim a revised reply: leave out images, text blocks, and facts the user already removed. */
export function dropRemoved(incoming: PortfolioPageV1, removed: Removal[] = []): PortfolioPageV1 {
  if (!removed.length) return incoming;
  const ids = new Set(removed.flatMap((r) => (r.kind === 'image' ? [r.id] : [])));
  const gone = removed.filter((r) => r.kind === 'section');
  const drop = new Set<number>();
  incoming.sections.forEach((s, i) => {
    if (i === 0 && hasLede(incoming)) return;
    if (gone.some((r) => norm(r.body) === norm(s.body) || (!!r.heading && norm(r.heading) === norm(s.heading)))) drop.add(i);
  });
  if (drop.size >= incoming.sections.length) drop.clear();
  const p = withoutSections(incoming, drop);
  p.images = p.images.filter((im) => !ids.has(im.id));
  const fileIds = new Set(removed.flatMap((r) => (r.kind === 'file' ? [r.id] : [])));
  const videoIds = new Set(removed.flatMap((r) => (r.kind === 'video' ? [r.id] : [])));
  if (p.files) { p.files = p.files.filter((b) => !fileIds.has(b.id)); if (!p.files.length) delete p.files; }
  if (p.videos) { p.videos = p.videos.filter((b) => !videoIds.has(b.id)); if (!p.videos.length) delete p.videos; }
  const goneFacts = removed.filter((r) => r.kind === 'fact');
  if (goneFacts.length) {
    // A removed fact stays removed when the reply brings back the same
    // label, even with a reworded value. An empty label matches nothing:
    // a blank hand-added fact is never in an AI reply anyway.
    p.facts = p.facts.filter((f) => !goneFacts.some((r) =>
      (!!norm(r.label) && norm(r.label) === norm(f.label))
      || (norm(r.label) === norm(f.label) && norm(r.value) === norm(f.value) && !!norm(r.value))));
  }
  return p;
}
