/** Non-destructive image crop: fractions of the full image, plus its
 *  natural width/height ratio so rendering needs no image dimensions. */
export interface ImageCrop { x: number; y: number; w: number; h: number; ratio: number }

export const fullCrop = (ratio: number): ImageCrop => ({ x: 0, y: 0, w: 1, h: 1, ratio });

const MIN = 0.05;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function validCrop(c: unknown): ImageCrop | undefined {
  if (!c || typeof c !== 'object') return undefined;
  const { x, y, w, h, ratio } = c as Record<string, unknown>;
  if (![x, y, w, h, ratio].every((v) => typeof v === 'number' && Number.isFinite(v))) return undefined;
  const crop = { x: x as number, y: y as number, w: w as number, h: h as number, ratio: ratio as number };
  if (crop.ratio <= 0 || crop.w < MIN || crop.h < MIN) return undefined;
  crop.x = clamp(crop.x, 0, 1 - crop.w);
  crop.y = clamp(crop.y, 0, 1 - crop.h);
  crop.w = clamp(crop.w, MIN, 1);
  crop.h = clamp(crop.h, MIN, 1);
  return crop;
}

export const isFullCrop = (c: ImageCrop): boolean =>
  c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.999 && c.h >= 0.999;

export type CropEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move';

/** Drag one edge (or move the whole rect) by fractions of the full image. */
export function dragCrop(c: ImageCrop, edge: CropEdge, dx: number, dy: number): ImageCrop {
  const out = { ...c };
  if (edge === 'move') {
    out.x = clamp(c.x + dx, 0, 1 - c.w);
    out.y = clamp(c.y + dy, 0, 1 - c.h);
    return out;
  }
  if (edge.includes('w')) { const x = clamp(c.x + dx, 0, c.x + c.w - MIN); out.w = c.w - (x - c.x); out.x = x; }
  if (edge.includes('e')) out.w = clamp(c.w + dx, MIN, 1 - c.x);
  if (edge.includes('n')) { const y = clamp(c.y + dy, 0, c.y + c.h - MIN); out.h = c.h - (y - c.y); out.y = y; }
  if (edge.includes('s')) out.h = clamp(c.h + dy, MIN, 1 - c.y);
  return out;
}
