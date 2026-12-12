# P14 — Sidebar hierarchy: projects first, app colours, readable names
<!-- File plans/014-sidebar-hierarchy.md; ID P14 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: done
Base: cb64ca1
Created: 2026-12-12 · Approved: 2026-12-12

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The left bar reads as a list of projects instead of a wall of same-weight slugs. Every project stays in the one pane, but each appears once, ordered by its latest activity, marked with its app colour, and its passes read as words ("Wedge weight", tagged `02`, 9h ago) instead of folder slugs. Art and stray folders sit under the app they are for, so all dfsorter or DFDesigner work is in one place.

## Context
- Design pass: DFDesign `art/app-themes/dfdesigner/passes/02-sidebar-hierarchy/board.html` (D2), a live mock on the real registry with the chosen options pre-selected. Owner feedback and decisions: same folder `FEEDBACK.md` → D2. The owner's "before" screenshot is `passes/02-sidebar-hierarchy/assets/before.png`.
- Sidebar: `src/ui/sidebar.js` (127 lines). `renderSidebar(passes, state, chosen, showingHidden, update)` draws Recent (10 rows), then time `periods` (Within 24 hours / a week / This month / This year / Earlier), each holding `renderTree` → project (`h2.project-title`) → subject (`h3.subject-title`) → `passRow`. Period headers fold through `state.collapsed` keys `period:<key>`. Focus is restored after re-render for rows, row actions and period toggles. The per-subject "Older" fold was removed in cb64ca1, so `state.expanded` is currently unused.
- Styles: `src/ui/app.css` (333 lines), sidebar rules near the top (`.recent`, `.pass-row`, `.row-action`, `.period-toggle`, ~line 330). Tokens are served from `src/ui/tokens.css`, which already defines `--dfs-app-<key>-main` / `-dark` for dfsorter, dfvox, dfreel, dflow, dflow-dictation, dfdesigner, video, dftawave, dfdesign.
- Ordering: `src/ui/app.js` `setPasses()` sorts passes by `lastShownAt` descending; `drawSidebar()` re-renders on events and state changes. State API: `src/state.mjs` fields `starred`, `hidden`, `expanded`, `collapsed` (sets of string keys).
- Grouping: `src/infer.mjs` `classify(folder, roots)` → `{ root, project, subject, title }`:
  - Projects root: project from `<date>, Project, <name> mk<N>`, subject = folders in between minus a leading `.scratch`.
  - GP root: project `GP`, subject = topic.
  - Art root: project `DFDesign art`, subject = art path minus a trailing `passes`.
  - Claude scratchpad and Orca chat each have their own branch.
  - `<repo>-wt` worktrees are grouped under the repository.
  - Fallback: project = `parts.at(-3)`. This turns `D:/2. Library/DFtawave/Personal Server/model-eval/runs/2026-12-12-0137` into project `model-eval`.
  - Leading dates are stripped from subject segments and titles.
  - `servingRoot()` uses the same `root`.
- `src/registry.mjs` `resolvePasses()` applies `--project/--subject/--title` overrides on top and matches an override's project casing to an inferred one.
- Names elsewhere: `src/ui/viewer.js` header (`breadcrumb` = project / subject, `h1` = `pass.title`, `document.title`), `src/ui/lightbox.js` source line (project / subject / title).
- Tests: `tests/infer.test.mjs` (8 tests). One asserts `DFDesign art` (line ~49) and one asserts the grandparent fallback (`Grandparent`, line ~54). Both change under Q4. `tests/registry.test.mjs` covers overrides and casing.
- SPEC `SPEC.md` → Window: the "Left bar" and "Names use folder slugs as written" paragraphs change.

## Decisions
- Q1 Structure (owner: D2-Q1b):
  - Below Recent, the bar lists projects, each exactly once, ordered by the `lastShownAt` of their newest listed pass.
  - Projects sit in three bands by that newest pass: **Last 24 hours** (< 24 h), **This week** (< 7 days), **Earlier**. Ages are rolling, as in P8. A band with no projects is not drawn.
  - Band labels are plain, non-folding headings: small caps label plus a hairline.
  - Within a project: subjects in order of their newest pass. Subject-less passes come first, directly under the project. Passes are listed newest first. There is no per-subject fold.
