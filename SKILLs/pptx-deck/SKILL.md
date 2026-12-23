---
name: pptx-deck
description: Create, inspect, retheme, and verify PowerPoint (.pptx) decks with exact slide counts, clean layouts, and source-traced figures.
---

# PowerPoint Deck Workflow (CactusClaw)

Use this skill whenever creating, transforming, or retheming `.pptx` presentations.

## 1. Single-Pass Inspection
- When reading or transforming an existing `.pptx`, write **one** script (for example using `jszip`) to extract all slide XML text, slide count, notes, and theme colors in a single pass before writing the output deck.
- Do not waste turns inspecting one slide at a time.

## 2. Building Decks with `pptxgenjs`
- Always set `pres.layout = 'LAYOUT_16x9'` using a valid `pptxgenjs` layout name.
- Always pass lowercase string shape names (`'rect'`, `'line'`, `'roundRect'`) to `slide.addShape(...)`.
- Keep slide text concise, avoid overlapping shapes, and use consistent palette and typography across slides.

## 3. Slide Count & Exact Source Figures
- **Strict slide count**: if the user asks for *N* slides, produce **exactly** *N* slides. Do **not** prepend an unrequested title or cover slide.
- **Exact figures**: copy source table and KPI numbers accurately from the source data (avoid unrequested rounding or inventing metrics unless the user explicitly asks for rounded summaries).

## 4. Mandatory Post-Write Verification
After writing the `.pptx` to the exact requested path:
1. Reopen the saved `.pptx` from disk (`verifyArtifactFromDisk` / JSZip) to confirm:
   - The file exists at the exact requested filename/path and is non-empty.
   - The package opens cleanly and has the exact expected slide count.
   - Every required heading and source-traced figure appears in the extracted slide text.
2. If any check fails, fix and re-verify before finishing (up to 3 rounds).
3. In your final response, report the exact path, slide count, and verified figures—or state plainly what could not be verified.
