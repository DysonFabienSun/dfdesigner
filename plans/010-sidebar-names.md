# P10 — Consistent sidebar names
<!-- File plans/010-sidebar-names.md; ID P10. IDs: DFDesign standards/ids.md. -->

Status: ready
Base: 16c7d93
Created: 2026-12-11 · Approved: 2026-12-11

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The left bar groups and names passes the same way no matter who showed them or how. The same project appears once, scratch folders aren't treated as subjects, a worktree counts as its main repo, and the dates the time sections already show aren't repeated in names. Passes registered before this change pick up the new names without being shown again.

## Context
- `src/infer.mjs` `classify()` derives `{ project, subject, title }` from the pass path. It covers Claude scratchpads, Orca chat scratch, `roots.projects` (`<date>, Project, <name> mk<N>`), GP (topics and archives), DFDesign art (drops a trailing `passes`) and a grandparent fallback. `servingRoot()` shares the same `classify()`.
- `src/registry.mjs` `register()` saves `{ ...inferGrouping(path), ...overrides }` into `registry.json` at show time, so grouping is frozen when a pass is first shown. `list()` and `get()` return what was stored.
- `src/server.mjs` `show()` builds `overrides` from `dfd show --project/--subject/--title` and the `pass.yaml` `title`. `/api/passes` (l.242) and `/api/pass/:id` (l.249) return registry entries.
- `src/ui/sidebar.js` `groupPasses()` groups by the exact `project` and `subject` strings. Older-toggle keys are `JSON.stringify([period, project, subject])`. The breadcrumb (`viewer.js:44`) and the lightbox source line (`lightbox.js:71`) also show these fields.
- Tests: `tests/infer.test.mjs` (6 tests, one of which asserts `subject: '.scratch'`) and `tests/registry.test.mjs` (asserts stored override fields).
- Live registry at Base (owner's data folder, 17 passes) has these problems:

| Path (abridged) | Shown now | Problem |
|---|---|---|
| `Projects/…dflow mk1/.scratch/2026-12-11-013` | dflow › `.scratch` › `2026-12-11-013` | `.scratch` used as the subject; date repeated |
| `Projects/…dfdesigner mk1/.scratch/2026-12-09-007/grid-fixture` | `dfdesigner` › `.scratch/2026-12-09-007` › grid-fixture | as above |
| same repo, shown with `--project DFDesigner --subject QA --title "Lightbox fixture"` | `DFDesigner` › QA | a second project that differs only in case |
| `DFS/DFDesign-wt/std-dfdesigner-icon/.scratch/2026-12-09-dfdesigner-icon` | `std-dfdesigner-icon` › 2026-12-09-dfdesigner-icon | worktree branch used as the project |
| `DFS/DFDesign/.scratch/2026-12-09-dfdesigner-icon` | DFDesign › 2026-12-09-dfdesigner-icon | date repeated |
| `DFDesign/art/…/passes/01-lightbox-footer` | DFDesign art › app-themes/dfdesigner › 01-lightbox-footer | fine (unchanged) |

## Decisions
- Q1 Display style: names are shown as their slugs, lowercase and hyphenated, with no humanizing or title-casing. This keeps the `01-`/`01b-` pass order readable (owner: agreed 2026-12-11).
- Q2 `.scratch`: a `.scratch` segment directly under a project or worktree root is never part of the subject. For `<root>/.scratch/<topic>/<pass>`, the subject is `<topic>`. For `<root>/.scratch/<pass>`, the subject is `''`. The grandparent fallback for `X/.scratch/<pass>` already gives project `X` and subject `''`; keep that.
- Q3 Date prefix: strip a leading `YYYY-M-D` or `YYYY-MM-DD` followed by `-`, `_` or a space from every inferred title and from every inferred subject segment, using the regex `^\d{4}-\d{1,2}-\d{1,2}[-_ ]`. Do this only when something is left afterwards (a bare `2026-12-11` stays). Don't strip from overrides or from project names.
- Q4 Worktrees: a path segment ending in `-wt` (case-insensitive), followed by a branch folder, makes the project the segment without `-wt` (`DFDesign-wt` → `DFDesign`). Everything after the branch folder is grouped like a project path (Q2, Q3), and the serving root is the branch folder. This applies only when nothing earlier in `classify()` matched: scratchpad, Orca chat, projects root, GP and art keep priority.
- Q5 Inferred grouping is computed when the registry is read, not frozen. `registry.json` entries store `overrides` (only the keys actually given: CLI flags and the `pass.yaml` title) and stop storing `project`/`subject`/`title`. `list(roots)` and `get(id, roots)` return `{ ...inferGrouping(path, roots), ...overrides }`. Inference fixes then apply to old passes without them being shown again.
- Q6 Legacy entries: an entry without an `overrides` key gets `overrides = {}`, and its stored `project`/`subject`/`title` are ignored and removed on the next write. The cost is that one override (`Lightbox fixture` / `QA`) is lost, and any `pass.yaml` title only comes back when the pass is shown again. That's accepted, because guessing which stored values were overrides is unreliable.
- Q7 Project spelling: after merging, if a pass's `project` matches another listed pass's *inferred* project ignoring case, but the spelling differs, use the inferred spelling (`DFDesigner` → `dfdesigner`). Inferred names always win over overrides. Done in the registry read, so the sidebar, breadcrumb and lightbox all agree, and `sidebar.js` needs no change.
- Q8 App state: older-toggle and collapse keys that change because names changed are simply orphaned. There's no migration; the defaults apply.

## Constraints
- `servingRoot()` results are unchanged for every case in `tests/infer.test.mjs` except new worktree cases. File serving bounds must not widen.
- The pass id (`passId`, a hash of the path) and the stored `registeredAt`/`lastShownAt`/star/hide state are unchanged.
- The `dfd show` CLI flags and `pass.yaml` format are unchanged.
- The app still never writes inside pass folders.

## Steps
- [ ] S1 `src/infer.mjs`: add the `.scratch` rule (Q2), date-prefix stripping (Q3) and the `-wt` worktree branch (Q4). Update the `.scratch` assertion in `tests/infer.test.mjs` and add cases: `.scratch/<pass>`, `.scratch/<topic>/<pass>`, date stripping (including a bare date that stays), a worktree pass with its serving root, and art and GP unchanged. — check: `node --test tests/infer.test.mjs` passes
- [ ] S2 `src/registry.mjs` + `src/server.mjs`: store `overrides` (Q5), compute grouping on read with `list(roots)`/`get(id, roots)`, handle legacy entries (Q6), and fold project spelling (Q7). The server passes `await readRoots()` at both API routes. Update `tests/registry.test.mjs`: overrides persist and win; a legacy entry gets re-inferred; override `DFDesigner` folds to an inferred `dfdesigner`. — check: `node --test tests/registry.test.mjs tests/infer.test.mjs` passes
- [ ] S3 `SPEC.md`: add a short "Names" paragraph after the left-bar bullet that states Q1–Q4, Q5 and Q7 in product terms. — check: reading it
- [ ] S4 UI QA: build a fixture data folder under `.scratch/2026-12-11-010/` with a synthetic `registry.json` holding one pass per row of the Context table (same path shapes, synthetic roots in `config.json`, a few PNGs per pass folder), plus one legacy entry. Start the server on it and capture the sidebar headless over CDP. — check: screenshot matches Acceptance

## Acceptance checks
- [ ] `node --test tests/infer.test.mjs tests/registry.test.mjs` → all pass
- [ ] Sidebar, fixture data, dark theme, 1250×1330 (`.scratch/2026-12-11-010/sidebar.png`). Within 24 hours shows exactly these projects: `dflow` (subject-less passes `013`, `012-settings`), `dfdesigner` once (`grid-fixture` under subject `007`; the overridden pass under `QA`), `DFDesign` once (`dfdesigner-icon` twice: main repo and worktree), and `DFDesign art` unchanged. No `.scratch`, no `std-…` project, no `YYYY-MM-DD-` at the start of any row.
- [ ] The same fixture: the breadcrumb and lightbox source line for the worktree pass read `DFDesign` with no branch name. The board still loads, showing that the serving root works.
- [ ] Row layout matches the current sidebar (`art/app-themes/dfdesigner`): only the text changes.

## Out of scope
- Truncation of long project tags in Recent (`D..`).
- Humanizing slugs or any rename UI.
- Agent naming rules (handled outside the repo in DFDesign standards and the owner's CLAUDE.md).
- Migrating orphaned toggle keys in `state.json`.

## Execution notes

## Review
