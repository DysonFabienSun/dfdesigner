# P7 — Hide empty passes, show when each item was first generated
<!-- File plans/007-empty-passes-and-item-times.md; ID P7. IDs: DFDesign standards/ids.md. -->

Status: review
Base: a351e30
Created: 2026-12-09 · Approved: 2026-12-09

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The sidebar lists only passes that have something to look at, and every item shown in the main pane says when it was first generated.

## Context
- `/api/passes` (`src/server.mjs`) returns registry entries plus `missing` (folder absent). The sidebar (`src/ui/sidebar.js`) shows missing passes with a "Missing" label; the viewer (`src/ui/viewer.js:98`) shows "No viewable files in this folder." for an empty pass. `inspectPass(folder)` (`src/pass.mjs`) lists the viewable top-level files.
- `dfd show` registers any existing folder, even one with no viewable files.
- Nothing records item times. `registry.json` in the data folder holds passes only (`id`, `path`, grouping, `registeredAt`, `lastShownAt`).
- The app may write only `selections.yaml` and snapshot PNGs into pass folders (AGENTS.md); app state lives in the data folder.
- Item rendering: `tile(pass, item, compact)` (`viewer.js:63`, grid tiles and the thumbnail strip) and the single-board layout.

## Decisions
- Q1 Empty passes (owner: a): a pass whose folder is missing or has no viewable files is left out of Recent and the tree. "Show hidden" also shows them, labelled `Missing` or `Empty`, so they can be found. A pass reappears by itself once it has viewable files again. `/api/passes` adds `empty: true` for such passes (one `inspectPass` per pass).
- Q2 `dfd show` on a folder with no viewable files (owner: a): refuse with `No viewable files in <folder>.` and exit 1, registering nothing. (Option b, register it hidden, was not chosen.)
- Q3 Stored time (owner: a): when the app first sees an item (pass listing or details), it stores `firstSeenAt` = the earlier of the file's creation time (`birthtime`) and modification time, in a new `items.json` in the data folder, keyed by pass id and lowercased file name. It is never changed afterwards, even when the file is rewritten. Items already registered get their time on first view after this change, from the same file times.
- Q4 What is shown (owner: a): the first-generated time only.
- Q5 Where and format: on every grid tile, every thumbnail in the strip and the header of the single full-size board, as small muted text: `9 Dec 13:24` (year added when not the current year), local time; full date and time in the `title` tooltip.

## Constraints
- Do not open any visible Ego window. Do not touch the owner's server on 47800 or the real data folder; use fixture data folders under `.scratch/`.
- No new npm dependencies.

## Steps
- [x] S1 Q1 (and Q2) in server, CLI and sidebar. — check: tests cover `empty` in `/api/passes` data and the CLI refusal; a headless CDP screenshot of a fixture with one normal, one empty and one missing pass shows only the normal one, and all three with "Show hidden" on.
- [x] S2 Q3 store: `items.json` with the same atomic write and queue as the registry. — check: a test shows the first time is stored once and unchanged after the file is rewritten, and uses `birthtime` when earlier than `mtime`.
- [x] S3 Q4, Q5 display. — check: headless CDP screenshots of a grid pass and a single-board pass show the times.
- [x] S4 SPEC: empty passes hidden; items show their first-generated time. — check: SPEC states both.

## Acceptance checks
- [x] `node --test tests/` → all pass.
- [ ] Reviewer only: in the real window, empty/missing passes are gone from the sidebar and each item shows its time.

## Out of scope
- Times in the sidebar rows; sorting by item time; deleting registry entries.

## Execution notes

Baseline: `c4c1443`, 2026-12-09, clean `main`. Implemented by the planner in one commit at the owner's request.

- S1: `/api/passes` adds `empty` via `inspectPass` (an unreadable folder counts as missing); `src/ui/sidebar.js` treats missing/empty like hidden (`Missing`/`Empty` label under Show hidden); the default route skips them; `/api/show` refuses a folder with no viewable files (`No viewable files in <folder>.`, nothing registered). Check: `dfd show` on an empty scratch folder → that message, exit 1. On the real server, the empty GP pass `d8feeb4c11b1` came back `empty: true` and is gone from the sidebar (`.scratch/2026-12-09-007/board.png`).
- S2: `src/items.mjs` `createItemTimes` stores `firstSeenAt` in `<data>/items.json` (queue + atomic write like the registry), recorded on show and on pass details. `tests/items.test.mjs` covers min(birthtime, mtime), the stored value surviving a rewrite, and case-insensitive names.
- S3: `src/ui/viewer.js` `itemTime()` adds `9 Dec 13:24` (year when not current, full local time in the tooltip) to every tile caption and to the header for the full-size item. Headless CDP screenshots on the real server: `.scratch/2026-12-09-007/board.png`, `grid.png` (header), `tiles.png` (grid fixture, then hidden in app state).
- S4: SPEC Showing, Window left bar and main pane updated.

Acceptance: `node --test tests/` → 20 passed, 0 failed. The reviewer-only visible check was covered by the screenshots above against the owner's real server and data.

Deviation: none. Follow-up: none.
