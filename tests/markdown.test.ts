import { describe, expect, it } from 'vitest';
import { markdownToHtml } from '../src/core/markdown.ts';

describe('markdownToHtml', () => {
  it('renders paragraphs, emphasis, links and lists', () => {
    const html = markdownToHtml('Hello **bold** and *it*.\nSame para.\n\n- one\n- [two](https://x.com)\n\n1. a\n2. b');
    expect(html).toBe('<p>Hello <strong>bold</strong> and <em>it</em>. Same para.</p>\n<ul><li>one</li><li><a href="https://x.com" rel="noopener">two</a></li></ul>\n<ol><li>a</li><li>b</li></ol>');
  });
  it('escapes raw HTML and refuses javascript: links', () => {
    const html = markdownToHtml('<script>alert(1)</script> [x](javascript:alert(1))');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('href="javascript');
  });
  it('splits a lead-in line from a list in the same block', () => {
    expect(markdownToHtml('Lessons:\n- a\n- b')).toBe('<p>Lessons:</p>\n<ul><li>a</li><li>b</li></ul>');
  });
});