- Q2 Project folding:
  - Projects in the first band drawn are open by default. Projects in later bands are folded by default.
  - The project header is a `button` with `aria-expanded`, and clicking it toggles.
  - Toggle state persists in the existing state API under key `project:<project name>`: `collapsed` holds a default-open project the owner folded, `expanded` holds a default-folded project the owner opened. Clicking writes the key to the right set, and clicking back removes it.
  - Old `period:*` keys and old JSON group keys in state are ignored and left in place.
- Q3 Folded project content:
  - The header shows the badge, the name, and at the right `<count> · <age of newest>`. The count is the number of listed passes.
  - Below the header is one peek row: the chosen pass if it is in this project, otherwise the newest pass. Starred passes are also listed. Peek and starred rows are normal pass rows (link, star, hide).
- Q4 Recent shows the 5 newest visible passes, not 10. Each row has a 7 px project-colour square, the pass name, the muted project name, and the ordinal tag.
- Q5 Colour (owner: D2-Q2a):
  - Each project has an app key, or none (Q9). Project colour = `--dfs-app-<key>-main`, ground = `--dfs-app-<key>-dark`.
  - Projects without a key use `--dfs-night-muted` on `--dfs-night-c3`.
  - Badge: 16×16 px, square corners, `linear-gradient(135deg, ground 52%, colour 52%)`, with a 1 px inset outline of the colour at 45%. Older bands draw the badge at 70% opacity and the project name in `text2` at weight 500. Newest-band names use `text` at weight 650, 13.5 px.
  - Rail: a 2 px line at 55% of the colour down the left edge of the open project block (header to last row), with the block indented 6 px.
  - The selected row's 2 px marker takes the project colour instead of cyan.
- Q6 Names (owner: D2-Q3a). One pure function `displayName(name)` → `{ text, tag }`, used for pass titles and for each subject segment:
  - `^(\d+[a-z]?)[-_ ](.+)$` (case-insensitive) → `tag` = the ordinal, `text` = words(rest).
  - Otherwise, a name that is all digits, or that already contains an uppercase letter or a space, is kept as is (`0137`, `Media grid`, explicit `--title` values).
  - Otherwise `text` = words(name).
  - words(): `-`/`_` → space, capitalise the first letter, and spell any word that equals an app key or alias as the app's name (`dfdesigner-icon` → "DFDesigner icon").
  - Subjects join their segments' texts with ` / `, without tags.
- Q7 Row layout:
  - Name (ellipsis) · tag (mono 11 px, muted) · age, right-aligned, 11 px, muted, tabular digits.
  - Age is `<n>m` under an hour, `<n>h` under a day, `<n>d` under a week, otherwise `9 Dec` (`en-GB`, day + short month).
  - The star/hide buttons take the age's place on row hover/focus: the age is hidden while the buttons show, so the row width never changes.
  - Rows keep `title` = the original folder title · project, so the slug stays discoverable.
  - The sidebar re-renders once a minute so ages stay current.
- Q8 The main-pane header (`h1`, breadcrumb), `document.title` and the lightbox source line use the same display names (text only, no tag). The path line keeps the real path.
- Q9 Ownership (owner: D2-Q4a). A fixed app table, `APPS`, lives in `src/ui/names.js`. It is a plain ES module that the browser loads and `src/infer.mjs` imports:
  - Entries (`key: name, aliases`): `dfsorter: DFSorter`, `dfvox: DFVox`, `dfreel: DFReel`, `dflow: DFlow`, `dflow-dictation: DFlow Dictation`, `dfdesigner: DFDesigner`, `dftawave: DFtawave, aliases [datawave]`, `dfdesign: DFDesign`, `video: Video tool, no folder matching`.
  - `classify()` returns `app` (key or `''`) with the grouping. `servingRoot` and `root` do not change.
  - Projects root and worktrees: a project folder name equal (case-insensitive) to a key or alias → project = app name, app = key. Otherwise unchanged (e.g. `dfhud` stays, no colour).
  - Art root, path `<kind>/<app>/…` with `<kind>` `icon-themes` or `app-themes` and `<app>` a key or alias → project = app name, subject `Icon` (icon-themes) or `UI` (app-themes). Any other art path → project `DFDesign` (app `dfdesign`), subject = art path minus trailing `passes`, as today. For example: `identity`, `icon-themes/admin`, `video/<series>`.
  - Fallback: the last folder above the pass whose name equals a key or alias (excluding `video`) → project = app name. Subject = `parts.at(-3)` when that folder lies below the app folder and is not `.scratch`, else `''`. So model-eval runs → DFtawave / model-eval, and `DFtawave/.scratch/2026-12-12-004-…` → DFtawave, no subject. With no app folder, the old grandparent fallback stays.
  - Explicit `--project` overrides still win. `resolvePasses()` sets `app` from the final project name when it equals an app name or key (case-insensitive), else keeps the inferred `app` only if the project was not overridden.

