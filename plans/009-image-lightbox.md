# P9 — Image lightbox
<!-- File plans/009-image-lightbox.md; ID P9. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 6d6361c
Created: 2026-12-11 · Approved: 2026-12-11

> Small change requested directly by the owner, to be implemented by the planner (no Codex worker).

## Goal
Clicking an image file of a pass opens it in a lightbox: the rest of the window is darkened behind it, with prev/next buttons, a counter you can type a number into, and the filename shown the whole time. Images inside HTML boards (buttons with pictures, etc.) are not affected.

## Context
- `src/ui/viewer.js` `displayPass(pass, itemName)`: a route with an item (`#/pass/<id>/<file>`, `dom.js` `route()`) shows that item "focused": header with "Back to grid"/"Back to board" plus `.full-pane` holding `media()`. Tiles (`tile()`) link to that route; grid tiles and the board's `.side-items` strip both use it.
- Item kinds come from `src/pass.mjs` `itemKind`: `html`, `image` (PNG, GIF, …), `video`.
- `src/ui/app.js`: Escape → `backToPass()` (drops the item from the route); `hashchange` → `openRoute()`, which refetches the pass and re-renders. Watch events (`reload`, `snapshot`, `show`) call `openRoute` again using the current hash.
- Images inside boards live in a sandboxed iframe; nothing in the viewer reaches into it, so they are unaffected by design.

## Decisions
- D1 The lightbox replaces the focused view for `image` items only. The route stays `#/pass/<id>/<file>`, so `dfd show <image>`, reload and Escape keep working. HTML and video items keep the current focused view.
- D2 Under the lightbox the pass renders as it would without an item (grid, or board plus strip), so closing returns to exactly that.
- D3 Backdrop covers the whole window, sidebar included, at about 70% black; the image is fitted (`object-fit: contain`) above a footer. Nothing sits at the top, so the pass header is never covered by lightbox text (owner, S2).
- D4 Prev/next step through the pass's `image` items in tile order and wrap around. Frameless ‹ › buttons either side of the counter in the footer (owner, S2); ←/→ keys too. Moving uses `history.replaceState` and updates only the lightbox (no refetch, no extra history entries).
- D5 Counter `n / total`, plain text (the typed-number input was dropped by the owner in S2). Always shown; the prev/next buttons are hidden when there is only one image.
- D6 Footer, always visible: counter row; then filename (`item.file`), pixel size (from the loaded image) and first-generated time; then `project / subject / pass title`. No close button.
- D7 Closing: Escape, or a click anywhere, the image included, except the ‹ › buttons → back to the pass route (owner, S2).

## Steps
- [x] S1 `src/ui/viewer.js` lightbox (D1–D7), styles in `src/ui/app.css`, SPEC main-pane line. — check: headless CDP screenshots against a synthetic image pass in `.scratch/2026-12-11-009/` show the darkened lightbox with filename, counter and buttons; typing a number, ←/→ and Escape behave as D4–D7; `node --test tests/` passes.
- [x] S2 Owner feedback after S1: frameless ‹ › beside the counter, no counter input, more informative title moved to the footer (no overlap with the pass header), clicking the image closes. — check: `node .scratch/2026-12-11-009/qa.mjs` → ok; screenshots show the footer layout.
- [x] S3 Zoom (owner, after S2): − / level / + / 1:1-Fit toggle after a divider in the controls row; scroll wheel zooms around the cursor; drag pans when zoomed (a drag never closes); keys + = − 0 1. Zoom is relative to the fit size, never below fit, at most 1600% of natural size, clamped so the image never leaves the stage, and resets for every image. Lightbox moved to `src/ui/lightbox.js` (served by `src/server.mjs`), `itemTime` to `src/ui/dom.js`. — check: `node .scratch/2026-12-11-009/qa.mjs` → ok.
- [x] S4 Footer design pass (owner, after S3; DFDesign art `app-themes/dfdesigner` D1): one 13 px UI size, mono filename 12 px; SVG icons with 9 px ink; digits trimmed to cap height; icon side bearing 12 px; divider 12 px; rhythm 16 / 10 / 16 px; counter on the window axis with the zoom tools in the bottom-right corner (D1-Q1c, recommended, pending the owner's answer). — check: `node .scratch/2026-12-11-009/measure.mjs s1c` (ink centres within 0.5 px of the row centre, counter 0 px off axis); `qa.mjs` → ok.

## Out of scope
- Slideshow, pinch gestures beyond the wheel, video or HTML items in the lightbox, images inside boards.

## Execution notes
Baseline: 6d6361c, 2026-12-11. `node --test tests/` → 20/20.
- S1: lightbox in `src/ui/viewer.js` (`openLightbox`, `closeLightbox`), styles in `src/ui/app.css`, SPEC main-pane line. `node --test tests/` → 20/20. `node .scratch/2026-12-11-009/qa.mjs` (headless Ego over CDP, synthetic 4-image pass registered with `dfd show --no-window`) → ok: tile click opens at 2/4 over the grid; →, wrap both ways, prev button; typing 2 jumps, 99 clamps to 4, "x" reverts; ← ignored while typing; Escape and backdrop click close back to the pass route; deep link opens the lightbox.
Evidence: .scratch/2026-12-11-009/2-lightbox.png, 3-icon.png
Deviations: the first QA pass showed tall images overflowing the controls, fixed by making the stage a flex box.
- S2: `node .scratch/2026-12-11-009/qa.mjs` (updated: no input checks, image click closes) → ok; `node --test tests/` → 20/20. Screenshots refreshed.
- S3: `node .scratch/2026-12-11-009/qa.mjs` → ok (wheel 87%→158%, drag moves 80×40 px and stays open, 0/1:1/Fit, + button and key = 136%, − back to fit, next image resets to fit); `node --test tests/` → 20/20. The real server was restarted to serve the new module. Evidence adds 4-zoomed.png.
- S4: measured before/after with `.scratch/2026-12-11-009/measure.mjs` (2× screenshot, ink bounds per element) and `variants.mjs` (layouts a/b/c); board `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/01-lightbox-footer/board.html`. `qa.mjs` → ok; `node --test tests/` → 20/20.
Follow-ups: the QA pass "Lightbox fixture" (DFDesigner / QA) now shows in the sidebar; hide it or prune `.scratch/`.
