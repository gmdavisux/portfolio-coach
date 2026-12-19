# Portfolio Coach spacing and consistency audit

Date: 2026-12-18. Auditor: Pepper. Scope: builder UI in `src/app/app.css` (20,832 bytes, synced with Gary's Mac including the OpenCode Impeccable refinement and hover fixes), plus a brief generated-site section for `src/core/site-css.ts`. No code was changed for this audit. No inline styles were found in `main.ts`, `preview-panel.ts`, or `page-settings.ts`, so the builder's visual system lives entirely in `app.css`. That is good news: one file, value substitutions only.

## Summary judgment

The builder looks coherent at a glance because the color palette and layout are disciplined. Underneath, the numbers drifted. There are 16 font sizes where 6 would do, 44 distinct padding values, and 37 distinct hex colors, several of which duplicate tokens that already exist but go unused. None of this reads as broken. It reads as slightly uneven: headings that almost match, drawer insets that shift by a few pixels between zones, secondary text in four near-identical sizes. That unevenness is exactly what a consistency pass should remove, and it is all fixable by substituting values, with no redesign, no layout change, and no copy change.

The fix list below is bounded and packet-ready. Gary reviews, OpenCode implements in batches, each batch verified before the next.

## Inventory: builder (`src/app/app.css`)

### Font sizes: 16 distinct, 39 uses

| Value | Uses | Where |
|---|---|---|
| .9rem | 7 | qhelp, copied, danger-help, style-hex, stage-empty small, details.more summary, cvals p |
| .85rem | 6 | button.small, num, warn-small, log, acc-toggle, file-btn |
| 1.15rem | 4 | step h2, style-head h2, pcm h2, drawer-toggle chev |
| .7rem | 3 | tag, req/opt, edited-tag |
| .92rem | 3 | reply-hint, style-drawer lead, seg button |
| .95rem | 3 | pcp-sub, ctl-scroll lead, slot h4 |
| .72rem | 2 | pill, acc-status |
| .8rem | 2 | prompt, acc-meta |
| .75rem | 2 | thumb, cvals span |
| .88rem | 1 | revise-bar |
| 1.05rem | 1 | pcp-head h2 |
| .82rem | 1 | pcp-hint |
| .76rem | 1 | zone-label |
| 1.5rem | 1 | ctl-name |
| 1.4rem | 1 | publish-view h1 |
| .84rem | 1 | excerpt |

Body text is the implicit 1rem. So the working set is really 17 sizes. Four sizes (.82, .84, .85, .88) sit within 1px of each other. Three more (.9, .92, .95) do the same job, secondary text, at three sizes. The micro labels use .7, .72, .75, and .76 interchangeably.

### Font weights: 4 distinct, 25 uses

600 (11), 700 (7), 500 (4), 400 (3). This is healthy. No change.

### Letter-spacing: 6 distinct, 8 uses

.05em (2), -.01em (2), .02em, -.005em, .06em, .08em. Uppercase labels use .05, .06, and .08em in different places. Display type uses -.01em twice and -.005em once.

### Padding: 44 distinct values, 53 uses

Most common: 0 (6), .6rem .9rem (3), .25rem .6rem (2), .8rem 1rem (2). The other 40 values appear once each. Vertical paddings in use: .05, .1, .15, .2, .25, .35, .4, .5, .55, .6, .65, .7, .75, .8, 1, 1.25rem. That is 16 vertical steps where a 4px scale needs about 6.

### Margin: 27 distinct, 40 uses

Most common: 0 (8), .8rem 0 (5), 1rem 0 (2), .6rem 0 0 (2). One-offs include .45rem, .65rem, .9rem, 1.2rem top margins that match nothing else.

### Gap: 10 distinct, 26 uses

.5rem (7), .6rem (6), .45rem (4), 0 1rem (2), .75rem (2), .2, .3, .4, .8rem, 3px. Three gaps (.45, .5, .6) are used as if interchangeable.

### Border radius: 11 distinct, 33 uses

6px (12, controls), 8px (6), 10px (3, step/acc/stage-empty cards), 0 (3), 4px (2), 12px (2, panel/modal), 3px (code), 50% (num circle), 999px (edited-tag), plus the btn-group corner pair. Cards at 10, conflicts box at 8, seg container at 8, panel at 12: four container radii.

### Colors: 37 distinct hex values, 96 uses

Tokens exist in `:root` but three are defined and never used: `--ink-2` (#495057), `--surface` (#fff), `--surface-2` (#fafbfc). Meanwhile those exact hex values are hard-coded: #fff 34 times, #fafbfc 6 times, #495057 5 times. #fff4ec appears 5 times while `var(--tint)` is the same color. #eef0f3 appears 3 times while `var(--line-2)` is the same color and used once.

Near-duplicate grays: --line #dfe3e8, #dee2e6, #cfd5db, #c9d0d7, #c2cad3, #e9ecef. Six border grays. Near-duplicate warm tints: --tint #fff4ec, #fff4e6, #fff9f2, #fff9db, #fff3bf, #ffd8a8, #ffe8cc. Warning and error backgrounds have no tokens: #fff9db and #fff5f5 each appear 4 times as literals.

### Shadows: 6 distinct, 6 uses

Every shadow is a one-off: style drawer, preview panel, modal, pages drawer, seg hover, seg pressed. Three elevation tiers would cover all six.

### Line-height: 2 distinct, 2 uses

Only ctl-name (1.15) and drawer-toggle chev (1) set line-height. Everything else inherits the browser default, which is fine for body text but means headings and labels ride on an unspecified value.

### Control sizes

- Default button: padding .5rem .9rem, 1rem text.
- Small button and file-btn: padding .25rem .6rem, .85rem text. These two match each other. Good.
- Drawer toggle: padding .35rem .75rem, 1rem text. A third button size, between small and default.
- Seg button: padding .4rem .2rem, .92rem text.
- Text input: padding .5rem .6rem. Hex input: .35rem .45rem, .9rem text. Select in style drawer: padding .2rem, no font-size set. Three input heights in one panel family.
- Accordion summary: padding .65rem .85rem. Slot: .7rem 0. Pages button: .35rem .6rem.

### Drawer rhythm

Horizontal insets by zone: pages-scroll 0 .8rem, pages-foot .9rem sides, ctl-head 1rem, ctl-scroll 1rem, step inside ctl-scroll .8rem 1rem padding, acc summary .85rem sides, acc-body .9rem sides, zone-label 1rem. The left edge of content moves between .8, .85, .9, and 1rem depending on zone. This is the single most visible inconsistency in the drawer.

### Known P2 items, confirmed

- Placeholder contrast: the builder has no `::placeholder` rule at all, so placeholders use the browser default gray. The preview's empty-field placeholders use #adb5bd italic, which is light.
- Unthemed browser surfaces: no `color-scheme` declaration, select elements mostly unstyled outside the style drawer, scrollbars default. Checkboxes and radios were themed by the Impeccable pass via accent-color.
- 16 font sizes: confirmed above.

## Proposed system

Small, substitution-only. Nothing here changes layout structure, copy, or behavior.

**Type scale, 6 sizes plus body:** .72rem micro label, .85rem small, .9rem secondary, 1rem body, 1.15rem heading, 1.5rem display. The prompt textarea keeps .8rem monospace as a deliberate exception, since dense mono text is its job.

**Spacing scale, 4px base:** .25, .5, .75, 1, 1.25, 1.5rem. Drawer horizontal inset is 1rem everywhere. Card padding is .75rem 1rem in the drawer, 1rem 1.25rem for the standalone step card.

**Radius scale, 3 values:** 6px controls, 10px cards, 12px overlays. The seg container keeps 8px because it nests 6px buttons with 3px padding; that one is geometry, not drift. The num circle and edited-tag pill keep their shapes.

**Color tokens:** use the tokens that exist, add three that are missing (`--warn-bg`, `--bad-bg`, `--line-strong`), and retire the near-duplicate grays into `--line` or `--line-strong`.

**Shadows, 3 tiers:** small (seg), medium (drawers), large (panel and modal).

## Findings ranked by visual impact

1. **Drawer left edge wanders.** Insets of .8, .85, .9, and 1rem across pages-scroll, acc summary, acc-body, pages-foot, ctl-head, and ctl-scroll. Fix: 1rem horizontal inset in every drawer zone; card padding .75rem 1rem. Reason: alignment is the first thing the eye checks, and this is where the drawer feels uneven without an obvious cause.
2. **Secondary text in three sizes.** .9, .92, and .95rem all mean "smaller than body." Fix: all to .9rem (reply-hint, style-drawer lead, seg button, pcp-sub, ctl-scroll lead, slot h4). Reason: one secondary size reads as a decision; three reads as drift.
3. **Small text in four sizes.** .82, .84, .85, .88rem. Fix: all to .85rem (pcp-hint, excerpt, revise-bar). Prompt mono stays .8rem.
4. **Micro labels in four sizes and three tracking values.** .7, .72, .75, .76rem with .05, .06, .08em letter-spacing. Fix: .72rem and .06em everywhere (tag, req/opt, edited-tag, pill, acc-status, thumb, cvals span, zone-label).
5. **Heading sizes almost match.** Step, style drawer, and modal headings are 1.15rem; preview panel heading is 1.05rem; publish heading 1.4rem vs page name 1.5rem. Fix: pcp-head h2 to 1.15rem, publish-view h1 to 1.5rem. Reason: same rank, same size.
6. **Three button sizes, three input heights.** Drawer toggle sits between small and default; hex input and select sit below text input. Fix: drawer-toggle padding to .5rem .9rem is too big for the subbar, so instead set small button, file-btn, and drawer-toggle all to padding .35rem .75rem with .85rem text for small/file and 1rem for drawer-toggle, sharing one padding rhythm. Hex input padding to .5rem .6rem to match text inputs; style-drawer select padding to .5rem .6rem and font-size .9rem.
7. **Gap drift.** .45, .5, and .6rem gaps used interchangeably; .3, .4, .8rem one-offs. Fix: .5rem for inline control gaps, .75rem for section gaps. Map .45 and .6 to .5, .8 to .75, .3 and .4 to .5 where they separate controls, .2rem page-button internal gap stays.
8. **Radius variety.** Conflicts box 8px among 10px cards; tag and copied at 4px, code at 3px. Fix: conflicts to 10px, tag/copied/code to 6px.
9. **Token bypass.** #fff, #fafbfc, #495057, #fff4ec, #eef0f3 hard-coded while identical tokens exist unused. Fix: substitute var(--surface), var(--surface-2), var(--ink-2), var(--tint), var(--line-2). No visual change; this is hygiene that makes future theming possible.
10. **Gray and tint near-duplicates.** Six border grays, seven warm tints. Fix: #dee2e6 and #cfd5db to var(--line); #c9d0d7 and #c2cad3 to new --line-strong; #fff4e6 and #fff9f2 to var(--tint); #fff9db to new --warn-bg; #fff5f5 to new --bad-bg; #ffd8a8 borders stay, they are the warning border and read intentional.
11. **Shadow one-offs.** Six shadows. Fix: seg hover/pressed share the small tier; pages drawer and style drawer share medium; panel and modal share large.
12. **Placeholder and browser surfaces.** No builder ::placeholder rule, no color-scheme. Fix: add `::placeholder{color:var(--muted);opacity:1}` for builder inputs, add `color-scheme:light` to :root, give select the same border, radius, and padding as text inputs globally. Preview placeholder #adb5bd is a generated-site item, see below.
13. **Margin one-offs.** .45, .65, .9, 1.2rem top margins. Fix: snap to .5, .75, 1, 1.25rem respectively. The .8rem 0 rhythm (5 uses) becomes .75rem 0, and .6rem 0 becomes .5rem 0, so vertical rhythm lands on the scale.

## Generated site (`src/core/site-css.ts`), brief

Healthier than the builder: 7 font sizes, 4 radii, 3 gaps. Clear items only:

- Border radius: 4px (8 uses), 6px (6), .5rem (1, placeholder), 3px (1). The .5rem placeholder radius equals 8px and matches nothing; map to 6px. The 3px is edit chrome; map to 4px.
- Letter-spacing: -.015, -.01, .02, .045, .08, .11em. Display tracking at -.015 and -.01 could unify at -.01em. Kicker tracking .11em vs label .08em vs .045em: three uppercase treatments; unify labels at .08em, kicker stays at .11em, distinct from labels (Gary, Dec 18).
- Edit-chrome grays: #adb5bd (10), #ced4da (5), #868e96 (3), #dee2e6, #e9ecef, #6c757d. These are Bootstrap grays and mostly fine. The empty-field placeholder color #adb5bd on white is low contrast; #868e96 would read better while staying quiet. That is the known placeholder P2.
- Pinned values that block changes: 960px text measure, 1140px wide measure, image outline color #8a8a8a, 2.5rem row gap, exact h1 and section markup. Do not touch. The 2.5rem and 3rem section margins are off the builder scale but they are the site's own rhythm; leave them.

## OpenCode fix list

Hand this section to OpenCode as-is. Batches are ordered safest first. Verify after each batch before starting the next. All changes are in `src/app/app.css` unless a batch says otherwise. Value substitutions only.

### Rules for every batch

- Change values, not selectors, structure, copy, or behavior.
- Do not touch: generated-site measures (960/1140), image outline color, row gap, pinned markup, hover/active state colors fixed on 2026-12-18, the orange builder primary #e8590c, the blue generated-site default #0a58ca.
- Watch specificity: the global `button:hover:not(:disabled)` rule outranks single-class hover rules. Any hover rule you touch keeps its `:not(:disabled)` guard.
- After each batch: `npm test`, `npm run build`, `npm run smoke`, then a visual check of the drawer, one modal, and button hover states. Report the diff stat per batch. Do not commit; Gary reviews and commits.

### Batch 1: type scale

1. `.reply-hint`, `.style-drawer .lead`, `.seg button`: font-size .92rem to .9rem.
2. `.pcp-sub`, `.ctl-scroll .lead`, `.slot h4`: font-size .95rem to .9rem.
3. `.pcp-hint` .82rem, `.excerpt` .84rem, `.revise-bar` .88rem: to .85rem.
4. `.tag`, `.req`, `.opt`, `.edited-tag` .7rem; `.thumb`, `.cvals span` .75rem; `.zone-label` .76rem: all to .72rem.
5. Uppercase letter-spacing: `.req,.opt` and `.cvals span` .05em to .06em; `.zone-label` .08em to .06em. `.acc-status` already .06em, leave it.
6. `.pcp-head h2`: 1.05rem to 1.15rem.
7. `.publish-view h1`: 1.4rem to 1.5rem.
8. `.step h2` letter-spacing -.005em to -.01em.
9. Leave `.prompt` at .8rem monospace. Leave `.num` and `.drawer-toggle .chev` sizes.

### Batch 2: drawer rhythm and spacing scale

10. `.pages-scroll` padding 0 .8rem to 0 1rem.
11. `.pages-foot` padding .35rem .9rem .55rem to .5rem 1rem.
12. `.acc>summary` padding .65rem .85rem to .75rem 1rem.
13. `.acc-body` padding 0 .9rem .8rem to 0 1rem .75rem.
14. `.ctl-scroll .step` padding .8rem 1rem to .75rem 1rem; margin .75rem 0 stays.
15. `.ctl-head` padding .65rem 1rem .6rem to .75rem 1rem.
16. `.pages-pane>.zone-label` padding .7rem 1rem .3rem to .75rem 1rem .25rem.
17. Gaps: every `gap:.45rem` and `gap:.6rem` to `gap:.5rem`, except `.row` keeps .6rem if buttons crowd; check visually and report. `gap:.8rem` to .75rem. `gap:.3rem` and `gap:.4rem` to .5rem where they separate controls.
18. Margins: `.8rem 0` to `.75rem 0` (5 places), `.6rem 0` to `.5rem 0`, `.45rem 0 0` to `.5rem 0 0`, `.65rem 0` to `.75rem 0`, `.9rem 0 0` to `1rem 0 0`, `1.2rem 0 .4rem` to `1.25rem 0 .5rem`.

### Batch 3: controls

19. `button.small` and `.file-btn` padding .25rem .6rem to .35rem .75rem.
20. `.style-hex` padding .35rem .45rem to .5rem .6rem.
21. `.style-drawer select` padding .2rem to .5rem .6rem, add font-size .9rem.
22. Global select: add border 1px solid var(--line), border-radius 6px, background #fff, font inherit, matching text inputs.
23. `.acc-toggle` padding .25rem .3rem to .25rem .5rem. `.prompt-more` padding .35rem .3rem to .25rem .5rem. Same hit area, same shape.

### Batch 4: radius, shadow, color tokens

24. `.conflicts` border-radius 8px to 10px. `.tag`, `.copied` 4px to 6px. `code` 3px to 6px.
25. Shadows: `.seg button:hover` and `[aria-pressed=true]` both to `0 1px 3px rgba(0,0,0,.15)`. `.drawer` and `.style-drawer` both to `10px 0 28px rgba(0,0,0,.16)` with sign flipped for the right-side style drawer. `.pcp` and `.pcm` both to `0 16px 48px rgba(0,0,0,.25)`.
26. Add to :root: `--line-strong:#c9d0d7;--warn-bg:#fff9db;--bad-bg:#fff5f5`.
27. Substitute literals: #fff to var(--surface) except inside rgba and the topbar ghost border #fff6; #fafbfc to var(--surface-2); #495057 to var(--ink-2); #fff4ec to var(--tint); #eef0f3 to var(--line-2); #fff9db to var(--warn-bg); #fff5f5 to var(--bad-bg).
28. Grays: #dee2e6 and #cfd5db to var(--line); #c2cad3 to var(--line-strong); #fff4e6 and #fff9f2 backgrounds to var(--tint). Leave #ffd8a8, #ffe8cc, #fff3bf, #ebfbee, #ffe3e3; they are state colors with single jobs.
29. Add `color-scheme:light` to :root and `input::placeholder,textarea::placeholder{color:var(--muted);opacity:1}`.

### Batch 5: generated site, only if Gary approves

30. In `src/core/site-css.ts`: `.pc-placeholder` border-radius .5rem to 6px. Edit-chrome 3px radius to 4px.
31. Empty-field placeholder color #adb5bd to #868e96 (5 rules).
32. Display letter-spacing -.015em to -.01em (2 places). Do not touch measures, outline color, row gap, or markup.

### Verification, every batch

```bash
npm test
npm run build
npm run smoke
git --no-pager diff --stat
```

Then visual: drawer zones aligned at 1rem, headings one size per rank, button hovers still readable, Show/Hide hover has no background, Pages & Controls hover is ghost tint. If smoke pins a value you changed, stop and report the pin instead of editing the smoke to fit, unless the pin is exactly the value this list told you to change.

## Decisions (Gary, Dec 18, 2026)

1. Secondary text: .9rem everywhere, as proposed.
2. Seg container radius: keep 8px as is, nested geometry exception stands.
3. Generated-site kicker tracking: keep .11em as is, distinct from labels at .08em.
