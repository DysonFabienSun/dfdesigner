# P20 — Narrow pane hint
<!-- File plans/020-narrow-pane-hint.md; ID P20 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: done
Base: 775c3f4
Created: 2026-12-16 · Approved: 2026-12-16 (owner: go)

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
When an HTML board shown full size is wider than the pane showing it, so part of it is clipped or pushed off the side, DFDesigner says so quietly. The pane's right edge glows, and a small badge in the pass header gives the widths. Both go away once the pane is wide enough. The board's content is never changed or reflowed. Snapshots never show the hint, and a board that declares a design width wider than 1440 px is snapshotted at that width.

## Context
- Owner report (handoff from dfsorter, 2026-12-16): boards looked broken until the window was maximized. Examples: dfsorter `.scratch/2026-12-16-021-review-nav/review-nav/board.html` and `.scratch/2026-12-15-020-l10n/cjk-typography/board.html`.
- Both examples are fluid boards with a 900–1000 px max width, not fixed-width boards. Their nav rows are `white-space:nowrap; overflow:hidden` inside `minmax(0,1fr)` grid columns, so a narrow pane clips them without any sideways document scroll. A document-level `scrollWidth > clientWidth` check misses both. A scan for clipped elements catches both.
- Presentation board with the options and the owner's picks: `.scratch/2026-12-16-narrow-pane-hint/narrow-pane-hint/board.html` (git-ignored). Option **e** is the visual reference for the edge and the badge (`.edge.few`, `.badge` in its `<style>`).
- `src/ui/viewer.js`:
  - `displayPass(pass, itemName)` shows a full-size board in `.full-pane` through `media(pass, item)`. That happens for the single HTML item of a pass, or for an HTML item opened from the grid (`focused`). `media` sets `activeFrame = { frame, id, item }`, which `boardFrame()` returns.
  - `header(pass, backLabel, shown)` builds `.pass-header` (`.pass-labels`, then an optional `.back` link).
  - Grid tiles show PNG snapshots or scaled `live-preview` iframes and are not affected.
- `src/ui/inject.js` is injected into every served board (`injectScript` in `src/pass.mjs`). It runs only inside a frame (`window.parent === window` → return) and posts `dfd-escape`, `dfd-open-external`, `dfd-select` and `dfd-restore` to `viewerOrigin`. It already has a rAF-throttled `MutationObserver` on `document.body`.
- `src/ui/app.js` message listener (around line 108) accepts messages only from `boardFrame().frame.contentWindow` with origin `boardOrigin`. Boards are served on the board port and are cross-origin to the viewer, so the viewer cannot inspect board DOM. Detection has to run in `inject.js`.
- `src/capture.mjs` `capturePage(command, url)` loads the board URL alone in headless Ego at `Emulation.setDeviceMetricsOverride { width: 1440, height: 900 }`. `inject.js` returns early there because the page is top-level, and viewer chrome is never captured.
- Full-pane images use `object-fit: contain` (`src/ui/app.css` `.full-pane :is(img, video)`) and never clip, so they need no hint.
- `src/ui/pixel-scale.js` + `tests/pixel-scale.test.mjs` show the pattern for a pure UI helper with a Node test.
- `skills/dfdesigner/SKILL.md` is the skill the agents use (`~/.claude/skills/dfdesigner` links to it).
- Theme: `src/ui/tokens.css`. `--dfs-status-attention: #FFCD86` is the hint colour.

## Decisions
- Q1 Presentation: the pane's right edge pulses 3 times and then stays faint, and a badge in the pass header gives the widths (owner: Q1e). The pulse catches the eye; it doesn't nag after that.
  - Edge: a 14 px strip on the right side of `.full-pane`, `position:absolute; top:0; right:0; bottom:0; pointer-events:none`. It is a gradient from transparent to `--dfs-status-attention` at 55 % alpha. The animation is opacity 0.2 → 0.85 → 0.2 over 2.4 s, ease-in-out, 3 times, then holds at 0.28.
  - The pulse restarts whenever the hint goes from hidden to shown (board opened, window narrowed again). It does not restart while the hint stays shown during a resize.
  - With `prefers-reduced-motion: reduce`, there's no pulse, only the steady 0.28 strip.
  - Superseded for the edge by Q10 (2026-12-16, after R2).
  - Badge: placed in `.pass-header` after `.pass-labels`, before `.back`, `align-self:center`. It is a pill in mono 12 px, text in `--dfs-status-attention` on a dark amber ground (reference: option e `.badge`).
  - Text with a declared width: `<pane> / <declared> px ⟷`, e.g. `720 / 980 px ⟷`, with title `Designed for 980 px. Widen the window to see everything.`
  - Text without one: `<pane> px · clipped ⟷`, with title `Content is clipped at this width. Widen the window to see everything.`
  - `<pane>` is the iframe's `clientWidth`, rounded.
