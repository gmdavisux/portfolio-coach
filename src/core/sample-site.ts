// Sample content for the theme-gallery empty state (Gary, Dec 29, 2026).
// A fictional designer's home page, rendered live in each design so a new
// site opens on what it could look like instead of a blurred placeholder.
// This project is transient: it is never saved into the person's project,
// published, or exported. It doubles as a writing example, so the copy is
// plain, specific, and problem-then-result, like the advice panel asks for.
import { DEFAULT_SITE_STYLE } from './style.ts';
import type { ImageStore, PageDraft, PortfolioPageV1, SiteProject } from './types.ts';

/** True when nothing on the site has started: no answers, no pasted
 *  writing, no copy on any page, and no site-wide words typed yet. Only
 *  then does the preview show the theme gallery. Choosing a draft mode
 *  or a design does not count as starting. */
export function siteNotStarted(project: SiteProject): boolean {
  const s = project.settings;
  if ([s.workType, s.ownerName, s.siteName, s.workHeading].some((v) => (v ?? '').trim())) return false;
  return project.pages.every((d) =>
    !d.content && !(d.sourceText ?? '').trim()
    && Object.values(d.answers ?? {}).every((v) => !(v ?? '').trim()));
}

const page = (p: Partial<PortfolioPageV1> & Pick<PortfolioPageV1, 'pageType' | 'slug' | 'title' | 'navLabel'>): PortfolioPageV1 => ({
  schemaVersion: 1,
  metaDescription: '',
  includeInNav: true,
  sections: [],
  images: [],
  openQuestions: [],
  assumptions: [],
  facts: [],
  ...p,
});

const caseStudy = (
  slug: string, title: string, subtitle: string, metaDescription: string, body: string, alt: string,
): PageDraft => ({
  id: `sample-${slug}`,
  pageType: 'caseStudy',
  answers: { projectName: title, client: subtitle.split(' · ')[0], yearDuration: subtitle.split(' · ').at(-1) ?? '' },
  content: page({
    pageType: 'caseStudy', slug, title, subtitle, metaDescription, navLabel: title,
    sections: [{ heading: null, body }],
    images: [{ id: 'hero', suggestedShot: alt, purpose: 'inline', width: 12, alt, sectionIndex: 0, optional: false }],
  }),
});

/**
 * The sample site. Design state is copied from the real project so each
 * miniature shows that design as it would actually apply, stash included;
 * everything else is fictional and stays out of the real project.
 */
export function sampleProject(real: SiteProject): SiteProject {
  return {
    version: 1,
    settings: { siteUrl: '', workType: 'UX design', draftMode: 'paste', showCredit: true },
    style: { ...DEFAULT_SITE_STYLE },
    activeDesignId: real.activeDesignId,
    designs: real.designs ? structuredClone(real.designs) : undefined,
    pages: [
      {
        id: 'sample-home',
        pageType: 'home',
        answers: {
          name: 'Maya Chen',
          siteName: 'Chen Studio',
          wantedClients: 'Operations teams at growing logistics companies',
        },
        content: page({
          pageType: 'home', slug: 'index', navLabel: 'Home', includeInNav: false,
          title: 'Dispatch software people can learn in a day',
          subtitle: 'UX design for operations teams',
          metaDescription: 'Maya Chen designs dispatch and warehouse software that new hires learn in a day.',
          sections: [
            { heading: null, body: 'I help logistics companies replace spreadsheets and sticky notes with tools their crews actually open. Most projects start with a week riding along, watching where the work really happens.' },
            { heading: 'Who I work with', body: 'Operations teams of 20 to 500 people, usually after a growth spurt has made the old system creak. I design the workflow first, then the screens.' },
          ],
        }),
      },
      {
        id: 'sample-about', pageType: 'about', answers: {},
        content: page({
          pageType: 'about', slug: 'about', title: 'About', navLabel: 'About',
          sections: [{ heading: null, body: 'Sample about page.' }],
        }),
      },
      caseStudy(
        'routeboard', 'Routeboard', 'Northline Freight · Product design · 2025',
        'A dispatch board that cut planning time from two hours to twenty minutes.',
        'Dispatchers planned the day on a whiteboard and retyped it into three systems. Routeboard made the board the system: drag a load, and every downstream screen updates.',
        'Abstract sample image for the Routeboard case study',
      ),
      caseStudy(
        'pickpath', 'Pickpath', 'Hartwell Foods · Warehouse tools · 2024',
        'A picking flow new warehouse hires learn on their first shift.',
        'New hires needed two weeks to pick without a buddy. Pickpath shows one shelf, one item, one big button, and errors fell by half in the first month.',
        'Abstract sample image for the Pickpath case study',
      ),
      caseStudy(
        'docklight', 'Docklight', 'Portside Cold Storage · Service design · 2024',
        'A dock schedule drivers can read from the cab, no app required.',
        'Drivers called the office to ask which door was theirs. Docklight put the answer on a board they could read through the windshield, and the calls stopped.',
        'Abstract sample image for the Docklight case study',
      ),
      {
        id: 'sample-contact', pageType: 'contact',
        answers: { location: 'Portland, Oregon', howStart: 'Booking new projects for next quarter' },
        content: page({
          pageType: 'contact', slug: 'contact', title: 'Start a project', navLabel: 'Contact',
          sections: [{ heading: null, body: 'Sample contact page.' }],
        }),
      },
    ],
  };
}

