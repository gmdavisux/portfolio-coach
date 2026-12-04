// Keeps headings clean: the h1 is the headline alone. AIs (and older versions of this app's
// prompt) sometimes write "Headline | Client case study | Site name" into the title.

export interface SplitTitle {
  headline: string;
  /** Other parts, with the site name and owner name removed. */
  extra: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function splitTitle(title: string, siteNames: string[] = []): SplitTitle {
  const names = siteNames.map(norm).filter(Boolean);
  const isName = (s: string) => names.includes(norm(s));
  let parts = title.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { headline: title.trim(), extra: [] };
  // "Headline — Site name" / "Headline - Site name" at the end.
  if (parts.length === 1 && names.length) {
    const m = /^(.*\S)\s+[-–—:]\s+(.+)$/.exec(parts[0]);
    if (m && isName(m[2])) parts = [m[1]];
  }
  let [headline, ...rest] = parts;
  if (isName(headline) && rest.length) headline = rest.shift()!;
  return { headline, extra: rest.filter((x) => !isName(x)) };
}