- Q10 Edge strength (owner, after R2: "The amber strip is like 5x too narrow. It should be blatantly obvious, and not disappear after a few pulses."):
  - The edge is 72 px wide (inside the scrollbar offset from R1-A). Its gradient runs from transparent to `--dfs-status-attention` at 85 % alpha.
  - It pulses for as long as the hint shows: opacity 0.45 → 1 → 0.45 over 2 s, ease-in-out, infinite. It never settles to a faint hold.
  - With `prefers-reduced-motion: reduce`, it holds steady at opacity 0.85.
  - Pointer events stay off, and the badge is unchanged.
- Q11 Pulse and brightness (owner, after R3: "It doesn't really pulse and it's a tad too bright. The width is good though."; then Q11a). This machine has Windows animation effects off, so the viewer's WebView2 reports `prefers-reduced-motion: reduce` and the Q10 edge held steady at 0.85.
  - The edge pulses whatever the reduced-motion setting. Remove the `prefers-reduced-motion` rule for `.fit-edge`; other reduced-motion rules stay.
  - The gradient runs from transparent to `--dfs-status-attention` at 60 % alpha. The pulse is opacity 0.35 → 0.9 → 0.35, 2 s, ease-in-out, infinite.
  - The width stays 72 px, and the scrollbar offset, pointer events and badge are unchanged.
- Q2 Detection: use the declared width when the board has one; otherwise scan for clipped content (owner: Q2a, default). The tag is exact and gives a target width; the scan covers existing untagged boards.
  - Tag: `<meta name="dfd-min-width" content="1000">`. Valid values are integers 320–7680. Anything else is ignored, as if absent.
  - Declared: the hint shows when `window.innerWidth` inside the frame is less than the declared width. The scan is not used.
  - Undeclared: the hint shows when the document scrolls sideways (`documentElement.scrollWidth - documentElement.clientWidth >= 2`), or when any visible element clips sideways.
    - "Clips sideways" means computed `overflow-x` is `hidden` or `clip` and `scrollWidth - clientWidth >= 2`.
    - "Visible" means `getClientRects().length > 0` and computed `visibility` is not `hidden`.
  - The scan stops at the first hit and looks at no more than 5000 elements (`document.body.querySelectorAll('*')` in document order).
- Q3 Ellipsis: elements whose computed `text-overflow` is `ellipsis` are skipped by the scan (owner: Q3a, default). They are designed to shorten.
- Q4 Snapshot width: when a board declares a valid width above 1440, the snapshot is captured at that width, height 900 (owner: Q4a, default). Otherwise it stays 1440 × 900. The record of what the owner saw should not be clipped by the capture itself.
- Q5 Message: `inject.js` posts `{ type: 'dfd-fit', declared: <number|null>, width: <innerWidth>, clipped: <bool> }`. It sends after `load`, after `document.fonts.ready`, on `resize` and on DOM mutations (reusing the existing rAF throttle), and only when the value changed since the last send. `clipped` is the Q2 result: the declared comparison when declared, the scan otherwise. (planner) One message type keeps the protocol small; the viewer decides only on `clipped`.
- Q6 Viewer state: `app.js` forwards `dfd-fit` from the active board frame to a `viewer.js` export, e.g. `setBoardFit(fit)`. It shows the edge and badge when `clipped`, and hides them otherwise. `displayPass` and `displayMessage` reset the hint (hidden) along with `activeFrame`. The badge's pane number comes from `fit.width`. (planner)
- Q7 Pure helper: put the label/title logic in `src/ui/fit-hint.js`, e.g. `fitHint({ declared, width, clipped }) → { show, label, title }` and `parseDeclaredWidth(content) → number|null`. Test it in `tests/fit-hint.test.mjs`. `inject.js` is a classic script and cannot import, so it keeps its own copy of the 320–7680 parse with a comment pointing at `fit-hint.js`. (planner)
- Q8 Grid view, strip thumbnails, images, video, lightbox: no hint (handoff question; settled by the code). Only a full-size board can be clipped by the pane.
- Q9 Docs: SPEC.md gets the behaviour, and `skills/dfdesigner/SKILL.md` gets one bullet telling board authors to add `dfd-min-width` with the width the board is designed for. DFDesign `design/passes.md` lives in another repo; the planner updates it after this plan, so the executor does not touch it. (planner)

