# P24 — Foldable header and viewer cleanup

Status: done
Base: 054127a (P23 merged)
Created: 2026-12-25 · Approved: 2026-12-25

> **Executor:** start only when Status is `ready` and P23 is accepted. Read this whole file and `AGENTS.md` first. Work the Steps in order on a `plan/024-viewer-cleanup` branch and tick a step only after its named check has run on committed work. Never remove plan text.

## Goal
The header and extra files can be folded to give the board more room, the choice survives restarts, and a new user sees what to do first.

## Context
- With extra files at 1440 × 900, the board starts at 274 px. The compact mock starts it at 114 px.
- `src/ui/viewer.js` `header()` builds the breadcrumb, title, path button, notice and time; `displayPass()` adds the `.side-items` strip, fit badge and Back link. `src/ui/app.js` holds sidebar state from `/api/state`. `src/state.mjs` stores it in `state.json` in the data folder and only accepts known fields.
- `displayMessage('Select a pass.')` also shows when no pass exists.
- Rubric: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/06-viewer-cleanup/board.html` and its `assets/` (D6).

## Decisions
- D6-Q1, Q2 One fold switches header and files together (owner, 2026-12-25: "make it foldable and survive restarts between a and b, bundle Q2's a and b in the choices as well").
  - Expanded: the current header and file tiles (Q1a, Q2a).
  - Compact: one 56 px row with title, project and subject, time and a Copy path button, above a 57 px row of small previews with names (Q1b, Q2b).
- One setting for the whole viewer, not per pass. It applies to boards, grids and single items.
- It starts expanded, as today, until the user folds it (owner clicked Q1a; planner's default).
- Control: a chevron button at the right end of the header in both states, drawn like the sidebar's fold chevron, 32 px target. Accessible names "Collapse header" and "Expand header", with `aria-expanded`.
- Storage: `header: "expanded" | "compact"` in `state.json`. A missing or unknown value reads as `expanded`. If saving fails, keep the fold for this session and show the existing sidebar error.
- Folding never reloads the board, moves its scroll position or changes its picks. Build the header and strip once and switch them with CSS.
- The width badge, Back link and `pass.yaml` notice stay visible in both states. In compact, long titles truncate with the full title on hover. As width shrinks, drop the project text first, then the time. Hovering Copy path shows the full path.
- First run, when no pass is registered: "Nothing to show yet", one sentence, and a copyable example request, as on the board. Hide the empty Recent label. If passes exist but none is open, keep "Select a pass."
- A pass whose only item is an image shows it filling the pane; clicking opens the lightbox. Small images keep the whole-number scaling used by tiles.
- A grid of exactly two items uses two equal columns when the pane is at least 700 px wide.
- The sidebar stays as settled in D2–D4.

## Constraints
- No dependency or build step. Colours and type come from `tokens.css`.
- Existing `state.json` files load without migration, and saving the fold keeps every other field.

## Steps
- [x] S1 Store and validate `header` in `src/state.mjs` and `/api/state`. Check: state tests for default, legacy file, invalid value and preserved fields.
- [x] S2 Add the fold, compact header and compact file row. Check: both states at 820, 1240 and 1440 px.
- [x] S3 Add the first-run, single-image and two-item changes. Check: captures against D6.
- [x] S4 Update SPEC. Check: it matches the Decisions.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fold, stop the server, reopen: the choice is kept. The same after closing only the window.
- [x] Folding on a scrolled board with a pick keeps the scroll position and the pick, and does not reload the frame.
- [x] With extra files at 1440 × 900 the board starts at 274 px expanded and at most 114 px compact.
- [x] The fold works with Tab and Enter and shows a focus ring.
- [x] Width badge, Back link and an invalid `pass.yaml` notice are visible in both states.
- [x] First run, single image, small image, two items and three items match the Decisions.

## Out of scope
- Sidebar changes and the lightbox.

## Execution notes

Executed 2026-12-25 on `plan/024-viewer-cleanup`, base 5c595ef. Commits 589dde7 (S1), 012c14a (S2), 2bd9a31 (S3), 6c74c00 (S4), 7db2bc5 (shared pane reset), then these notes.

**Results** (on committed code at 7db2bc5)
- `node --test tests/index.js`: tests 52, pass 52, fail 0. `git diff --check main..HEAD` printed nothing.
- `bash .scratch/2026-12-25-024-check/run.sh`: 86 PASS, 0 FAIL. It drives an isolated viewer copy headlessly on ports 48130–48133 with scratch data folders and copies of the D6 sample passes. Captures: `.scratch/2026-12-25-024-check/out-135923/shots/`.
- Board start at 1440 × 900 with extra files: 274 px expanded, 114 px compact. Without extra files: 136 px expanded, 57 px compact. The same at 1240 and 820 px (short title, no notice).
- Widths 820, 1240 and 1440, both states: without and with extra files, width badge, invalid `pass.yaml` notice, long title, Back to board and Back to grid. All stay inside the pane; compact header 57 px and file row 57 px (56 px plus the rule). A row of ten files at 820 px scrolls sideways without growing.
- Fold on a scrolled board with a pick: scroll 120/700, the pick and a marker set in the board document are unchanged after three toggles; the frame and strip are the same elements.
- Keyboard: Tab from the path button reaches the fold; Enter toggles it; 2 px focus ring, 32 × 32 px, `aria-expanded` and the accessible names follow.
- Persistence: `state.json` holds `"header":"compact"`; still compact in a new page and after stopping and starting the isolated server. With `/api/state` blocked the fold held and the sidebar showed "Could not save sidebar state."
- First run at 1240 × 700, single image, small image (4×, hard pixels, badge), two items at panes 540–1160 and three items match the Decisions; captures compared with D6 `q1b`, `q2b`, `after`, `start-after`, `one-after` and `grid-after`.

**Not done**
- The persistence check is left unticked: "after closing only the window" was verified by closing and reopening a headless page, not a visible DFShell window. The reviewer runs that.
- No visible DFShell window was opened.

**Deviations and choices**
- The first-run text follows the D6 board, which has two sentences; the Decision says one.
- Compact drops the project, then the time, when the title would get less than 320 px (or less than its full length, if shorter). A longer title truncates beside them.
- The chevron sits at the same spot in both states. In expanded, the header keeps 56 px free on the right, so the width badge and Back link are 32 px further left and the path truncates earlier. Otherwise expanded matches D6 `before.png`.
- A 6 px adjustment to the first-run block's bottom padding is in the S4 commit.
- The checks set `roots.projects` in the scratch data folder so project names read as on the D6 captures.

## Review

### R1 — 2026-12-25
Verdict: pass
Reviewed: 5c595ef..33e6b3b
Checks run (all by the reviewer):
- `node --test tests/index.js` → 52 of 52 pass; `node --test tests/state.test.mjs` → 4 of 4; `git diff --check main..HEAD` → clean
- `.scratch/2026-12-25-024-check/run.sh` → no failures: both fold states at 820, 1240 and 1440 px, scroll, pick and frame kept, keyboard, server restart, failed save, first run, single, small, two and three items
- Visible DFShell window on an isolated data folder: saved compact, window closed and reopened, still compact
- Captures compared with D6: compact matches; expanded differs only by the fold button and its space
Findings:
- **R1-A** [should] `tests/index.js` does not import `state`, `explorer` or `fit-hint` tests, so the usual command skips 8 tests, including the new one for the fold. All 8 pass when run directly. This predates P24.
- **R1-B** [note] In one of four visible reopens the board was scrolled sideways. It did not happen in the next three and never happened headlessly. The window was in front at the time, so stray input is possible.
- **R1-C** [note] The deviations in the Execution notes are fine: the first-run wording is the board's, and the 320 px title threshold keeps titles readable.

Accepted by the owner, 2026-12-25. R1-A fixed by the reviewer on merge.
