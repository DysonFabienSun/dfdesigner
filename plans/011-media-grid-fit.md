# P11 — Media grid keeps its tiles; small images stay crisp
<!-- File plans/011-media-grid-fit.md; ID P11 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: review
Base: f5f2619
Created: 2026-12-12 · Approved: 2026-12-12

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
A pass with many media files shows a scrolling grid of whole tiles, each with its filename, and small raster images (icon frames of 16–48 px) appear sharp at a whole-number scale instead of stretched and blurred. Promotes F6.

## Context
- Owner report 2026-12-12: the pass `DFDesign art / icon-themes/admin / final` (37 files: SVG and PNG frames 16–256 px plus a check sheet) showed tiles about 4:1 instead of 16:10, no filenames, and blurry small frames ("looks more like a vault in a casino than something I can click on"). Screenshot: `.scratch/2026-12-12-tile-grid-squash/owner-screenshot-admin-final.png`.
- Cause 1, rows squashed (verified with a fixture using the real `src/ui/app.css`: `.scratch/2026-12-12-011-tile-grid/before.html|png` vs `after.html|png`): `#pass` is a flex column (`app.css:129`) and `.item-grid` (`app.css:168`) is a flex child with `overflow: auto`, so it gets the pane's height. Its rows are implicit `auto` tracks, and `.tile` has `overflow: hidden` (`app.css:177`), so a tile's minimum contribution is 0: once the tiles are taller than the pane, every row shrinks to share the height instead of the grid scrolling, and `.tile-caption` (`app.css:240`) is clipped away. `grid-auto-rows: max-content` on `.item-grid` fixes it in the fixture.
- Cause 2, blur: `.thumbnail img` is `width/height: 100%; object-fit: contain` (`app.css:211`), so a 16 px PNG is stretched to the 16:10 thumbnail with smooth filtering. The `.side-items` strip (`app.css:222`, 64 px high) uses the same rule.
- Tiles are built by `tile()` in `src/ui/viewer.js:66`; images by `media()` (`viewer.js:35`). Item kinds come from `src/pass.mjs` (`.svg` is kind `image`, `pass.mjs:16`). HTML items use snapshot PNGs or live iframes and are not affected.
- Lightbox (P9, `src/ui/lightbox.js`): "fit" shows the image `object-fit: contain` (`app.css:258`); `fitRatio()` (`lightbox.js:83`) is rendered width over natural width, so a 16 px PNG fits at about 40× with smooth filtering.
- Tests: `node --test tests/<file>`; `tests/index.js` imports each `*.test.mjs`. UI QA per AGENTS.md: server on a fixture data folder under `.scratch/`, headless Ego over CDP.
- Agents now show finished files on a composed `sheet.html` instead of a raw folder (DFDesign v1.9.0 `design/passes.md` → Sheets), so a 37-file media pass is rarer, but the grid must still hold up.

## Decisions
- Q1 Small raster scale in tiles: the largest whole number that fits the thumbnail, capped at 4×. (owner: Q1b, via `go`) 16 px → 64, 32 → 128, 48 → 144 when the box allows. Reads as "a small image, enlarged", crisp, without 11× mosaics.
- Q2 Scale label: a tile showing an image above 1× carries a small muted badge `4×` in its thumbnail corner. (owner: Q2a, via `go`) The owner can tell a 16 px frame from a 64 px one at a glance.
- Q3 Lightbox: when the fitted size is larger than the natural size of a raster image, render with hard pixels (`image-rendering: pixelated`); zoom and the actual-size toggle are unchanged. (owner: Q3a, via `go`)
- Q4 What counts as a small raster: kind `image`, extension not `.svg` (PNG, JPEG, GIF, WebP all count), and natural width and height both smaller than the thumbnail box. SVG keeps today's `contain` scaling, which is already sharp.
- Q5 Re-fit: the scale is recomputed when the image loads and when the grid's width changes (one `ResizeObserver` on the grid or strip, not one per tile).
- Q6 The grid fix is CSS only: `.item-grid { grid-auto-rows: max-content; }`. Tile aspect (16:10), columns, gaps and captions are otherwise unchanged.

## Constraints
- Viewer-only rules in AGENTS.md hold: nothing is written to pass folders.
- No new npm dependencies; plain JS modules, no build step.
- Board passes (one HTML item + strip), the lightbox's controls and keyboard, and HTML snapshot thumbnails behave as before.