## Constraints
- Never change board content or layout. Injected code reads only, except for messages it posts. Add no styles to the board.
- Hint elements must not intercept clicks on the board (`pointer-events:none` on the edge) or change the size of the iframe or header. The header may grow by at most the badge's line height when it wraps on very narrow widths.
- No UI framework, no build step, no new dependency. The server binds 127.0.0.1 only. No writes to pass folders other than the existing ones.
- The selection, escape and external-link messages keep working unchanged.
- Snapshot size is unchanged for boards without a declared width above 1440.

## Steps
- [x] S1 Helper and test. Add `src/ui/fit-hint.js` (`parseDeclaredWidth`, `fitHint`) and `tests/fit-hint.test.mjs`. Cover: parse of `"980"`, `" 1400 "`, `"abc"`, `"100"`, `"9000"`, `""` and null; declared with width below, equal to and above the declared width; undeclared clipped and not clipped; exact label and title strings from Q1. Also add `/fit-hint.js` wherever `src/server.mjs` lists served UI files, if it still lists them.
  - check: `node --test tests/fit-hint.test.mjs` passes.
- [x] S2 Board-side detection. In `src/ui/inject.js`, read the meta tag, run the Q2/Q3 scan, and post `dfd-fit` per Q5.
  - check: open a fixture board (below) inside a test page iframe or in the viewer of a fixture server. Narrowing the frame produces `clipped:true` and widening produces `clipped:false`. A board with only ellipsis labels stays `clipped:false`. Log through a temporary listener in `.scratch/`.
- [x] S3 Viewer hint. In `app.js` and `viewer.js`, plus `app.css`, add the edge and badge per Q1/Q6, including reduced motion and the pulse restarting on hide → show.
  - check: the fixture in the viewer at a narrow width shows the edge pulsing 3 times, then faint, plus the badge with the right numbers. Widening hides both, and narrowing again replays the pulse.
- [x] S4 Snapshot width (Q4). In `src/capture.mjs` `capturePage`, after load, read the declared width with `Runtime.evaluate`. If it is valid and above 1440, call `Emulation.setDeviceMetricsOverride` again with that width and height 900, wait two animation frames, then capture.
  - check: `dfd show --no-window` on a fixture declaring 1800 writes a PNG of 1800 × 900; an undeclared fixture gives 1440 × 900 (read the PNG IHDR or use any image size tool already present).
- [x] S5 Docs.
  - `SPEC.md` → Showing/Window: a short paragraph on the hint (edge + badge, declared width or clipped scan, full-size boards only, never in snapshots) and the snapshot width rule.
  - `skills/dfdesigner/SKILL.md`: one bullet under Show a pass about adding `<meta name="dfd-min-width" content="N">` with the board's design width. Without it, the viewer can only guess from clipped content.
  - Mark F-ideas if any; tick and fill Execution notes.
  - check: `rg -n "dfd-min-width" SPEC.md skills/dfdesigner/SKILL.md` shows both.

Fixture boards (synthetic, under `.scratch/2026-12-16-020-narrow-pane/`, not committed):
- `fluid-clip/board.html`: no meta. It copies the shape of the example, with a 3-column grid of `110px minmax(0,1fr) minmax(0,1fr)` holding `nowrap; overflow:hidden` rows of 7 tabs, `max-width:1000px`.
- `declared/board.html`: `dfd-min-width` = 1200, plain content that never clips.
- `ellipsis/board.html`: no meta, labels with `overflow:hidden; text-overflow:ellipsis; white-space:nowrap` only.
- `wide-1800/board.html`: `dfd-min-width` = 1800, a fixed 1800 px row.

Use a fixture server per AGENTS.md → Verification (scratch `DFD_DATA_DIR`, separate `DFD_PORT`/`DFD_BOARD_PORT`, `DFD_EXTERNAL_OPEN_LOG`; confirm the fixture server owns both ports before registering a pass).

