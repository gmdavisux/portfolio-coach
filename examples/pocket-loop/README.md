# Worked example: Pocket Loop (fictional)

**Example data only.** Dana Reyes, Reyes Product Studio, Helion Tools and the Pocket Loop
project are made up. Nothing here describes a real person, client, or product.

This folder shows the whole v0 flow, one step per folder:

| Step | What | Where |
| --- | --- | --- |
| 1 | The consultant's answers to the fixed questions | `1-answers.json` |
| 2 | The prompt the app builds for each page (what you paste into an AI) | `2-prompts/` |
| 3 | A sample AI reply for each page, chatter included | `3-ai-replies/` |
| 4 | The static site the app generates from those replies | `site/` |

In `site/`, the Pocket Loop hero uses a drawn stand-in image (labeled "EXAMPLE ART") to show
an attached file replacing a placeholder. Every other suggested shot that is not optional
shows a striped "Image needed" box, which is what a real user sees until they upload a photo.

Open `site/index.html` straight from disk, or serve the folder (`npx serve examples/pocket-loop/site`).

Regenerate everything with `npm run example`.
