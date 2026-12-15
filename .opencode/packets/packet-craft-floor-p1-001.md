---
id: craft-floor-p1-001
repo: ~/Sites/portfolio-coach
base: main
branch: fix/craft-floor-p1
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths:
  - src/app/app.css
timeout_minutes: 20
approved_by: gary
---

# Craft-floor P1 fixes, app.css only

Make exactly these five edits in `src/app/app.css`. Change nothing else.

1. In the `:root` rule on line 1, change `--ok:#2b8a3e` to `--ok:#237032` and `--warn:#e67700` to `--warn:#a35200`. Reason: contrast. The old warn color is 2.83:1 on its tint and about 3:1 as pill text on white; the new one is 5.27:1 on the tint. The old ok color is 4.07:1 on its tint; the new one is 5.7:1.

2. Replace the `.errors` rule with:
`.errors{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--bad);border-radius:6px;background:#fff5f5}`

3. Replace the `.ok` rule with:
`.ok{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--ok);border-radius:6px;background:#ebfbee}`

4. Replace the `.warnings,.notes` rule with:
`.warnings,.notes{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--warn);border-radius:6px;background:#fff9db}`

5. In the `.style-warn` rule, replace `border-left:4px solid var(--bad)` with `border:1px solid var(--bad)`. Keep the rest of that rule unchanged.

6. In the `.cvals span` rule, replace `color:#868e96` with `color:var(--muted)`. Reason: the old gray is 3.32:1 on white at .75rem; --muted is 5.45:1.

After your edits, `border-left:4px` must not appear anywhere in the file. Do not add placeholder styling, do not change the type scale, do not touch any other file. Those are later packets.

```packet-checks
require src/app/app.css :: --ok:#237032
require src/app/app.css :: --warn:#a35200
forbid src/app/app.css :: border-left:4px
forbid src/app/app.css :: #868e96
require src/app/app.css :: .errors{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--bad);border-radius:6px;background:#fff5f5}
require src/app/app.css :: .ok{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--ok);border-radius:6px;background:#ebfbee}
require src/app/app.css :: .warnings,.notes{margin-top:.8rem;padding:.6rem .9rem;border:1px solid var(--warn);border-radius:6px;background:#fff9db}
require src/app/app.css :: .cvals span{font-size:.75rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
```
