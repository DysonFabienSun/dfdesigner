# P2 — Sidebar rows stay on one line
<!-- File plans/002-sidebar-row-fit.md; ID P2. IDs: DFDesign standards/ids.md. -->

Status: review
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
- [x] S1 Apply Q32–Q34 in `src/ui/app.css` and `src/ui/sidebar.js`. — check: CDP screenshot (AGENTS.md rule) of the P1 sidebar fixture with an extra registered missing pass titled `An unusually long missing pass title for the sidebar`, saved to `.scratch/2026-12-09-002/sidebar.png`.

## Acceptance checks
- [x] Left bar, dark theme, fixture from S1: every row in Recent and the tree is one line (each row's `getBoundingClientRect().height` equals that of a short single-line row in the same section, ± 1 px); the long missing pass shows `An unusually long…` then the full "Missing" tag; Recent project labels truncate before names. Screenshot `.scratch/2026-12-09-002/sidebar.png`.
- [x] Hovering a truncated row's link shows its full title via the `title` attribute (checked by reading the attribute over CDP).
- [x] `node --test tests/` → all pass (no test changes expected).

## Out of scope
- Resizable left bar, row redesign, fonts.

## Execution notes

Baseline: `44892924a3495e2b260c75818c118b1483e1507d`, 2026-12-09. The working tree on `main` was clean and only the plan and its index changed since `b53b0b6`. `node --test tests/` passed 14 of 14. Headless Ego CDP on the P1 fixture plus the newly registered missing pass measured 48 px for the long missing row in both sections and for the original missing row in Recent, versus 32 px for short rows. The baseline tooltip showed `Studio / Layout studies / An unusually long missing pass title for the sidebar` in both sections. Baseline evidence is in `.scratch/2026-12-09-002/baseline.png` and `baseline.json`.

- S1: `04eda19`. Captured and visually checked the dark sidebar screenshot after applying Q32–Q34.
- `node .scratch/2026-12-09-002/sidebar.mjs final` at `04eda19` verified all 10 Recent rows and 8 visible tree rows measured 32 px with their contents aligned on one line. The dark sidebar measured 280 px. The long Recent row showed `An unusually long…` and the full `Missing` badge. The indented tree row showed a shorter prefix and the full badge. The original missing row kept its full name and ellipsized `Studio`. Action buttons kept their baseline horizontal positions and 24 px widths.
- The same CDP command at `04eda19` verified all 18 link `title` attributes. The long row in Recent had `An unusually long missing pass title for the sidebar · Studio` and the tree row had `An unusually long missing pass title for the sidebar`.
- `node --test tests/` at `04eda19` passed 14 of 14 with zero failures or skips.

Evidence: `.scratch/2026-12-09-002/sidebar.png` and `final.json`.

Follow-ups: None.

Blocked: None.

Summary: Sidebar pass links use a single flex line. Recent project labels use the space left after the pass name and `Missing` badge. Native tooltips provide the full pass title and include the project in Recent. All acceptance checks passed with no deviations.

## Review

### R1 — 2026-12-09
Verdict: pass
Reviewed: 4489292..ae4c95b
Checks run:
- `node --test --test-reporter=tap tests/` at ae4c95b → 14 passed, 0 failed (run by the reviewer).
- Diff read by the reviewer: `src/ui/app.css` `.pass-link` `nowrap`; `.recent-project` `flex: 1 0 0` with `max-width: max-content` (takes only leftover space, so it shortens before the name); `.missing-label` `flex: none`; `src/ui/sidebar.js:14` title is `<title> · <project>` in Recent, `<title>` elsewhere (Q34). `recent` comes from the row context (`:4`, set at `:89`).
- Screenshot `.scratch/2026-12-09-002/sidebar.png` inspected by the reviewer: every row one line; `An unusually long…` + full `Missing` tag in Recent and tree; `Missing board · Stu… · Missing` shows project-first truncation; star buttons in place.
- 18 rows at 32 px via CDP, tooltip attributes, `git diff --check` → accepted from Execution notes at 04eda19.
Findings: none.