import type { PortfolioPageV1 } from './types.ts';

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