## Acceptance checks
- [x] `node --test tests/fit-hint.test.mjs` → pass.
- [x] Headless Ego/CDP on the fixture server's viewer, dark theme (the only theme). Pane widths are the viewport minus the 280 px sidebar. Screenshots go under `.scratch/2026-12-16-020-narrow-pane/`:
  - `fluid-clip` at viewport 1100 × 800: amber edge on the right of the board pane and badge `<n> px · clipped ⟷` in the header. At viewport 1600 × 900: neither shows.
  - `declared` at 1300: badge `1020 / 1200 px ⟷` (or the actual iframe width) and the edge. At 1600: neither shows.
  - `ellipsis` at 1100: no hint.
  - Visual reference: presentation board option e (`.scratch/2026-12-16-narrow-pane-hint/narrow-pane-hint/board.html`).
- [x] Same fixture at 1100: an element at the board's right edge, under the strip, still receives clicks (for example a `data-q` option there still writes `selections.yaml`).
- [x] After the pulse (wait at least 8 s), the edge's computed opacity is about 0.28. With `Emulation.setEmulatedMedia` `prefers-reduced-motion: reduce`, there is no running animation (`document.getAnimations()` on the edge is empty or finished).
- [x] Multi-board pass of `fluid-clip` + `ellipsis` in grid view: no hint. Opening `fluid-clip` from the grid at 1100 shows it.
- [x] Image-only pass at a narrow width: no hint.
- [x] `dfd show --no-window` on `fluid-clip` → snapshot 1440 × 900 with no amber strip. On `wide-1800` → snapshot 1800 × 900.
- [ ] `dfd open` against the real data folder after the change: the existing dfsorter `review-nav` board at a narrow window shows the hint (owner checks visually).

## Out of scope
- Changing or reflowing boards, auto-zoom or scale-to-fit.
- Hints for images, video, grid tiles or the lightbox.
- Vertical clipping.
- Counting how many elements clip, or pointing at them.
- DFDesign `design/passes.md` (planner does it separately, Q9).

## Execution notes

Baseline: `28a63b7`, 2026-12-16. Clean worktree. Since Base `775c3f4`, only the approved plan and index row were added. `node --test tests/fit-hint.test.mjs` reported “Could not find 'tests/fit-hint.test.mjs'”. The viewer had no fit message or hint, and capture always used 1440 × 900. The server already serves matching UI modules by filename.

- S1: `88f0594`, `node --test tests/fit-hint.test.mjs` → 3 passed, 0 failed.
- S2: `ebab8b2`, `node .scratch/2026-12-16-020-narrow-pane/qa.mjs detection` → fluid at 820 reported clipped, fluid at 1320 cleared, and ellipsis at 820 stayed clear.
- S3: `6535f5b`, `node .scratch/2026-12-16-020-narrow-pane/qa.mjs viewer` → 2400 ms × 3, opacity 0.28 after 8.1 s, replay after hide → show, and no restart during continuous clipping. Badge and strip cleared when widened. Reduced motion ran 0 animations.
- S4: `d674d66`, `node .scratch/2026-12-16-020-narrow-pane/qa.mjs snapshot` ran `dfd show --no-window` on both fixtures → PNG IHDR 1440 × 900 for fluid-clip and 1800 × 900 for wide-1800.
- S5: `38445d4`, `rg -n "dfd-min-width" SPEC.md skills/dfdesigner/SKILL.md` → SPEC.md line 34 and skill line 14.

Final checks at `38445d4`:

- `node --test tests/fit-hint.test.mjs tests/pass.test.mjs tests/selections.test.mjs` → 11 passed (including all 3 helper tests), 0 failed.
- `node .scratch/2026-12-16-020-narrow-pane/qa.mjs final` → verified both listener ports belonged to the fixture process before registration. The fluid board showed `820 px · clipped ⟷` at 1100 and cleared at 1600. The declared board showed `1020 / 1200 px ⟷` at 1300 and cleared at 1600. Ellipsis-only, grid and image-only views stayed clear. Opening the fluid board from the grid showed the hint.
- The same run clicked through the strip and wrote `Q1: a` to `selections.yaml`. The pulse ran 2400 ms × 3, held at 0.28 opacity after 8.1 s, replayed after hide → show, and stayed steady at 0.28 with 0 animations under reduced motion.
- The same run checked fresh CLI snapshots. PNG IHDR was 1440 × 900 for fluid-clip and 1800 × 900 for wide-1800. The fluid snapshot's right-edge sample matched the board background.
- `node bin/dfd.mjs open` → “Restarted DFDesigner: code changed.” Real server health returned `ok: true`, version `9ba867a31e06`. The registered `review-nav` pass was present. Its narrow-window visual check is pending owner confirmation as specified.