## Constraints
- Viewer-only rules (AGENTS.md): no writes to pass folders, no new npm dependency, no build step, plain JS modules.
- Serving roots and pass IDs are unchanged; registry and state file formats are unchanged (new state keys only).
- Starring, hiding, Show hidden, Missing/Empty labels and focus restoration keep working.
- UI text stays impersonal and short.
- QA follows AGENTS.md: fixture copy on its own ports (e.g. 47930/47931) and its own data folder under `.scratch/2026-12-12-014-sidebar/`; confirm the fixture owns the ports before registering; the owner's viewer is not restarted or registered into.

## Steps
- [x] S1 `src/ui/names.js`: `APPS`, `appFor(name)` (key/alias lookup, case-insensitive), `displayName(name)`, `subjectName(subject)`, `ago(time, now)` (Q6, Q7, Q9); add `tests/names.test.mjs` and list it in `tests/index.js`. Cases:
  - `02-wedge-weight` → {Wedge weight, 02}
  - `01b-final` → {Final, 01b}
  - `004-glance-dashboard` → {Glance dashboard, 004}
  - `0137` → {0137}
  - `Media grid` → unchanged
  - `dfdesigner-icon` → DFDesigner icon
  - `preview` → Preview
  - ages 5m / 3h / 2d / `9 Dec`

  Check: `node --test tests/names.test.mjs` → pass.
- [x] S2 `src/infer.mjs` ownership (Q9) and `app` field; `src/registry.mjs` app after overrides. Update the `DFDesign art` and grandparent tests to the new rules, and add cases:
  - art `icon-themes/dfsorter/passes/01-x` → DFSorter / Icon / app dfsorter
  - `app-themes/dfdesigner/passes/02-x` → DFDesigner / UI
  - `icon-themes/datawave/passes/04-x` → DFtawave / Icon
  - `identity/preview` → DFDesign / identity
  - projects-root `…, Project, dflow mk1` → DFlow, app dflow
  - fallback `D:/Lib/DFtawave/Personal Server/model-eval/runs/2026-12-12-0137` → DFtawave / model-eval / `0137`
  - fallback `D:/Lib/DFtawave/.scratch/2026-12-12-004-x` → DFtawave, no subject
  - an override `--project Fixture` → app `''`

  Assert `servingRoot` unchanged for the art and fallback cases. Check: `node --test tests/infer.test.mjs tests/registry.test.mjs` → pass.
