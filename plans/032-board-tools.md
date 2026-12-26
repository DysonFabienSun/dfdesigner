# P32 — Screen sizes and version history

Status: draft
Base: 5bae032 (re-verify after P31)
Created: 2026-12-26 · Approved:

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/032-board-tools` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The owner can view any HTML board at common screen sizes, step through its earlier versions, and compare one with the latest. Agents need no new steps beyond an optional version tag.

## Context
- Design reference: D8e (see P31). The bar sits above the board.
- 177 of 184 HTML passes hold exactly one HTML file. Three Website passes carry a `phone.html` that only frames the board at 390 and 820 px.
- All HTML in the library totals 8.5 MB; 35 passes load files from outside their folder; one pass folder in ten is above 70 MB. Versions must store what the board loads, not the folder.
- `src/snapshots.mjs` already loads every board headless on each show, so the files it requests are known.
- The header `[` and `]` keys must work wherever the focus is. The board is a cross-origin frame, so `inject.js` forwards keys as it does for Escape.

## Decisions
- Q1 Sizes: Fill, Phone 390 × 844, Tablet 820 × 1180, Laptop 1440 × 900, 16:9 1920 × 1080, and Rotate. Scaled down to fit, never up. Each board opens at Fill. The width badge and amber edge are off at a fixed size.
- Q2 Version control: one joined control, `‹ [  D4c · 3h  ] ›`. Arrows and brackets are 12 px drawings on one centre line; brackets in the lead colour (owner: D8b-Q2a, D8c-Q1a).
- Q3 Keys `[` and `]` work across the whole app by physical key, so a Chinese input method does not matter. They are ignored in text fields, with modifiers, and while settings or a menu is open (owner, chat on D8d).
- Q4 `Compare with latest` puts a slider between the open version and the latest. Disabled on the latest (owner: D8b-compare).
- Q5 Versions and Compare appear only for a pass with exactly one HTML file (owner: D8b-compare).
- Q6 Settings gains Board tools: Screen sizes and Version history, both on. They only show or hide controls; versions are saved either way.
- Q7 `dfd show <folder> --tag D4b`: the same tag as the latest version replaces it; a new tag adds a version; an older version's tag is refused with the next free tag suggested (owner's idea, chat on D8b).
- Q8 Without a tag: unchanged content saves nothing. Changed content replaces the latest version if the owner has not opened it, and otherwise adds one.
- Q9 The `dfd show` reply says which happened: `Updated D4b.` or `Saved D4c as a new version.` With several HTML files it adds that versions are off and that one HTML file is better.
- Q10 A new tag starts with no saved picks; the earlier picks stay with their version. A fix, or a version without a tag, keeps them. Older versions are read-only.
- Q11 Storage: the DFDesigner data folder, by content hash, holding the files the board loaded. Files above 5 MB are left out and come from the current folder. At most 500 MB in total; the oldest versions go first, and each board keeps its latest two.
- Q12 A board can declare itself a web page. Then `dfd show` checks it at 390 px and reports content that is cut off. Other boards get no such note.
- Q13 The skill tells agents to use one HTML file and not to make phone or tablet copies.

## Steps
To be written against the code after P31 is accepted.

## Out of scope
- P33. Restoring an old version into the pass folder.

## Execution notes

## Review
