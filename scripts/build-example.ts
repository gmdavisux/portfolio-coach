// Regenerates examples/pocket-loop/ from the example data:
// answers -> prompts -> sample AI replies -> validated pages -> generated static site.
// Run: npm run example
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { exampleProject, EXAMPLE_REPLIES } from '../src/core/example.ts';
import { buildPrompt } from '../src/core/prompt.ts';
import { extractHandback } from '../src/core/extract.ts';
import { buildSite } from '../src/core/render.ts';
import { utf8 } from '../src/core/bytes.ts';
import type { ImageStore } from '../src/core/types.ts';

const out = 'examples/pocket-loop';
const fileName = { home: 'home', about: 'about', caseStudy: 'case-study', contact: 'contact' } as const;
for (const d of ['1-answers.json', '2-prompts', '3-ai-replies', 'site']) rmSync(join(out, d), { recursive: true, force: true }); // keeps README.md
const write = (p: string, c: string | Uint8Array) => {
  mkdirSync(dirname(join(out, p)), { recursive: true });
  writeFileSync(join(out, p), c);
};

const project = exampleProject();
write('1-answers.json', JSON.stringify(Object.fromEntries(project.pages.map((p) => [p.pageType, p.answers])), null, 2) + '\n');

for (const page of project.pages) {
  write(`2-prompts/${fileName[page.pageType]}.txt`, buildPrompt(page, project) + '\n');
  const reply = EXAMPLE_REPLIES[page.pageType];
  write(`3-ai-replies/${fileName[page.pageType]}.md`, reply + '\n');
  const taken = project.pages.filter((p) => p !== page && p.content).map((p) => p.content!.slug);
  const r = extractHandback(reply, { expectedPageType: page.pageType, takenSlugs: taken });
  if (!r.ok) throw new Error(`${page.pageType}: ${r.errors.join('; ')}`);
  for (const w of r.warnings) console.log(`warning (${page.pageType}): ${w}`);
  page.content = r.page;
}

// One attached image, to show a real image replacing a placeholder. (A drawn SVG, labeled as example art.)
const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="0 0 1200 700">
<rect width="1200" height="700" fill="#2b3035"/>
<rect x="420" y="150" width="360" height="420" rx="48" fill="#e8590c"/>
<rect x="470" y="210" width="260" height="300" rx="24" fill="#c44a08"/>
<path d="M520 300c60-70 100 70 160 0s-100 140-160 70 100-140 160-70" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round"/>
<path d="M520 400c60-70 100 70 160 0" fill="none" stroke="#d9480f" stroke-width="14" stroke-linecap="round" opacity=".6"/>
<rect x="560" y="110" width="80" height="60" rx="12" fill="#868e96"/>
<text x="600" y="640" fill="#adb5bd" font-family="sans-serif" font-size="28" text-anchor="middle">EXAMPLE ART: stand-in for the product photo</text>
</svg>
`;
const images: ImageStore = { 'pocket-loop/hero': { ext: 'svg', data: utf8(heroSvg) } };

const { files, warnings } = buildSite(project, images);
for (const f of files) write(`site/${f.path}`, f.content);
for (const w of warnings) console.log(`site warning: ${w}`);
console.log(`Wrote ${files.length} site files to ${out}/site`);