- [x] S3 `src/ui/sidebar.js` structure (Q1–Q4): bands, project once, folding with persisted keys, peek and starred rows, Recent 5, focus restoration for project toggles (`data-project-key`). Remove the period code. Check: fixture QA screenshot of the default state plus one with a later-band project opened (state key written, survives reload).
- [x] S4 Colour (Q5) in `sidebar.js` + `app.css`: badge, rail, older-band weight, selected marker, Recent squares. Remove now-unused `.project-title`/`.subject-title`/`.period*` rules. Check: fixture screenshot; computed colours of a DFlow badge equal `--dfs-app-dflow-main` / `-dark`.
- [x] S5 Names and ages (Q6–Q8): rows, Recent, subject labels, hover swap of age/actions, one-minute re-render (`app.js`), main header/breadcrumb/`document.title`, lightbox source line. Check: fixture screenshot at rest and with a row hovered (actions visible, age hidden, row width unchanged); header of an art pass reads e.g. "DFSorter / Icon" and "Dev elements".
- [x] S6 Docs: `SPEC.md` Window → "Left bar" paragraph rewritten for bands/projects/folding/colour, "Names" paragraph for display names, tag and the folder name in the tooltip, plus the ownership rules (art by app, fallback to an app folder). `README.md` first paragraph if it still says "grouped by project and subject". Check: the diff reads as those edits only.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fixture (own ports and data folder under `.scratch/2026-12-12-014-sidebar/`): a registry with passes aged 1 h–40 days across ≥ 6 projects, including:
  - art `icon-themes/dfsorter`, `app-themes/dfdesigner` and `identity` passes
  - a Projects-root `dflow` project
  - a `DFtawave/…/model-eval/runs/HHMM` pass
  - one subject with 5 passes
  - a starred pass in a folded project
  - a hidden pass

  Headless Ego (CDP, 1100×1000) screenshots:
  - `default.png`: every project appears once, newest band open, older folded with count · age and a peek row, Recent 5.
  - `opened.png`: a later-band project opened, and still opened after reload.
  - `hover.png`: a row hovered.
  - `hidden.png`: Show hidden on.

  Each matches the D2 board mock (structure, badge, rail, names, tags, ages) in the night theme.
- [x] The main pane header and lightbox source for an art pass show "DFSorter / Icon" and the display title.
- [x] Owner viewer on 47800/47801 untouched (same PID before and after QA); the plan says to restart it with `dfd open` after acceptance (new module `names.js`).

## Out of scope
- Real app icons as badges (only some apps have final 20 px icons); search or filtering; drag reordering; changing how agents name folders; the main pane layout beyond names; renaming or moving any files.

## Execution notes

Baseline: `ae0e5558fbc36348d8a9059897fac69f77d27450`, 2026-12-12. `node --test tests/index.js` passed 32/32. The working tree was clean, and the only change since `cb64ca1` was the P14 plan and index entry. The owner viewer listened on 47800 and 47801 with PID 32924. Fixture ports 47930 and 47931 were free.

- S1: `f7f8a81`. `node --test tests/names.test.mjs` passed 3/3.
- S2: `0ae3f8a`. `node --test tests/infer.test.mjs tests/registry.test.mjs` passed 14/14.
- S3: `69a12ee`. `node .scratch/2026-12-12-014-sidebar/qa.mjs s3` verified seven projects, three bands, Recent 5, subject order, chosen and starred rows, persisted folding and restored focus. Captured and inspected `s3-default.png` and `s3-opened.png`.
- S4: `4937ace`. `node .scratch/2026-12-12-014-sidebar/qa.mjs s4` verified seven visible badges, a 2 px rail, the DFSorter selected marker and the DFlow gradient `rgb(26, 21, 20)` / `rgb(189, 66, 58)` against the computed tokens. Captured and inspected `s4-colour.png`. The vendored tokens lacked DFDesigner, DFtawave and DFDesign at baseline. Refreshed the generated DFDesign stylesheet using the existing copy convention, adding tokens without changing any existing values.
- S5: `6874847`. `node .scratch/2026-12-12-014-sidebar/qa.mjs s5` verified that hover swapped age and actions at unchanged row and link widths, advancing the clock and invoking the registered minute callback updated the displayed age, and the art header, document title and lightbox used the display title. Captured and inspected the rest, hover, hidden and lightbox screenshots.
- S6: `9c3d850`. `git diff 6874847..9c3d850 -- SPEC.md README.md` showed only the two Window entries and the README introduction. `git diff --check cb64ca1..9c3d850` reported no whitespace errors.

Acceptance at `9c3d850`:

