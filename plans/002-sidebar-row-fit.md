# P2 — Sidebar rows stay on one line
<!-- File plans/002-sidebar-row-fit.md; ID P2. IDs: DFDesign standards/ids.md. -->

Status: ready
Base: b53b0b6
Created: 2026-12-09 · Approved: 2026-12-09
> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
Every pass row in the left bar stays on one line. When a row is too narrow, text is shortened with an ellipsis instead of the "Missing" tag (or other row metadata) wrapping onto a second line.

## Context
- F3 (from P1-R1-D) had two parts. The uneven path spacing was a missing system font, fixed outside the repo on 2026-12-09 by installing JetBrains Mono and Maple Mono CN (GP topic `2026-12-09 DFS mono fonts`). Only the row wrap remains.
- `src/ui/app.css:68-78` `.pass-link` is a flex row with `flex-wrap: wrap`, which lets `.missing-label` (`:86-87`) drop to a second line in Recent rows (P1 evidence `.scratch/2026-12-09-001/sidebar.png`: "Missing board · Studio" with "Missing" on its own line). `.pass-name` and `.recent-project` (`:80-84`) already truncate with ellipsis but can't, because the row wraps first.
- Rows are built in `src/ui/sidebar.js`.

## Decisions
- Q32 Wrapping: `.pass-link` never wraps (`flex-wrap: nowrap`). (planner; follows the owner's F3 report.)
- Q33 Shrink order when a row is too narrow: the project label in Recent (`.recent-project`) shortens first, then the pass name; the "Missing" tag never shrinks or wraps (`flex: none`). Star/hide/unhide buttons keep their current size and position.
- Q34 Full text stays reachable: each pass link gets a `title` attribute with the full pass title and, in Recent, ` · <project>`; no other tooltip UI.

## Constraints
- CSS and the `title` attribute only; no layout changes elsewhere, no new files.
- Left bar width stays 280 px.

## Steps
- [ ] S1 Apply Q32–Q34 in `src/ui/app.css` and `src/ui/sidebar.js`. — check: CDP screenshot (AGENTS.md rule) of the P1 sidebar fixture with an extra registered missing pass titled `An unusually long missing pass title for the sidebar`, saved to `.scratch/2026-12-09-002/sidebar.png`.

## Acceptance checks
- [ ] Left bar, dark theme, fixture from S1: every row in Recent and the tree is one line (each row's `getBoundingClientRect().height` equals that of a short single-line row in the same section, ± 1 px); the long missing pass shows `An unusually long…` then the full "Missing" tag; Recent project labels truncate before names. Screenshot `.scratch/2026-12-09-002/sidebar.png`.
- [ ] Hovering a truncated row's link shows its full title via the `title` attribute (checked by reading the attribute over CDP).
- [ ] `node --test tests/` → all pass (no test changes expected).

## Out of scope
- Resizable left bar, row redesign, fonts.

## Execution notes

## Review
