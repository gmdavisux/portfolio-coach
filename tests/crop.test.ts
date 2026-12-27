import { describe, expect, it } from 'vitest';
import { dragCrop, fullCrop, isFullCrop, validCrop } from '../src/core/crop.ts';

describe('image crop', () => {
  it('drags edges in and clamps to the image', () => {
    const c = fullCrop(1.5);
    expect(dragCrop(c, 'e', -0.25, 0).w).toBeCloseTo(0.75);
    expect(dragCrop(c, 'w', 0.2, 0)).toMatchObject({ x: 0.2, w: 0.8 });
    expect(dragCrop(c, 'se', -0.5, -0.5)).toMatchObject({ w: 0.5, h: 0.5 });
    expect(dragCrop(c, 'e', 1, 0).w).toBe(1);
    expect(dragCrop(c, 'w', 2, 0).w).toBeCloseTo(0.05);
  });
  it('moves the rect without leaving the image', () => {
    const c = { x: 0.1, y: 0.1, w: 0.5, h: 0.5, ratio: 1 };
    expect(dragCrop(c, 'move', 1, -1)).toMatchObject({ x: 0.5, y: 0 });
  });
  it('validates stored crops', () => {
    expect(validCrop({ x: 0, y: 0, w: 1, h: 1, ratio: 2 })).toBeTruthy();
    expect(validCrop({ x: 0, y: 0, w: 0, h: 1, ratio: 2 })).toBeUndefined();
    expect(validCrop('nope')).toBeUndefined();
    expect(isFullCrop(fullCrop(1))).toBe(true);
  });
});