## Steps
- [x] S1 Grid rows keep their size: add `grid-auto-rows: max-content` to `.item-grid` in `src/ui/app.css` — check: the fixture `.scratch/2026-12-12-011-tile-grid/before.html` (37 tiles, 1240×900) renders 16:10 tiles with captions and a scrolling grid once it uses the edited `app.css`.
- [x] S2 Pure scale helper: new `src/ui/pixel-scale.js` exporting `pixelScale(naturalW, naturalH, boxW, boxH, cap = 4)` → integer ≥ 1, or 0 when the image is not smaller than the box in both axes (meaning: use `contain` as today); `tests/pixel-scale.test.mjs` covers 16/32/48/256 px in a 280×175 box and in the 64 px strip box, the cap, and non-square images; add it to `tests/index.js` — check: `node --test tests/pixel-scale.test.mjs` passes.
- [x] S3 Tiles use it: in `viewer.js`, for small raster images (Q4) set explicit pixel width/height from `pixelScale`, class `pixel` (`image-rendering: pixelated; position: static; width/height as set`), and the `N×` badge (Q2) when N > 1; one `ResizeObserver` per grid/strip re-applies it (Q5). Grid and `.side-items` strip both — check: the S1 fixture with PNG frames 16/32/48/256 shows 16 → 64 px, 32 → 128, 48 → 144 (box permitting), 256 contained; SVG tiles unchanged.
- [x] S4 Lightbox hard pixels: in `lightbox.js`, toggle a `pixel` class on the image when `fitRatio() * scale > 1` and the item is a raster (Q3); CSS `image-rendering: pixelated` for it — check: opening a 16 px PNG shows hard pixels at fit and when zoomed; a 2000 px PNG looks as before.
- [x] S5 SPEC: in `SPEC.md` → Window → Main pane, add one sentence: grid tiles keep their shape and the grid scrolls; small raster images show at a whole-number scale up to 4× with hard pixels and a scale badge; the lightbox shows enlarged raster images with hard pixels — check: diff reads as one added sentence.

## Acceptance checks
- [x] `node --test tests/pixel-scale.test.mjs` → all pass; `node --test tests/index.js` → all pass.
- [x] Media grid, many items: server on a fixture data folder under `.scratch/2026-12-12-011-media-grid/` with a registered pass of 37 images (PNG frames 16, 20, 24, 32, 48, 256 and SVGs, as in `art/icon-themes/admin/final`), headless Ego over CDP at 1440×900, dark theme: tiles 16:10 with filename and time visible, grid scrolls to the last tile, 16 px PNGs crisp at 64 px with a `4×` badge, SVGs unchanged. Capture before (Base) and after into `.scratch/2026-12-12-011-media-grid/`.
- [x] Board pass with strip (one HTML + several PNG frames): strip thumbnails 64 px high show small frames at 1–4× with hard pixels; the board is unchanged.
- [x] Lightbox on a 16 px PNG: hard pixels at fit and at 2× zoom; on a large screenshot PNG: smooth as before. Capture both.
- [x] Compared with the owner's screenshot (`.scratch/2026-12-12-tile-grid-squash/owner-screenshot-admin-final.png`), no squashed rows or missing captions remain. Rubric: DFS night theme as in `src/ui/tokens.css` (DFDesign `art/app-themes/dfdesigner/`).

## Out of scope
- Grouping or collapsing related files (e.g. frames of one icon) in the grid; agents use sheets for that (DFDesign `design/passes.md` → Sheets).
- Checkerboard backgrounds for transparency, per-tile zoom, changes to HTML snapshot tiles.
- Any change to how `dfd show <file>` chooses the pass folder.

## Execution notes
Baseline: `534f4f7`, 2026-12-12. `node --test tests/index.js` → 24 passed. Source and tests match the plan's listed base `f5f2619`. Headless Ego at 1440×900 reproduced clipped captions, no vertical scrolling (781 px client and scroll heights), and a 16 px tile drawn with smooth filtering. The same PNG opened at its natural 16×16 px (100%) in the lightbox.
- S1: `b429e80`. `node .scratch/2026-12-12-011-media-grid/grid-qa.mjs s1` → 37 tiles with complete captions, 286.33×178.95 px thumbnails (16:10), and 3,099 px of grid content in an 805 px scrollport at 1240×900. Inspected `s1-37-tiles.png`.
- S2: `875152b`. `node --test tests/pixel-scale.test.mjs` → 4 passed, covering grid and strip sizing, the cap, strict bounds, and both axes.
- S3: `1ba8209`. `node .scratch/2026-12-12-011-media-grid/grid-qa.mjs s3` → 37 complete captions, last tile reachable, and 16 and 32 px PNGs rendered at 64 and 128 px. SVG and 256 px thumbnails retained contain scaling. The 64 px board strip showed the tested scales and the board remained visible.
- S4: `9afe241`. `node .scratch/2026-12-12-011-media-grid/grid-qa.mjs s4` → 16 px PNG at 100% (16×16, native) and 200% (32×32, pixelated). SVG stayed smooth at 200%. The 2000 px PNG fit at 65% using smooth filtering.
- S5: `d09eefe`. `git diff -- SPEC.md` before commit → one added sentence in Window → Main pane.

