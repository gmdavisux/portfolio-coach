// EXAMPLE DATA ONLY. "Dana Reyes", "Reyes Product Studio", "Helion Tools" and the
// Pocket Loop project are fictional. They exist to demonstrate the flow end to end.
import type { PageType, SiteProject } from './types.ts';
import { DEFAULT_SITE_STYLE } from './style.ts';

export const EXAMPLE_SITE_URL = 'https://example.github.io';

export const EXAMPLE_ANSWERS: Record<PageType, Record<string, string>> = {
  home: {
    name: 'Dana Reyes',
    whatWho: 'I help small hardware companies turn rough product ideas into designs that are ready for users and for manufacturing.',
    siteName: 'Reyes Product Studio',
    subhead: 'Industrial design consulting, from first sketch to factory-ready files.',
    wantedClients: 'Tool makers, outdoor gear brands, and small medical-device teams.',
    heroImage: 'photo of me at the workbench with foam models',
  },
  about: {
    whoYou: 'I am an independent industrial designer. I join a team for one product, do the design work end to end, and hand over files a factory can use.',
    whoHelp: 'Small and mid-size hardware companies, usually 5 to 200 people, without an in-house designer.',
    services: 'research with users, concept sketches, CAD, 3D-printed prototypes, design for manufacturing reviews, vendor-ready files',
    background: 'Twelve years, first at a consumer electronics design firm and then on my own since 2019.',
    namedCredential: 'BID, Industrial Design, Syracuse University',
    photo: 'headshot in the studio',
    tools: 'SolidWorks, KeyShot, Fusion 360',
    personalLine: 'I keep a drawer of broken tools that clients have sent me as "the problem."',
  },
  caseStudy: {
    projectName: 'Pocket Loop',
    client: 'Helion Tools, a maker of hand tools for electrical contractors',
    problem: 'Electricians carried test leads in a loose pouch. The leads knotted between calls, wasted time, and cheaper leads got nicked.',
    role: 'Lead industrial designer. I did the research, sketches, CAD and prototypes. Helion\'s engineer handled tooling with their molder.',
    outcome: 'A flat caddy that clips to a tool bag and holds two leads wound in a figure eight. It went into production in 2024.',
    imagesHave: 'van packing photos from research, two pages of sketches, a CAD render, a photo of the 3D-printed prototype on a tool bag, the production part',
    yearDuration: '2024, about 14 weeks',
    constraints: 'Had to be one molded part plus a clip, work with gloves on, and fit the existing tool bag.',
    research: 'Interviewed eight field electricians and photographed how they packed their vans.',
    concepts: 'Three directions: a reel, a comb, and a flat caddy. The caddy won because it could be emptied with a glove on.',
    cad: 'Built the caddy in SolidWorks and printed three rounds of prototypes. The second round showed the lead slots were too tight in cold weather.',
    dfm: 'Reduced it to one part plus a clip by moving the hinge into a living hinge.',
    results: '',
    testimonial: '',
    private: 'Do not show the internal cost sheet.',
  },
  contact: {
    email: 'hello@example.com',
    location: 'Rochester, New York',
    links: 'https://www.linkedin.com/in/example',
    resume: '',
    howStart: 'Most projects start with a one-hour call and a short written proposal. Booking work for next quarter.',
  },
};

