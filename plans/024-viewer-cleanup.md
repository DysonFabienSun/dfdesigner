# P24 — Foldable header and viewer cleanup

Status: ready
Base: e0bebee; update to the P23 merge before starting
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
- [ ] S1 Store and validate `header` in `src/state.mjs` and `/api/state`. Check: state tests for default, legacy file, invalid value and preserved fields.
- [ ] S2 Add the fold, compact header and compact file row. Check: both states at 820, 1240 and 1440 px.
- [ ] S3 Add the first-run, single-image and two-item changes. Check: captures against D6.
- [ ] S4 Update SPEC. Check: it matches the Decisions.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass.
- [ ] Fold, stop the server, reopen: the choice is kept. The same after closing only the window.
- [ ] Folding on a scrolled board with a pick keeps the scroll position and the pick, and does not reload the frame.
- [ ] With extra files at 1440 × 900 the board starts at 274 px expanded and at most 114 px compact.
- [ ] The fold works with Tab and Enter and shows a focus ring.
- [ ] Width badge, Back link and an invalid `pass.yaml` notice are visible in both states.
- [ ] First run, single image, small image, two items and three items match the Decisions.

## Out of scope
- Sidebar changes and the lightbox.

## Execution notes

## Review
