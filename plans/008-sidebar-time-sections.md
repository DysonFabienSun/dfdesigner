# P8 — Sidebar time sections
<!-- File plans/008-sidebar-time-sections.md; ID P8. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 6fd5c30
Created: 2026-12-09 · Approved: 2026-12-09

> Small change requested directly by the owner and implemented by the planner (no Codex worker).

## Goal
Below Recent, the sidebar's Project → Subject → Pass tree is split into foldable time sections, titled like Recent.

## Decisions
- Q1 Sections, by each pass's `lastShownAt`, first match wins: Within 24 hours, Within 3 days, Within a week, This month (same calendar month), This year, Earlier (before this year; added by the planner so old passes are not lost). A section with no passes is not shown.
- Q2 Each section title is a toggle (▸/▾, styled like Recent). Sections are open by default; a closed section is stored as `period:<id>` in a new `collapsed` field of `state.json` (app state).
- Q3 Inside a section the tree is as before (project, subject, three newest plus "Older (n)"); the "Older" expansion key now includes the section.
- Q4 Hidden, missing and empty passes follow the same rules as before ("Show hidden").

## Steps
- [x] S1 `src/state.mjs` `collapsed` field; `src/ui/sidebar.js` periods, `renderTree`, focus restore for section toggles; styles in `src/ui/app.css`. — check: `node --test tests/` 20/20; headless CDP screenshot `.scratch/2026-12-09-007/periods.png` shows "Within 24 hours" with the tree under it and no other sections (all passes are from today).
- [x] S2 SPEC left bar. — check: SPEC states it.

## Execution notes
Baseline: P7 accepted. Implemented in one commit by the planner. The real server was restarted to load the change.
