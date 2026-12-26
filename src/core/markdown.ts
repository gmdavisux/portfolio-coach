// Limited Markdown -> HTML: paragraphs, **bold**, *italic*, [links](url),
// {color:#b02a37}colored text{/color}, bullet and numbered lists.
// Everything else (raw HTML, headings, images) is escaped and shown as text.
import { normalizeColor } from './format.ts';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url: string): string | null {
  const u = url.trim();
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[#/]|^\.{0,2}\/|^[\w-]+(\/|\.html?)/.test(u) && !/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  return null;
}

/** Plain words with inline marks removed, for titles and other plain places. */
export function stripInline(text: string): string {
  return text
    .replace(/\{color:[^}]+\}/g, '')
    .replace(/\{\/color\}/g, '')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/__([^_]+?)__/g, '$1')
    .replace(/\*([^*]+?)\*/g, '$1')
    .replace(/_([^_]+?)_/g, '$1');
}

/** Inline formatting on one line of text. */
export function inline(text: string): string {
  // Pull colored spans out first; their insides get full inline formatting.
  const spans: string[] = [];
  const colored = text.replace(/\{color:([^}]+)\}([\s\S]*?)\{\/color\}/g, (m, raw: string, inner: string) => {
    const color = normalizeColor(raw);
    if (!color) return m;
    spans.push(`<span style="color:${escapeHtml(color)}">${inline(inner)}</span>`);
    return `\u0001${spans.length - 1}\u0001`;
  });
  // Pull links out next so their URLs are not touched by emphasis rules.
  const links: string[] = [];
  let s = colored.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label: string, url: string) => {
    const safe = safeUrl(url);
    if (!safe) return m;
    const ext = /^https?:/i.test(safe) ? ' rel="noopener"' : '';
    links.push(`<a href="${escapeHtml(safe)}"${ext}>${inlineNoLinks(label)}</a>`);
    return `\u0000${links.length - 1}\u0000`;
  });
  s = inlineNoLinks(s);
  return s
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => links[Number(i)])
    .replace(/\u0001(\d+)\u0001/g, (_, i: string) => spans[Number(i)]);
}

function inlineNoLinks(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(?=\S)([^*]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([^_]+?)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?=\S)([^_]+?)_(?![_\w])/g, '$1<em>$2</em>');
}

export function markdownToHtml(md: string): string {
  const blocks = md.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
  const out: string[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length) continue;
    // A block may mix a lead-in line with a list; split into runs.
    let i = 0;
    while (i < lines.length) {
      const ul = /^\s*[-*+]\s+(.*)$/;
      const ol = /^\s*\d+[.)]\s+(.*)$/;
      if (ul.test(lines[i]) || ol.test(lines[i])) {
        const re = ul.test(lines[i]) ? ul : ol;
        const tag = re === ul ? 'ul' : 'ol';
        const items: string[] = [];
        while (i < lines.length && re.test(lines[i])) {
          items.push(`<li>${inline(re.exec(lines[i])![1])}</li>`);
          i++;
        }
        out.push(`<${tag}>${items.join('')}</${tag}>`);
      } else {
        const para: string[] = [];
        while (i < lines.length && !ul.test(lines[i]) && !ol.test(lines[i])) para.push(lines[i++].trim());
        out.push(`<p>${inline(para.join(' '))}</p>`);
      }
    }
  }
  return out.join('\n');
}