Evidence: `.scratch/2026-12-16-020-narrow-pane/` contains `detection.log`, `viewer.log`, `snapshot.log`, `final.log`, and screenshots `fluid-clip-1100.png`, `fluid-clip-1600.png`, `fluid-clip-reduced-motion.png`, `declared-1300.png`, `declared-1600.png`, `ellipsis-1100.png`, `multi-board-grid-1100.png`, `multi-board-focused-1100.png` and `image-only-1100.png`.

Follow-ups: The planner's DFDesign `design/passes.md` update from Q9 and the owner's native-window visual check.

Proposed AGENTS.md rules: Explicitly emulate both `prefers-reduced-motion` values when checking animations with Ego/CDP (Ego inherited reduced motion on this machine).

Blocked: None.

Summary: Full-size HTML boards report declared or detected clipping to the viewer. The amber edge and width badge clear as soon as the board fits. Snapshots use a wider valid declaration when present. No implementation deviations.

### Response to R1 — 2026-12-16

- R1-A [must] fixed in `8864935`. The active frame reports its scrollbar width and the viewer offsets the strip by that width. A root resize observer updates the offset when the scrollbar appears or disappears without a frame resize.
- `node .scratch/2026-12-16-020-narrow-pane/qa.mjs scrollbar` → before the fix, the 15 px scrollbar covered the strip and the content-side pixel was the background RGB (16, 20, 26). After the fix, at 1100 × 800 the strip ended at x=1085, the content-side pixel was amber RGB (48, 45, 40) in reduced motion, and dragging the scrollbar moved the board from scrollY 0 to 313. Toggling the scrollbar at the same viewport width moved the strip with it.
- `node --test tests/fit-hint.test.mjs` → 3 passed. `node .scratch/2026-12-16-020-narrow-pane/qa.mjs final` → passed pulse, reduced motion, click-through, view states and both snapshot sizes. A copy of the reviewer's `real.mjs` reran the two board fixtures at 1100, 1366 and 1920 with the same badge visibility and refreshed screenshots.
- Evidence: `.scratch/2026-12-16-020-narrow-pane/tall-clip-1100-before.png`, `.scratch/2026-12-16-020-narrow-pane/tall-clip-1100.png`, `.scratch/2026-12-16-020-narrow-pane/r1-a-after.log`, and `.scratch/2026-12-16-020-review/assets-r1-a/`.

### Response to Q10 — 2026-12-16

- The 72 px edge uses an 85% amber gradient endpoint and repeats a 2 s ease-in-out pulse at 0.45 → 1 → 0.45 opacity. Reduced motion holds at 0.85 opacity. The badge, pointer behavior and R1-A scrollbar offset are preserved. SPEC.md describes the updated pulse.
- `node .scratch/2026-12-16-020-narrow-pane/qa.mjs scrollbar` and `node .scratch/2026-12-16-020-narrow-pane/qa.mjs final` passed. At 1100 × 800 the tall fixture measured 72 px and ended at x=1085, immediately left of the 15 px scrollbar. A trusted click reached the button under the strip and dragging the thumb scrolled 313 px. The normal-motion pulse was still running after 8.1 s, and reduced motion held at opacity 0.85 with no animation. These checks supersede the original pulse duration and resting-opacity checks.
- `node .scratch/2026-12-16-020-review/real-q10.mjs` passed on the `review-nav` and `cjk-typography` copies from `real.mjs`. Both measured 72 px with a 15 px scrollbar at 1100 × 800, showed the 2 s infinite pulse and the 0.85 reduced-motion hold, and received trusted clicks through the strip.
- `node --test tests/fit-hint.test.mjs` → 3 passed, 0 failed. Captures and logs are under `.scratch/2026-12-16-020-narrow-pane/q10/`.

## Review

