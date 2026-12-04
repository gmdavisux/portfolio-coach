import { exampleProject, EXAMPLE_REPLIES } from '../src/core/example.ts';
import { extractHandback } from '../src/core/extract.ts';
import type { SiteProject } from '../src/core/types.ts';

/** The example project with every sample reply extracted and attached. */
export function filledExample(): SiteProject {
  const p = exampleProject();
  for (const d of p.pages) {
    const r = extractHandback(EXAMPLE_REPLIES[d.pageType], { expectedPageType: d.pageType });
    if (!r.ok) throw new Error(`${d.pageType}: ${r.errors.join('; ')}`);
    d.content = r.page;
  }
  return p;
}