/** Sample AI replies, written the way a chat AI answers: chatter around one fenced block. */
export const EXAMPLE_REPLIES: Record<PageType, string> = {
  caseStudy: `Here is the case study page in the requested format.

\`\`\`portfolio-page
{
  "schemaVersion": 1,
  "pageType": "caseStudy",
  "slug": "pocket-loop",
  "title": "Pocket Loop: a retractable test-lead organizer",
  "subtitle": "Helion Tools · Product design · 2024",
  "metaDescription": "Industrial design for a compact test-lead caddy that keeps field electricians' leads from tangling on the job.",
  "navLabel": "Pocket Loop",
  "includeInNav": true,
  "facts": [
    { "label": "Client", "value": "Helion Tools (fictional example)" },
    { "label": "Industry", "value": "Hand tools for electrical contractors" },
    { "label": "Role", "value": "Lead industrial designer" },
    { "label": "Year", "value": "2024" },
    { "label": "Duration", "value": "14 weeks" }
  ],
  "sections": [
    {
      "heading": null,
      "body": "Helion Tools asked for a better way to carry test leads. I led the industrial design: research with electricians, sketch exploration, CAD, and a 3D-printed prototype used on the truck."
    },
    {
      "heading": "The problem",
      "width": 6,
      "body": "Leads lived in a loose pouch, knotted together between calls. Electricians wasted time untangling them, and cheaper leads were getting nicked. The client wanted something that clipped to a bag, paid for itself in saved time, and could be molded without a high part count."
    },
    {
      "heading": "Approach",
      "width": 6,
      "body": "I interviewed eight field electricians and photographed how they packed a van. Early sketches compared a reel, a comb, and a flat caddy. The caddy won because it could be emptied with a glove on and did not add a moving part."
    },
    {
      "heading": "Prototyping",
      "body": "I modeled the caddy in SolidWorks and printed three rounds of prototypes. The second round taught the most:\\n\\n- The lead slots were too tight in cold weather.\\n- A figure-eight wind kept both leads from twisting.\\n- The clip had to sit flat against the bag so it would not snag."
    },
    {
      "heading": "Made to be molded",
      "body": "To keep the part count low, I moved the hinge into a **living hinge**. That took the design down to one molded part plus a clip. Helion's engineer took it from there with their molder."
    },
    {
      "heading": "Outcome",
      "body": "Pocket Loop clips to the existing tool bag and holds two leads wound in a figure eight. It went into production in 2024."
    }
  ],
  "images": [
    { "id": "hero", "suggestedShot": "The production Pocket Loop clipped to a tool bag, leads wound in", "purpose": "hero", "alt": "Pocket Loop caddy clipped to an electrician's tool bag with two test leads wound in a figure eight", "sectionIndex": 0, "optional": false },
    { "id": "van-research", "suggestedShot": "A research photo of how an electrician packs a van", "purpose": "inline", "alt": "Inside of an electrician's van with test leads in a loose pouch", "sectionIndex": 2, "optional": false },
    { "id": "sketches", "suggestedShot": "One page of sketches comparing the reel, comb, and flat caddy", "purpose": "gallery", "alt": "Sketches of three directions: a reel, a comb, and a flat caddy", "sectionIndex": 2, "optional": false },
    { "id": "cad-render", "suggestedShot": "The CAD render of the caddy", "purpose": "gallery", "alt": "CAD render of the Pocket Loop caddy", "sectionIndex": 2, "optional": true },
    { "id": "prototype", "suggestedShot": "The 3D-printed prototype on a tool bag", "purpose": "inline", "alt": "Gray 3D-printed caddy prototype clipped to a canvas tool bag", "sectionIndex": 3, "optional": false }
  ],
  "openQuestions": [
    "Do you have any measured results, such as time saved per call or fewer damaged leads?",
    "Can you share a quote from Helion or an electrician who used it?"
  ],
  "assumptions": [
    "I described the design as 'did not add a moving part' because the caddy has no reel or spring."
  ]
}
\`\`\`

Let me know if you'd like a shorter version or a different title.`,

  home: `Great answers. Here's your home page:

\`\`\`portfolio-page
{
  "schemaVersion": 1,
  "pageType": "home",
  "slug": "index",
  "title": "Product ideas, made ready for people and for the factory",
  "metaDescription": "Dana Reyes is an industrial design consultant helping small hardware companies take products from first sketch to factory-ready files.",
  "navLabel": "Home",
  "includeInNav": false,
  "facts": [],
  "sections": [
    { "heading": null, "body": "I help small hardware companies turn rough product ideas into designs that are ready for users and for manufacturing." },
    { "heading": "Who I work with", "body": "Tool makers, outdoor gear brands, and small medical-device teams who need a designer for one product, start to finish." }
  ],
  "images": [
    { "id": "hero", "suggestedShot": "Photo of you at the workbench with foam models", "purpose": "hero", "alt": "Dana Reyes at a workbench surrounded by foam product models", "sectionIndex": 0, "optional": true }
  ],
  "openQuestions": [],
  "assumptions": []
}
\`\`\``,

  about: `\`\`\`portfolio-page
{
  "schemaVersion": 1,
  "pageType": "about",
  "slug": "about",
  "title": "About and services",
  "metaDescription": "Independent industrial designer for small and mid-size hardware companies: research, concepts, CAD, prototypes, and design for manufacturing.",
  "navLabel": "About",
  "includeInNav": true,
  "facts": [],
  "sections": [
    { "heading": null, "body": "I'm Dana Reyes, an independent industrial designer. I join a team for one product, do the design work end to end, and hand over files a factory can use." },
    { "heading": "Who I help", "body": "Small and mid-size hardware companies, usually 5 to 200 people, that don't have an in-house designer." },
    { "heading": "Services", "body": "- Research with the people who will use the product\\n- Concept sketches\\n- CAD and 3D-printed prototypes\\n- Design for manufacturing reviews\\n- Vendor-ready files" },
    { "heading": "Background", "body": "Twelve years in industrial design: first at a consumer electronics design firm, and on my own since 2019. I studied industrial design at Syracuse University. I work in *SolidWorks*, *KeyShot* and *Fusion 360*.\\n\\nI keep a drawer of broken tools that clients have sent me as \\"the problem.\\"" }
  ],
  "images": [
    { "id": "headshot", "suggestedShot": "Headshot in the studio", "purpose": "inline", "alt": "Dana Reyes in the design studio", "sectionIndex": 0, "optional": false }
  ],
  "openQuestions": ["What was the name of the consumer electronics design firm, if you can share it?"],
  "assumptions": []
}
\`\`\`
That's the About page.`,

  contact: `Here you go!

\`\`\`portfolio-page
{
  "schemaVersion": 1,
  "pageType": "contact",
  "slug": "contact",
  "title": "Start a project",
  "metaDescription": "Contact Dana Reyes, industrial design consultant in Rochester, New York, about a new product project.",
  "navLabel": "Contact",
  "includeInNav": true,
  "facts": [],
  "sections": [
    { "heading": null, "body": "Most projects start with a one-hour call and a short written proposal. I'm booking work for next quarter." }
  ],
  "images": [],
  "openQuestions": [],
  "assumptions": []
}
\`\`\``,
};

export function exampleProject(): SiteProject {
  const order: PageType[] = ['home', 'about', 'caseStudy', 'contact'];
  return {
    version: 1,
    settings: { siteUrl: EXAMPLE_SITE_URL, workType: 'Industrial design consulting', draftMode: 'paste' },
    // A fresh example starts on today's default look, like a new project.
    style: { ...DEFAULT_SITE_STYLE },
    pages: order.map((t) => ({ id: `example-${t}`, pageType: t, answers: { ...EXAMPLE_ANSWERS[t] } })),
  };
}
