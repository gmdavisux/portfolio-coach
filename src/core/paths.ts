import type { FileBlock, PortfolioPageV1 } from './types.ts';

/** Directory path for a page, relative to the site root, with trailing slash ("" for home). */
export function pageDir(p: Pick<PortfolioPageV1, 'pageType' | 'slug'>): string {
  if (p.pageType === 'home') return '';
  if (p.pageType === 'caseStudy') return `work/${p.slug}/`;
  return `${p.slug}/`;
}

/** Same as pageDir; used for display ("/work/x/"). */
export const pagePath = pageDir;

/** Prefix to get from a page back to the site root ("" or "../" or "../../"). */
export function rootPrefix(dir: string): string {
  const depth = dir.split('/').filter(Boolean).length;
  return '../'.repeat(depth);
}

export function imagePath(slug: string, id: string, ext: string): string {
  return `images/${slug}/${id}.${ext}`;
}

/** A download's published name: the original name, made safe for a path. */
export function safeFileName(name: string): string {
  const clean = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').replace(/^\.+/, '');
  return clean || 'download';
}

/**
 * Where a file block's bytes land in the published site:
 * files/<slug>/<original name>. Two downloads with the same name on one
 * page get -2, -3, ... in page order, so renderer and builder agree.
 */
export function filePath(page: Pick<PortfolioPageV1, 'slug' | 'files'>, block: FileBlock): string {
  const taken = new Set<string>();
  for (const b of page.files ?? []) {
    const base = safeFileName(b.name);
    const dot = base.lastIndexOf('.');
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot) : '';
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${stem}-${n}${ext}`;
    taken.add(name.toLowerCase());
    if (b === block || b.id === block.id) return `files/${page.slug}/${name}`;
  }
  return `files/${page.slug}/${safeFileName(block.name)}`;
}
