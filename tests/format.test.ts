import { describe, expect, it } from 'vitest';
import { formatSelection, normalizeColor, normalizeUrl } from '../src/core/format.ts';

describe('formatSelection', () => {
  it('wraps and unwraps bold and italic', () => {
    expect(formatSelection('make this clear', 5, 9, 'bold')).toEqual({
      text: 'make **this** clear', start: 7, end: 11,
    });
    expect(formatSelection('make **this** clear', 7, 11, 'bold')).toEqual({
      text: 'make this clear', start: 5, end: 9,
    });
    expect(formatSelection('make this clear', 5, 9, 'italic').text).toBe('make *this* clear');
  });

  it('keeps surrounding spaces outside the marks', () => {
    expect(formatSelection('make this clear', 4, 10, 'bold').text).toBe('make **this** clear');
  });

  it('adds and removes a link', () => {
    expect(formatSelection('see the guide', 8, 13, 'link', 'example.com/guide')).toEqual({
      text: 'see the [guide](https://example.com/guide)', start: 9, end: 14,
    });
    expect(formatSelection('see the [guide](https://example.com/guide)', 9, 14, 'link')).toEqual({
      text: 'see the guide', start: 8, end: 13,
    });
  });
});

describe('normalizeUrl', () => {
  it('fixes mail: and bare email addresses', () => {
    expect(normalizeUrl('mail:gary.davis@gmail.com')).toBe('mailto:gary.davis@gmail.com');
    expect(normalizeUrl('gary.davis@gmail.com')).toBe('mailto:gary.davis@gmail.com');
    expect(normalizeUrl('mailto:gary.davis@gmail.com')).toBe('mailto:gary.davis@gmail.com');
  });
  it('rejects text that is not a usable link', () => {
    expect(normalizeUrl('')).toBe('');
    expect(normalizeUrl('hello')).toBe('');
    expect(normalizeUrl('ftp://example.com')).toBe('');
    expect(normalizeUrl('mailto:not-an-email')).toBe('');
  });
});

describe('color format', () => {
  it('wraps, recolors, and removes color', () => {
    const r = formatSelection('Email me today', 6, 8, 'color', '#b02a37');
    expect(r.text).toBe('Email {color:#b02a37}me{/color} today');
    const r2 = formatSelection(r.text, r.start, r.end, 'color', 'rgb(1, 2, 3)');
    expect(r2.text).toBe('Email {color:rgb(1, 2, 3)}me{/color} today');
    const r3 = formatSelection(r2.text, r2.start, r2.end, 'color', '');
    expect(r3.text).toBe('Email me today');
  });
  it('colors a second selection in the same block without touching the first', () => {
    const first = formatSelection('Pocket Loop', 0, 6, 'color', '#0066cc');
    const second = formatSelection(first.text, first.text.indexOf('Loop'), first.text.length, 'color', 'ee0000');
    expect(second.text).toBe('{color:#0066cc}Pocket{/color} {color:#ee0000}Loop{/color}');
  });
  it('accepts hex, rgb, rgba, hsl, and names; rejects the rest', () => {
    expect(normalizeColor('ee0000')).toBe('#ee0000');
    expect(normalizeColor('E00')).toBe('#e00');
    expect(normalizeColor(' ee0000 ')).toBe('#ee0000');
    expect(normalizeColor('#B02A37')).toBe('#b02a37');
    expect(normalizeColor('rgba(176,42,55,0.8)')).toBe('rgba(176, 42, 55, 0.8)');
    expect(normalizeColor('hsl(210, 50%, 40%)')).toBe('hsl(210, 50%, 40%)');
    expect(normalizeColor('crimson')).toBe('crimson');
    expect(normalizeColor('rgb(300, 0, 0)')).toBe('');
    expect(normalizeColor('url(evil)')).toBe('');
    expect(normalizeColor('#xyz')).toBe('');
  });
});