- `node --test tests/index.js` passed 37/37 with zero failures or skips.
- `node .scratch/2026-12-12-014-sidebar/qa.mjs final` confirmed fixture PID 16372 owned both 47930 and 47931 and its health root matched the isolated copy before seeding the registry. The fixture covered seven projects, three bands, Recent 5, pass ages from 1 h to 40 days, a five-pass subject, chosen and starred peek rows, and Show hidden with Missing and Empty badges. Fold state survived reload, and the star and hide actions persisted through both toggles. The DFlow gradient matched the tokens and hovering swapped age and actions at unchanged row and link widths.
- The art breadcrumb was `DFSorter / Icon`, the header was `Dev elements`, and the lightbox source was `DFSorter / Icon / Dev elements`.
- Owner PID 36512 served both 47800 and 47801 before and after each fixture QA run. The owner PID had already changed from the initial baseline before QA started. This execution made no registrations or restart requests to the owner viewer.

Evidence in `.scratch/2026-12-12-014-sidebar/`: `default.png`, `opened.png`, `hover.png`, `hidden.png` and `lightbox.png` at 1100 × 1000. Compared the night sidebar structure, badges, rails, names, tags and ages against `d2-mock.png`, captured with `node .scratch/2026-12-12-014-sidebar/compare.mjs`.

Follow-ups: Restart the owner viewer with `dfd open` after review acceptance.

Blocked: None.

Summary: The sidebar now groups passes under one foldable entry per project and uses app colours, readable labels, ordinal tags and rolling ages. App ownership also applies to recognized art and fallback folders. The generated token refresh supplied the three palettes missing from the vendored copy.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: cb64ca1..aca10e4
Checks run:
- `git diff cb64ca1..aca10e4` read in full for `src/` and `tests/` (run by the reviewer):
  - Q1–Q4 in `sidebar.js`: bands, one entry per project, `project:<name>` keys in `collapsed`/`expanded` with stale-key cleanup, peek = chosen or newest plus starred, Recent 5, project-toggle focus restore.
  - Q5 badge/rail/marker via `--dfs-app-<key>-*`.
  - Q6–Q8 `names.js` used by sidebar, header, `document.title` and lightbox.
  - Q9 ownership in `infer.mjs` with `root` untouched, and `app` after overrides in `registry.mjs`.
  - Removed test lines are rewritten expectations (new `app` field, app spelling), not weakened checks.
  - No scratch committed, no new dependency.
- `node --test tests/index.js` → 37 passed, 0 failed (run by the reviewer at aca10e4; the diff touches tests).
- `node .scratch/2026-12-12-014-sidebar/real-groups.mjs` (run by the reviewer, read-only) lists the owner's real registry through the new grouping and names. Results:
  - Art icons and UI land under DFSorter, DFDesigner and DFtawave.
  - model-eval runs land under DFtawave / Model eval.
  - Identity and admin icons land under DFDesign.
  - The dflow passes read as "Pre release tidy 013" and similar.
- Screenshots `default.png` and `hover.png` in `.scratch/2026-12-12-014-sidebar/` (inspected by the reviewer):
  - One block per project in three bands, with app-colour badges and rails.
  - The selected marker is in DFSorter blue.
  - Folded projects show count · age with a peek row and the starred row.
  - On hover, star/hide replace the age at the same row width.
  - All match the D2 mock. `opened.png`, `hidden.png` and `lightbox.png` are accepted from Execution notes at 9c3d850 (plan-only commit after).
- Fixture isolation and the owner PID (36512, unchanged during QA) are accepted from Execution notes. The PID had already changed from the 32924 baseline before QA began; nothing in this execution restarted it.
Findings:
- **R1-A** [note] `src/ui/names.js` `APPS` is a hand-kept list. New apps are not in it, so their art falls under DFDesign with raw names:
  - dfstation art shows as DFDesign / "Icon themes / Dfstation".
  - dfhud stays grey.
  Later: add apps as their tokens land, or derive the table from DFDesign `tokens.json`.
- **R1-B** [note] Art inside a DFDesign worktree (`DFDesign-wt/<branch>/art/...`) takes the worktree rule, not the art rule, so it reads "Art / Icon themes / DFtawave / Passes" under DFDesign (seen on a Missing pass). Same behaviour as before P14 apart from the casing.
- **R1-C** [note] The plan's Context wrongly said `src/ui/tokens.css` already held every app palette. The executor found three missing and refreshed the vendored copy with additions only. Correct handling; recorded so the next plan checks vendored tokens.