/** Abstract generated artwork per sample case study, as inline SVG data
 *  URIs: shapes and fields, no fake photography, nothing fetched. */
const ART: Record<string, string> = {
  routeboard: '<rect width="800" height="600" fill="#dbe7f3"/><rect x="90" y="110" width="620" height="380" rx="18" fill="#ffffff"/><rect x="130" y="160" width="170" height="90" rx="10" fill="#2f6db3"/><rect x="330" y="160" width="170" height="90" rx="10" fill="#f2b544"/><rect x="530" y="160" width="140" height="90" rx="10" fill="#7fb069"/><rect x="130" y="290" width="270" height="90" rx="10" fill="#e8eef4"/><rect x="430" y="290" width="240" height="90" rx="10" fill="#2f6db3" opacity=".55"/><circle cx="660" cy="90" r="34" fill="#f2b544"/>',
  pickpath: '<rect width="800" height="600" fill="#f3e9db"/><rect x="110" y="90" width="90" height="420" fill="#b3542f"/><rect x="260" y="90" width="90" height="420" fill="#d98a4b"/><rect x="410" y="90" width="90" height="420" fill="#7a8b5a"/><rect x="560" y="90" width="90" height="420" fill="#b3542f" opacity=".6"/><path d="M120 470 H640" stroke="#33302b" stroke-width="14" stroke-linecap="round" stroke-dasharray="2 34"/><circle cx="640" cy="470" r="26" fill="#33302b"/>',
  docklight: '<rect width="800" height="600" fill="#16202b"/><rect x="90" y="150" width="150" height="300" fill="#22344a"/><rect x="290" y="150" width="150" height="300" fill="#f2b544"/><rect x="490" y="150" width="150" height="300" fill="#22344a"/><rect x="90" y="480" width="550" height="16" fill="#3d5a7a"/><circle cx="365" cy="105" r="22" fill="#f2b544"/>',
};

/** Image URL override for rendering the sample: abstract art by slug. */
export function sampleImageUrl(key: string): string | undefined {
  const slug = key.split('/')[0];
  const art = ART[slug];
  if (!art) return undefined;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">${art}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Dummy store entries so the renderer treats the sample art as present;
 *  the bytes are never used, sampleImageUrl supplies the data URI. */
export function sampleImages(): ImageStore {
  const out: ImageStore = {};
  for (const slug of Object.keys(ART)) {
    out[`${slug}/hero`] = { ext: 'svg', data: new Uint8Array() };
    out[`${slug}/card`] = { ext: 'svg', data: new Uint8Array() };
  }
  return out;
}
