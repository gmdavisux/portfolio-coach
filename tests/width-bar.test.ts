import { describe, expect, it } from 'vitest';
import { WIDTH_BAR_CSS, widthFromKey, widthBarHtml } from '../src/core/width-bar.ts';
import { widthLabel, widthPhrase } from '../src/core/blocks.ts';

const LABELS = ['1/12', '1/6', '1/4', '1/3', '5/12', '1/2', '7/12', '2/3', '3/4', '5/6', '11/12', 'Full'] as const;
const PHRASES = ['1/12 width', '1/6 width', '1/4 width', '1/3 width', '5/12 width', '1/2 width', '7/12 width', '2/3 width', '3/4 width', '5/6 width', '11/12 width', 'Full width'] as const;

describe('width bar labels', () => {
  it('names all 12 column counts as reduced fractions, or Full', () => {
    expect(Array.from({ length: 12 }, (_, i) => widthLabel(i + 1))).toEqual([...LABELS]);
    expect(Array.from({ length: 12 }, (_, i) => widthPhrase(i + 1))).toEqual([...PHRASES]);
  });
});

describe('width bar colors', () => {
  it('paints the segments gray, not primary orange, so it does not read as a gauge', () => {
    expect(WIDTH_BAR_CSS).toContain('background:#adb5bd;');
    expect(WIDTH_BAR_CSS).toContain('.pc-wseg.is-on::before{inset:0 1px;width:auto;transform:none;border-radius:2px;background:#495057}');
    expect(WIDTH_BAR_CSS).not.toContain('background:var(--bs-primary)');
  });
});

describe('width bar keys', () => {
  it('moves one column with Left and Right, and jumps with Home and End', () => {
    expect(widthFromKey(6, 'ArrowLeft')).toBe(5);
    expect(widthFromKey(6, 'ArrowRight')).toBe(7);
    expect(widthFromKey(6, 'Home')).toBe(1);
    expect(widthFromKey(6, 'End')).toBe(12);
  });
  it('stops at 1 and 12, and ignores other keys', () => {
    expect(widthFromKey(1, 'ArrowLeft')).toBe(1);
    expect(widthFromKey(12, 'ArrowRight')).toBe(12);
    expect(widthFromKey(6, 'ArrowUp')).toBeUndefined();
    expect(widthFromKey(6, 'Enter')).toBeUndefined();
    expect(widthFromKey(6, 'a')).toBeUndefined();
  });
});

describe('width bar markup', () => {
  it('is a slider that shows the committed value and a hotspot for every column', () => {
    for (let cols = 1; cols <= 12; cols++) {
      const html = widthBarHtml({ value: cols, valueAttr: 'data-pc-width', ariaLabel: 'Width on desktop' });
      expect(html).toContain('role="slider"');
      expect(html).toContain('data-pc-width');
      expect(html).toContain('aria-valuemin="1"');
      expect(html).toContain('aria-valuemax="12"');
      expect(html).toContain(`aria-valuenow="${cols}"`);
      expect(html).toContain(`aria-valuetext="${PHRASES[cols - 1]}"`);
      expect(html).toContain(`>${LABELS[cols - 1]}</span>`);
      expect(html).not.toContain('<select');
      for (let n = 1; n <= 12; n++) {
        const on = n <= cols ? ' is-on' : '';
        expect(html).toContain(`class="pc-wseg${on}" data-cols="${n}"`);
        expect(html).toContain(`>${PHRASES[n - 1]}</span>`);
      }
    }
  });

  it('keeps an Edit-tab identity so a click can commit that block\'s width', () => {
    const html = widthBarHtml({
      value: 4,
      valueAttr: 'data-edit-width',
      valueAttrValue: 'text:5',
      testId: 'width-text-5',
      ariaLabel: 'Width on desktop: section 5',
    });
    expect(html).toContain('data-edit-width="text:5"');
    expect(html).toContain('data-testid="width-text-5"');
    expect(html).toContain('aria-valuenow="4"');
    expect(html).toContain('aria-valuetext="1/3 width"');
    expect(html).toContain('>1/3</span>');
  });

  it('stacks vertically for the side-gutter toolbar: same slider, same segments and label', () => {
    const html = widthBarHtml({ value: 6, valueAttr: 'data-pc-width', ariaLabel: 'Width on desktop', vertical: true });
    expect(html).toContain('class="pc-wbar vertical"');
    expect(html).toContain('role="slider"');
    expect(html).toContain('data-pc-width');
    expect(html).toContain('aria-valuenow="6"');
    expect(html).toContain('aria-valuetext="1/2 width"');
    expect(html).toContain('>1/2</span>');
    for (let n = 1; n <= 12; n++) {
      const on = n <= 6 ? ' is-on' : '';
      expect(html).toContain(`class="pc-wseg${on}" data-cols="${n}"`);
    }
    expect(WIDTH_BAR_CSS).toContain('.pc-wbar.vertical{flex-direction:column');
    expect(WIDTH_BAR_CSS).toContain('.pc-wbar.vertical .pc-wseg{');
  });
});