Acceptance on `d09eefe`:
- `node --test tests/pixel-scale.test.mjs` → 4 passed, 0 failed. `node --test tests/index.js` → 28 passed, 0 failed. `git diff --check 534f4f7..HEAD` → no errors.
- `node .scratch/2026-12-12-011-media-grid/grid-qa.mjs after` → headless Ego over CDP at 1440×900 in the DFS night theme. All 37 thumbnails measured 16:10 with complete filename and time captions. At scrollTop 2860, the final `07-vector.svg` tile was visible. The 16 px raster measured 64×64 px with a `4×` badge and hard pixels. SVG and 256 px raster thumbnails used contain and smooth filtering. The 48 px raster refit 192 → 144 → 192 px as the viewport changed 1440 → 1240 → 1440 px.
- The 64 px strip rendered the 16, 20, 24, 32 and 48 px fixtures at 64, 60, 48, 64 and 48 px with hard pixels. Badges appeared at 4×, 3× and 2× and were absent at 1×. The board iframe screenshot region matched the baseline pixel-for-pixel.
- The 16 px lightbox fit stayed native at 100% (16×16). It rendered with hard pixels at 200% (32×32). The 2000 px image fit smoothly at 65%, and the SVG stayed smooth when zoomed. The owner screenshot and captured grid baseline both showed cropped rows and hidden captions. The final grid captures showed full tiles with captions at the top and bottom of the scrollport.

Evidence: `.scratch/2026-12-12-011-media-grid/` contains `s1-37-tiles.png`, `before-grid.png`, `after-grid.png`, `after-grid-scrolled.png`, `before-board-strip.png`, `after-board-strip.png`, `before-lightbox-small-fit.png`, `after-lightbox-small-fit.png`, `after-lightbox-small-200.png`, `after-lightbox-large-fit.png`, and `acceptance-ui.txt`. The fixture server used a source copy with only the listener ports and board origin changed for isolation. All screenshots were captured headlessly.

Follow-ups: The first QA probe collided with the running viewer and registered synthetic pass `9e2115be7559` there. The viewer stayed running and subsequent QA used isolated ports and data. The accidental fixture entry remains in the running viewer's library.

Proposed AGENTS.md rules: Use an isolated pair of listener ports for fixture UI QA and verify that the fixture server owns them before posting registrations (the default ports can already serve the owner's data).

Deviation: The coordinator confirmed the S4 acceptance checks should capture the 16 px PNG at native 100% fit, at 200% with hard pixels, and the 2000 px PNG at smooth fit. Baseline Ego fits a 16 px PNG at 16×16 px, so hard-pixel rendering applies when the user enlarges it, as specified by Q3.

Blocked: None.

Summary: Grid rows keep their full height and scroll with filenames and times visible. Grid and strip thumbnails scale small rasters in whole numbers up to 4×, with badges for enlargement. The lightbox retains native fit and uses hard pixels for enlarged raster images. The baseline and final captures show the grid fix and the approved lightbox behavior.

## Review
### R1 — 2026-12-12
Verdict: pass
Reviewed: 534f4f7..fa4a9b1
Checks run:
- `git diff 534f4f7..HEAD` read in full (run by the reviewer): S1 `grid-auto-rows: max-content` (`app.css`); S2 `src/ui/pixel-scale.js` + 4 tests; S3 `viewer.js` `fitThumbnail()` with one `ResizeObserver` per grid/strip, `isRasterImage()` excludes `.svg` (Q4), badge only above 1× (Q2); S4 `lightbox.js` toggles `pixel` when rendered scale > 1 for rasters (Q3); S5 one SPEC sentence. No stubs, no test changes beyond the new file, `.scratch/` ignored and not committed. `server.mjs` gains the `/pixel-scale.js` route the new module needs.
- `git show --stat fa4a9b1` (run by the reviewer) → plan files only, so results recorded at d09eefe stand for HEAD.
- `node --test tests/pixel-scale.test.mjs` → 4 passed; `node --test tests/index.js` → 28 passed; `git diff --check` clean, accepted from Execution notes at d09eefe.
- Screens inspected by the reviewer: `.scratch/2026-12-12-011-media-grid/after-grid.png` (16:10 tiles, filename and time on every tile, 16–48 px frames crisp with `4×` badge, SVG and 256 px contained), `after-board-strip.png` (strip frames at 4×/3×/2×/2×/1×, board unchanged), `after-lightbox-small-200.png` (hard pixels at 200%). DFS night theme as in `src/ui/tokens.css`. Compared with the owner's screenshot in `.scratch/2026-12-12-tile-grid-squash/`: squashed rows and missing captions are gone.
Findings:
- **R1-A** [note] Deviation accepted: the plan's Context wrongly said the lightbox fit enlarges small images; it shows them at 100%, so Q3 applies only when zoomed (coordinator answer during execution). A 16 px image therefore opens as a 16 px speck in a full window. Idea for a later plan: lightbox fit enlarges small rasters to a whole-number scale, as tiles do.
- **R1-B** [note] Proposed AGENTS.md rule (isolated listener ports for fixture UI QA, verify the fixture server owns them before registering): adopt. It caused a real stray registration, `9e2115be7559`, in the owner's running viewer; the owner can hide it under the pass list.
