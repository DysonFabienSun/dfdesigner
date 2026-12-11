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
- D3 Backdrop covers the whole window, sidebar included, at about 70% black; the image is fitted (`object-fit: contain`) with margin for the controls.
- D4 Prev/next step through the pass's `image` items in tile order and wrap around. Buttons at the left and right edges; ←/→ keys too (ignored while the counter input has focus). Moving uses `history.replaceState` and updates only the lightbox (no refetch, no extra history entries).
- D5 Counter `[n] / total` at the bottom: a number input; Enter or blur jumps to it, clamped to 1…total; a non-number reverts. Always shown, even for one image; the prev/next buttons are hidden when there is only one.
- D6 Filename (`item.file`) and first-generated time sit in a top bar that never fades; a close button (×) at the top right.
- D7 Closing: ×, Escape, or a click on the backdrop (not the image or controls) → back to the pass route.

## Steps
- [x] S1 `src/ui/viewer.js` lightbox (D1–D7), styles in `src/ui/app.css`, SPEC main-pane line. — check: headless CDP screenshots against a synthetic image pass in `.scratch/2026-12-11-009/` show the darkened lightbox with filename, counter and buttons; typing a number, ←/→ and Escape behave as D4–D7; `node --test tests/` passes.

## Out of scope
- Zoom/pan, slideshow, video or HTML items in the lightbox, images inside boards.

## Execution notes
Baseline: 6d6361c, 2026-12-11. `node --test tests/` → 20/20.
- S1: lightbox in `src/ui/viewer.js` (`openLightbox`, `closeLightbox`), styles in `src/ui/app.css`, SPEC main-pane line. `node --test tests/` → 20/20. `node .scratch/2026-12-11-009/qa.mjs` (headless Ego over CDP, synthetic 4-image pass registered with `dfd show --no-window`) → ok: tile click opens at 2/4 over the grid; →, wrap both ways, prev button; typing 2 jumps, 99 clamps to 4, "x" reverts; ← ignored while typing; Escape and backdrop click close back to the pass route; deep link opens the lightbox.
Evidence: .scratch/2026-12-11-009/2-lightbox.png, 3-icon.png
Deviations: the first QA pass showed tall images overflowing the controls, fixed by making the stage a flex box.
Follow-ups: the QA pass "Lightbox fixture" (DFDesigner / QA) now shows in the sidebar; hide it or prune `.scratch/`.
