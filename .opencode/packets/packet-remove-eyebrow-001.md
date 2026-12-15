---
id: remove-eyebrow-001
repo: ~/Sites/portfolio-coach
base: feat/drawer-layout
branch: fix/remove-eyebrow
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [src/app/main.ts]
timeout_minutes: 20
approved_by: gary
---

# Remove the PAGE/SITE eyebrow label

Gary's call, Dec 15, 2026: the small PAGE/SITE label above the panel heading does not add much. Remove it. The heading keeps the page name, or the page count on Publish Site.

Make exactly two edits in `src/app/main.ts`, in `controlsHtml`. Change nothing else. Do not touch `src/app/app.css`; the `.zone-label` class is still used by the pages pane.

Edit 1. Replace this exact text:
`<div class="ctl-heading"><div class="zone-label">PAGE</div><div class="ctl-name">No page selected</div></div>`
with:
`<div class="ctl-heading"><div class="ctl-name">No page selected</div></div>`

Edit 2. Replace this exact text:
`<div class="ctl-heading"><div class="zone-label">${publish ? 'SITE' : 'PAGE'}</div><div class="ctl-name"`
with:
`<div class="ctl-heading"><div class="ctl-name"`

After your edits, `zone-label` must not appear in `src/app/main.ts` at all.

```packet-checks
forbid src/app/main.ts :: zone-label
require src/app/main.ts :: <div class="ctl-heading"><div class="ctl-name">No page selected</div></div>
require src/app/main.ts :: <div class="ctl-heading"><div class="ctl-name"
```
