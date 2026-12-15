---
id: remove-eyebrow-001-fix1
repo: ~/Sites/portfolio-coach
base: feat/drawer-layout
branch: fix/remove-eyebrow
pr: 6
mode: fix
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [src/app/main.ts]
timeout_minutes: 20
approved_by: gary
---

# Fix: restore the Your site heading class

The eyebrow removal also stripped the class from the pages pane heading. That heading keeps its styling. Make exactly one edit in `src/app/main.ts`:

Replace `<h2>Your site</h2>` with `<h2 class="zone-label">Your site</h2>`

Change nothing else. The PAGE/SITE eyebrow divs stay removed.

```packet-checks
require src/app/main.ts :: <h2 class="zone-label">Your site</h2>
forbid src/app/main.ts :: >PAGE</div>
forbid src/app/main.ts :: 'SITE' : 'PAGE'
```
