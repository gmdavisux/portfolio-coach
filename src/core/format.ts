export type InlineFormat = 'bold' | 'italic' | 'link' | 'color';

export interface FormatResult {
  text: string;
  start: number;
  end: number;
}

/** Wrap or unwrap the selected Markdown source. Selection offsets stay on the words. */
export function formatSelection(
  text: string,
  start: number,
  end: number,
  kind: InlineFormat,
  url = '',
): FormatResult {
  let s = Math.max(0, Math.min(start, text.length));
  let e = Math.max(s, Math.min(end, text.length));
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  if (s === e) return { text, start: s, end: e };

  if (kind === 'link') {
    const before = text.slice(0, s);
    const selected = text.slice(s, e);
    const after = text.slice(e);
    const linked = before.endsWith('[') && after.startsWith('](');
    if (linked) {
      const close = after.indexOf(')');
      if (close > 1) {
        return {
          text: before.slice(0, -1) + selected + after.slice(close + 1),
          start: s - 1,
          end: e - 1,
        };
      }
    }
    const href = normalizeUrl(url);
    if (!href) return { text, start: s, end: e };
    return {
      text: `${before}[${selected}](${href})${after}`,
      start: s + 1,
      end: e + 1,
    };
  }

  if (kind === 'color') {
    const before = text.slice(0, s);
    const selected = text.slice(s, e);
    const after = text.slice(e);
    const open = /\{color:([^}]+)\}$/.exec(before);
    const wrapped = !!open && after.startsWith('{/color}');
    const color = normalizeColor(url);
    if (!color) {
      // Empty (or invalid) color removes an existing color wrap.
      if (wrapped && !url.trim()) {
        return {
          text: before.slice(0, -open![0].length) + selected + after.slice('{/color}'.length),
          start: s - open![0].length,
          end: e - open![0].length,
        };
      }
      return { text, start: s, end: e };
    }
    if (wrapped) {
      const tag = `{color:${color}}`;
      return {
        text: before.slice(0, -open![0].length) + tag + selected + after,
        start: s - open![0].length + tag.length,
        end: e - open![0].length + tag.length,
      };
    }
    const tag = `{color:${color}}`;
    return {
      text: `${before}${tag}${selected}{/color}${after}`,
      start: s + tag.length,
      end: e + tag.length,
    };
  }

  const marker = kind === 'bold' ? '**' : '*';
  const before = text.slice(0, s);
  const selected = text.slice(s, e);
  const after = text.slice(e);
  if (before.endsWith(marker) && after.startsWith(marker)
    && !(kind === 'italic' && (before.endsWith('**') || after.startsWith('**')))) {
    return {
      text: before.slice(0, -marker.length) + selected + after.slice(marker.length),
      start: s - marker.length,
      end: e - marker.length,
    };
  }
  if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length > marker.length * 2
    && !(kind === 'italic' && (selected.startsWith('**') || selected.endsWith('**')))) {
    const inner = selected.slice(marker.length, -marker.length);
    return { text: before + inner + after, start: s, end: s + inner.length };
  }
  return {
    text: before + marker + selected + marker + after,
    start: s + marker.length,
    end: e + marker.length,
  };
}

/** The href for typed link text, or '' when it is not a usable link. */
export function normalizeUrl(url: string): string {
  const u = url.trim().replace(/\s+/g, '%20').replace(/[()]/g, (c) => c === '(' ? '%28' : '%29');
  if (!u) return '';
  const email = /^[^\s@%:]+@[^\s@%:]+(\.[^\s@%:]+)+$/;
  if (email.test(u)) return `mailto:${u}`;
  const mail = /^mail(?:to)?:(.+)$/i.exec(u);
  if (mail) return email.test(mail[1].split('?')[0]) ? `mailto:${mail[1]}` : '';
  if (/^tel:[+0-9().-]+$/i.test(u)) return u;
  if (/^(#|\/|\.\.?\/)/.test(u)) return u;
  if (/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(u) || /^https?:\/\/localhost(?::\d+)?(?:\/|$)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
  if (/^[^\s/@]+\.[^\s/@]+(?:\/\S*)?$/.test(u)) return `https://${u}`;
  return '';
}

const NAMED_COLORS = new Set(('black silver gray grey white maroon red purple fuchsia green lime olive yellow navy blue teal aqua orange pink brown gold coral crimson indigo ivory khaki lavender magenta salmon tan tomato turquoise violet beige cyan').split(' '));

/** The CSS color for typed text (hex, rgb, rgba, hsl, hsla, or a common name), or ''.
 *  Bare 3- or 6-digit hex is accepted too, as in the Site style hex fields. */
export function normalizeColor(value: string): string {
  const v = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!v) return '';
  if (/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(v)) return `#${v}`;
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(v)) return v;
  if (NAMED_COLORS.has(v)) return v;
  const fn = /^(rgba?|hsla?)\(([^)]+)\)$/.exec(v);
  if (!fn) return '';
  const parts = fn[2].split(/[,\/]/).map((p) => p.trim()).filter(Boolean);
  const alphaOk = (p: string) => /^(?:0|1|0?\.\d+|\d{1,3}%)$/.test(p);
  if (fn[1].startsWith('rgb')) {
    const chan = (p: string) => /^\d{1,3}%?$/.test(p) && parseFloat(p) <= (p.endsWith('%') ? 100 : 255);
    if (parts.length === 3 && parts.every(chan)) return `rgb(${parts.join(', ')})`;
    if (parts.length === 4 && parts.slice(0, 3).every(chan) && alphaOk(parts[3])) return `rgba(${parts.join(', ')})`;
    return '';
  }
  const hue = /^\d{1,3}(?:\.\d+)?(?:deg)?$/.test(parts[0] ?? '');
  const pct = (p: string) => /^\d{1,3}(?:\.\d+)?%$/.test(p) && parseFloat(p) <= 100;
  if (hue && parts.length === 3 && pct(parts[1]) && pct(parts[2])) return `hsl(${parts.join(', ')})`;
  if (hue && parts.length === 4 && pct(parts[1]) && pct(parts[2]) && alphaOk(parts[3])) return `hsla(${parts.join(', ')})`;
  return '';
}

/** The color wrapping the selection in the source, if any. */
export function selectionColor(text: string, start: number, end: number): string {
  const open = /\{color:([^}]+)\}$/.exec(text.slice(0, start));
  if (open && text.slice(end).startsWith('{/color}')) return normalizeColor(open[1]);
  return '';
}