### R1 — 2026-12-16
Verdict: fix needed
Reviewed: 775c3f4..9b43109
Checks run:
- `git diff 775c3f4..9b43109`: steps S1–S5 match the Decisions. No scratch committed, no out-of-scope changes (run by the reviewer)
- `node --test tests/fit-hint.test.mjs` → 3 pass, 0 fail (run by the reviewer at 9b43109)
- `node .scratch/2026-12-16-020-review/real.mjs` drives a fixture server on 48330/48331 (ports verified as the fixture's) with copies of the real dfsorter `review-nav` and `cjk-typography` boards, at viewports 1100/1366/1920 (run by the reviewer):
  - review-nav → `820 px · clipped ⟷`, `1086 px · clipped ⟷`, clear at 1920. The rows really clip at 1366.
  - cjk-typography → clipped at 1100, clear at 1366 and 1920.
- Pixel sample of the 1366 capture at x = −1…−20 → (252,245,234), (152,146,138)…(142,140,138), then the board ground. That is the iframe's scrollbar track and thumb, with no amber visible (run by the reviewer).
- Fixture detection, viewer states, pulse/reduced motion, click-through, grid, image-only and snapshot IHDR checks → accepted from Execution notes at 38445d4 (only the evidence commit followed).
Evidence: `.scratch/2026-12-16-020-review/sheet/sheet.html`
Findings:
- **R1-A** [must] `src/ui/app.css` `.fit-edge` (`inset: 0 0 0 auto`) and `src/ui/viewer.js` `setBoardFit`: on any board taller than the pane, the 14 px edge is drawn over the board's own vertical scrollbar, which is about 15 px wide with a light track. The amber hardly shows, so the hint mostly fails on real boards. The fixtures were short, so they had no scrollbar. Expected: the edge is visible against the board content beside the scrollbar. For example, `inject.js` adds `scrollbar: innerWidth - documentElement.clientWidth` to `dfd-fit` (include it in the change key), and the viewer sets the edge's `right` to that many px. Verify with a tall clipped fixture at 1100 (the amber is visible left of the scrollbar, and the scrollbar still drags).
- **R1-B** [note] `src/ui/inject.js` now observes attributes and character data across the whole document. A board that changes attributes every frame runs the clip scan every frame (up to 5000 elements). Acceptable now; idea F12.
- **R1-C** [note] Proposed AGENTS.md rule (emulate both `prefers-reduced-motion` values in Ego/CDP animation checks): adopt, under Verification.

### R2 — 2026-12-16
Verdict: pass
Reviewed: 9ea958f..1283c48
Checks run:
- `git diff 9ea958f..1283c48 -- src tests`: `inject.js` adds `scrollbar` to `dfd-fit` (included in the change key) plus a root `ResizeObserver`, and `viewer.js` sets the edge's `right`. Nothing else changed (run by the reviewer)
- Pixel sample of `.scratch/2026-12-16-020-review/assets-r1-a/review-nav-1366.png` and `cjk-typography-1100.png` at x = −4…−36 → scrollbar (139,139,139) at −4/−12, then amber fading (53,52,47), (43,44,42), (31,36,38) into the board ground (run by the reviewer on the executor's rerun of `real.mjs`)
- Tall fixture: amber left of the 15 px scrollbar, thumb drag scrolled 313 px; `node --test tests/fit-hint.test.mjs` → 3 pass; `qa.mjs final` → pass. Accepted from Response to R1 at 8864935
Earlier findings:
- R1-A [must] fixed (8864935), verified by the pixel sample above
- R1-B [note] recorded as F12
- R1-C [note] awaiting the owner's decision on the AGENTS.md rule
Findings: none

### R3 — 2026-12-16
Verdict: pass
Reviewed: 44f10c5..9d5840e
Checks run:
- `git diff 44f10c5..9d5840e -- src SPEC.md tests`: only `.fit-edge` width/gradient/opacity/animation and the SPEC sentence changed, matching Q10 exactly (run by the reviewer)
- `.scratch/2026-12-16-020-narrow-pane/q10/review-nav-1100-reduced.png` inspected: a 72 px amber band left of the scrollbar, plainly visible, badge unchanged (run by the reviewer)
- Infinite 2 s pulse, reduced motion at 0.85, click-through, tall fixture and both real-board copies, 3 helper tests → accepted from Execution notes at 9d5840e
Earlier findings:
- R1-C [note] still awaiting the owner's decision on the AGENTS.md rule
Findings: none

### R4 — 2026-12-16
Verdict: pass (accepted by owner)
Reviewed: 31338a4..779b5cf
Checks run:
- `git diff` of the worker's uncommitted Q11 change: `.fit-edge` reduced-motion override removed, gradient 60 %, pulse 0.35 → 0.9 over 2 s infinite, SPEC sentence updated. Matches Q11 (run by the reviewer)
- The worker hit its Codex usage limit before running its Q11 checks. The owner checked the result in the real viewer and accepted it. The planner committed the change as 779b5cf and stopped the worker.
Earlier findings:
- R1-C [note] adopted in AGENTS.md (d7df70d)
Findings: none
