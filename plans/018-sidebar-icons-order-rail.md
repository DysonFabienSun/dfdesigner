# P18 — Sidebar: project icons, drag order, band rail
<!-- File plans/018-sidebar-icons-order-rail.md; ID P18 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: done
Base: 71ea727
Created: 2026-12-12 · Approved: 2026-12-12 (owner: go)

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
Each project in the left bar shows its own Orca project icon, set by agents with `dfd project <name> --icon <png>`. The owner can drag projects into the order they want, and the order holds inside the time bands. The open project's rail and the selected row read as one line close to the text. The left edge is tighter, there is no gap above the first subject, and passes without a subject get a "Misc" heading.

## Context
- Design passes (DFDesign art library, `art/app-themes/dfdesigner/`): `passes/04-sidebar-order-icons/` (D4), `passes/04b-sidebar-proportions/` (D4b), `passes/04c-sidebar-rail/` (D4c). Decisions are in `FEEDBACK.md` under D4, D4b and D4c. **Visual reference: D4c board, sidebar "c · Band" with Q2 c** (`board.html` CSS blocks `Settled`, `.r-c` and `.c-c`). The boards use frozen copies of `src/ui/sidebar.js`/`app.css` plus override CSS, so those CSS rules carry over almost line for line.
- Orca project icons: transparent 256 × 256 rounded PNGs in `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/project-icons/<app>.png` (DFDesign `design/mascot-and-icons.md` → Project icons). There are 11 today: dfdesign, dfdesigner, dflow, dflow-dictation, dfreel, dfsorter, dfstation, dftawave, dfvox, gp, video.
- `src/ui/sidebar.js` (170 lines):
  - `renderProject` builds `.project` > `button.project-toggle` (badge span, name, meta) and rows.
  - Subject-less passes render first, with no heading (`subjects.get('')`).
  - `setProjectColours` sets `--project-colour`/`--project-ground` from `pass.colour`/`pass.ground`.
  - `renderSidebar` groups projects into `bands` by newest pass age, in activity order. It restores focus by `data-project-key`.
- `src/ui/app.css`:
  - `.project-open` (6 px indent, rail `::before` at x 0, 2 px at 55 %); `.project-toggle::before` is the left ▸/▾ chevron.
  - `.project-badge` is the 14 px wedge; `.later-band .project-badge { opacity: .7 }`.
  - `.subject-label` padding is 9 / 8 / 2 / 32; `.pass-row.active::before` is the selection bar; `.project .pass-row { margin-inline-start: 24px }`; `.pass-link` padding is 5 px 8 px.
- `src/projects.mjs`:
  - `projectError(change)` requires `--color` or `--clear`.
  - `createProjects().set` replaces colour and ground and keeps aliases.
  - `effectiveApps` merges stored entries over built-ins by `appKey`. `projectColours(key, app)` and `listEntry` build listings.
- `bin/dfd.mjs` `project(args)`: `parseArgs` options `color`, `ground`, `alias`, `clear`; `printProject` prints `name  color  ground  aliases: …  (source)`; `usage` string at line 13.
- `src/registry.mjs`:
  - `resolvePasses` adds `projectColours(...)` to each pass.
  - `storedPass` strips the computed fields (`project, subject, title, app, colour, ground`) before saving.
- `src/state.mjs`:
  - `fields = ['starred','hidden','expanded','collapsed']`, all of them sets.
  - `set(field, key, enabled)`.
  - `POST /api/state` in `src/server.mjs` takes `{ field, key, enabled }`.
- `src/ui/app.js`:
  - `updateState` posts to `/api/state` and redraws.
  - `drawSidebar` also runs every 60 s and on SSE events. The `projects` event runs `refreshPasses`.
- `src/server.mjs` GET routes:
  - `uiFiles`; the module regex `^/[a-z0-9-]+\.(js|css)$`; no image route for data-folder files.
  - The shell CSP sets only `frame-src`, `frame-ancestors` and `object-src`, so same-origin images load.
- Tests: `tests/projects.test.mjs` (4 tests, scratch `.scratch/2026-12-12-015-sidebar-type`), `tests/registry.test.mjs`, `tests/names.test.mjs`. There are no state or sidebar tests.
- Spec: `SPEC.md` → Window (sidebar paragraphs) and Data folder. Packaged skill: `skills/dfdesigner/SKILL.md`.

## Decisions
- Q1 Project mark: the Orca project icon, 16 × 16 px, replaces the wedge badge in project headers. (owner: D4-Q2a)
  - A project with no icon shows a 16 px tile: radius 3 px, background `--project-ground`, its first letter (uppercase, 10 px / 700) in `--project-colour` (default `--dfs-night-text2`), and a 1 px inset outline at 45 % of the colour. Projects without a colour use the neutral ground.
  - Later bands dim the icon or tile to 70 % opacity, as the badge was.
  - Recent keeps its 7 px colour squares.
- Q2 Setting icons: `dfd project <name> --icon <png>` sets one; `--no-icon` removes it. (owner: D4-Q2a, "the skills generally dictate using an orca icon")
  - Each flag changes only its own field. `--color` (with optional `--ground`; ground resets to auto when omitted, as today) changes colour and ground. `--icon` changes the icon. `--alias` replaces aliases. `--clear` removes the whole entry. `--icon` together with `--no-icon` is an error, and so is `--clear` with anything else.
  - A change needs at least one of `--color`, `--icon`, `--no-icon`, `--alias` or `--clear`. `--ground` without `--color` is an error: `Expected --color with --ground.`
- Q3 Icon storage: the CLI resolves the path to an absolute path and sends it. The server reads the file, which must start with the PNG signature and be at most 1 MiB; anything else is a 400 error, `Expected a PNG file up to 1 MB.` (planner) Copying keeps the icon when the source moves.
  - The server copies the file to `<data folder>/project-icons/<first 16 hex of its SHA-256>.png` (skipped if that file exists) and stores `icon: "<hash>.png"` in the project's `projects.json` entry.
  - After a change, any file in `project-icons/` that no stored project references is deleted.
  - No built-in icons ship with the app.
- Q4 Icon serving: `GET /project-icons/<16 hex>.png` on the UI server (47800) serves the file with `Content-Type: image/png` and `Cache-Control: max-age=31536000, immutable`. Any other name is 404. (planner) The name is content-addressed, so caching forever is safe.
  - Each listed pass gets `icon: "/project-icons/<hash>.png"`, or `""`, next to `colour`/`ground`. `storedPass` strips `icon`, so it is never persisted in `registry.json`.
  - A stored entry without `color` takes the built-in token colours for a built-in key, and no colour (neutral) otherwise.
- Q5 Listing: `printProject` appends `  icon: <absolute path of the stored copy | none>`. `listEntry` adds `icon` (the stored copy's absolute path or `null`). `source` is `set` when the entry has a stored colour and `built-in` otherwise. (planner)
- Q6 Drag order: drag a project header to reorder it within its time band. (owner: D4-Q3a)
  - Bands still come from activity. Inside a band, projects not in `state.order` come first in activity order, then projects in `state.order` by their index.
  - On a drop, the band's project list as shown, with the moved project in its new place, becomes `bandList`, and `state.order = [...bandList, ...previousOrder.filter(name => !bandList.includes(name))]`.
  - Drops outside the header's own band do nothing (`dropEffect = 'none'`).
  - Keyboard: Alt+↑ / Alt+↓ on a focused project header moves it one place within its band, using the same rule, and keeps focus on that header.
  - Drag affordances: header `cursor: grab`; the dragged project at 45 % opacity; a 2 px `--dfs-lead` line above or below the target project (`box-shadow: 0 -2px 0` / `0 2px 0`). Before or after is decided by whether the pointer is in the top half of the target's header.
  - While a drag is in progress, sidebar re-renders are deferred and run once on `dragend`.
- Q7 Order persistence: `state.json` gains `order`, an array of project display names (`pass.project`). (planner)
  - `POST /api/state` also accepts `{ field: 'order', value: [names] }`.
  - Valid when it is an array of at most 1000 strings, each 1–200 characters after trimming, with no control characters. Duplicates are dropped and the first occurrence is kept. Invalid values get 400 with the existing message.
  - A state file without `order` reads as `[]`.
  - The client applies the new order at once, then saves it. On failure it shows the existing "Could not save sidebar state." status.
- Q8 Header and edges: (owner: D4b)
  - No left chevron: remove `.project-toggle::before` and the 6 px `.project-open` indent.
  - The header keeps `padding: 4px 8px; gap: 8px`, so in sidebar-nav coordinates the icon spans x 8–24 and the project name starts at x 32.
  - The open project gets `padding-bottom: 4px`.
- Q9 Fold chevron: always shown at the right edge of the header, after the count and age. It is drawn with CSS (`.project-toggle::after`): 5 × 5 px, a 1.5 px `--dfs-night-muted` border on the right and bottom, `rotate(45deg)` and `translateY(-2px)` when open, `rotate(-45deg)` when folded, `margin-inline-end: 2px`, text colour on header hover. (owner: D4b chat "always keep the a chevron" + D4c-Q2c) Clicking anywhere on the header still folds; `aria-expanded` is unchanged.
- Q10 Rail and selection: a 3 px band. (owner: D4c-Q1c)
  - Open-project rail: `.project-open::before { inset: 26px auto 6px 14px; width: 3px; background: color-mix(in srgb, var(--project-colour, var(--dfs-night-muted)) 30%, transparent) }`.
  - Project rows: `margin-inline-start: 14px`, `border-radius: 0 var(--dfs-radius) var(--dfs-radius) 0`, `.pass-link` `padding-inline-start: 12px`, so pass text sits at x 26.
  - Selected project row: `::before { inset: 0 auto 0 0; width: 3px }` in full project colour, exactly over the band.
  - Folded projects use the same row geometry, with no band. Recent rows keep today's selection bar.
- Q11 Subjects: (owner: D4b fix, D4c misc)
  - `.subject-label` padding is 8 / 8 / 2 / 26 px, and 2 px on top when it directly follows the header (`.project-toggle + .subject .subject-label`).
  - Subject-less passes in a project that also has named subjects go last, under a subject heading with the text `Misc`.
  - A project whose passes all lack a subject lists them directly under the header, with no heading. (planner) A lone "Misc" heading would add nothing.
- Q12 Forgiving drop (after R1; owner: "The snap can be a bit more forgiving"). This replaces the header-only target in Q6:
  - While a project from a band is being dragged, the whole band block is the drop zone: band label, project headers, rows and the gaps between projects.
  - Insertion point: compare the pointer's y with the vertical midpoint of each project section in the band (folded or open, measured with `getBoundingClientRect`). Insert before the first project whose midpoint is below the pointer, or at the end when there is none.
  - A drop that would leave the order unchanged shows no line and does nothing. Outside the band, `dropEffect = 'none'` as before.
- Q13 Drop line with flair (after R1; owner: "the highlighted cyan line could perhaps have a little flair to it"). (planner) It ties the line to the icon column, uses the identity's lead colour and glow, and adds no layout shift.
  - One absolutely positioned `.drop-line` element per band. It replaces the `drop-before`/`drop-after` box-shadows.
  - It is centred in the gap at the insertion point: halfway between the previous project's bottom and the next project's top, or 3 px above the first or below the last project.
  - Line: 2 px tall, `--dfs-lead`, from x 16 (the icon centre) to the band's right edge, with `box-shadow: 0 0 6px color-mix(in srgb, var(--dfs-lead) 55%, transparent)`.
  - At its left end, a 7 × 7 px ring centred on x 16: 2 px `--dfs-lead` border, `--dfs-night-c1` fill, the same glow.
  - It appears with a 90 ms fade and `scaleX` from 0.6 to 1 (origin left). When the insertion point changes it moves with a 90 ms `top` transition. Both are off under `prefers-reduced-motion: reduce`.
  - It is hidden on dragend, on drop and when the pointer leaves the band.

## Constraints
- Viewer-only rules stay: nothing is written to pass folders. Icons live in the data folder, and the order lives in `state.json`.
- Existing `projects.json` and `state.json` files keep working unchanged. Today's `dfd project` invocations behave as before.
- No new npm dependency; PNG validation is a signature check, not decoding.
- Recent, the main pane and band membership rules are unchanged.

## Steps
- [x] S1 Icons in the data model.
  - `src/projects.mjs`:
    - icon validation, the copy and hash, unreferenced-file cleanup, per-field merge in `set` (Q2–Q3), `listEntry` icon and source (Q5);
    - extend `projectColours` or add `projectIcon` so passes get `icon` (Q4).
  - `src/registry.mjs`: add `icon` to `resolvePasses` and strip it in `storedPass`.
  - `src/server.mjs`: the `/project-icons/` route.
  - `bin/dfd.mjs`: `--icon` (resolved with `path.resolve`), `--no-icon`, usage, `printProject`.
  - Tests in `tests/projects.test.mjs`, using a synthetic 1 × 1 PNG written in the test:
    - set an icon on a built-in project, which keeps the token colours and aliases;
    - `--color` keeps the icon;
    - `--no-icon` removes it, and the file is deleted;
    - non-PNG and oversize files are rejected;
    - `--icon` + `--no-icon` and `--ground` alone are rejected.
  - check: `node --test tests/projects.test.mjs tests/registry.test.mjs` passes.
- [x] S2 Header, icon and rail (Q1, Q8–Q10).
  - `sidebar.js` renders `img.project-icon` (`alt=""`, `draggable=false`, 16 × 16) or `span.project-icon.project-initial` (`aria-hidden`) in place of the badge.
  - `app.css` gets the header, chevron, rail, row and selection rules exactly as in the Decisions, and the later-band dimming moves to `.project-icon`. Remove `.project-badge` rules.
  - check: headless capture of a fixture viewer (AGENTS.md → Verification) matches the D4c "c · Band" sidebar with the Q2 c chevron.
- [x] S3 Subjects (Q11).
  - Misc ordering and heading in `renderProject`, plus the subject-label padding rules.
  - check: fixture capture of a project with a subject-less pass and named subjects shows "Misc" last; a project with only subject-less passes shows no heading; no gap above the first subject.
- [x] S4 Drag order (Q6–Q7).
  - `src/state.mjs`: `order`, its validation and its default.
  - `POST /api/state`: the `order` branch.
  - `src/ui/sidebar.js`: band ordering, drag handlers, Alt+↑/↓, render deferral during a drag.
  - `src/ui/app.js`: reorder → optimistic state, then save.
  - New `tests/state.test.mjs`: order validation, dedupe, default `[]`, and that set fields still work.
  - check: `node --test tests/state.test.mjs` passes; in a headless fixture viewer, a CDP-simulated drag (or Alt+↓) moves a project within its band, the order survives a reload, and a drop into another band changes nothing.
- [x] S5 Docs.
  - `SPEC.md` → Window: icons, initial tile, drag order, chevron, rail, Misc; replace the "14 px badge" and "subject-less passes first" sentences.
  - `SPEC.md` → Data folder: `projects.json` icons, `project-icons/`, `state.json` order.
  - `skills/dfdesigner/SKILL.md`: under project colours, add that an app's project should get its Orca project icon with `dfd project <Name> --icon "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/project-icons/<app>.png"`, and when no icon exists the initial tile shows. Mention `--no-icon`.
  - check: `rg -n "14 px badge|subject-less passes first" SPEC.md` → no matches.

## Acceptance checks
- [x] `node --test tests/projects.test.mjs tests/registry.test.mjs tests/state.test.mjs tests/names.test.mjs` → all pass.
- [x] Fixture data folder under `.scratch/2026-12-12-018-sidebar/`, fixture ports, `DFD_EGO_PROFILE` scratch. Run `dfd project DFDesigner --icon <synthetic or art/project-icons/dfdesigner.png>`. Then:
  - `dfd project` lists `icon: <data>\project-icons\<hash>.png`;
  - `GET /project-icons/<hash>.png` → 200 `image/png`, and `GET /project-icons/x.png` → 404;
  - `dfd project DFDesigner --no-icon` → `icon: none`, and the file is gone.
- [x] `dfd project DFDesigner --ground #111111` → error `Expected --color with --ground.`; `dfd project DFDesigner --color #E0A040` on an entry with an icon keeps the icon.
- [x] Headless capture, sidebar, dark theme, an open project with the selected pass, a folded project and a project without an icon, saved under `.scratch/2026-12-12-018-sidebar/`. Compared with D4c "c · Band" + chevron c:
  - icon x 8–24, name x 32, pass text x 26;
  - band 3 px at x 14–17 from 26 px below the block top;
  - the selected row's 3 px marker sits exactly on the band;
  - chevron at the right edge in both states;
  - "Misc" last; 2 px above the first subject.
- [x] Drag and Alt+↓ reorder within a band, persist across reload (`state.json` `order`), and leave other bands untouched; live re-renders don't cancel a drag.
- [x] `git status` shows nothing under pass folders; `registry.json` entries have no `icon` field.

## Out of scope
- Shipping default icons with the app, or reading DFDesign's library automatically.
- Icons in Recent rows, the main header or the window title.
- Dragging passes or subjects, and dragging projects between bands.
- Setting icons for the owner's real projects. The planner does that with `dfd project` after acceptance.
- DFDesign skill text (`dfs-icons`, `design/mascot-and-icons.md`) pointing at `--icon`. The planner does that on a DFDesign branch.

## Execution notes

Baseline: b2a3196, 2026-12-12. Projects, registry and names tests passed (13/13). The only commit since 71ea727 added plans 018 and 019. The fixture must copy the app into scratch and change its hard-coded ports there.
- S1: d9725ad, `node --test tests/projects.test.mjs tests/registry.test.mjs` passed (12/12).
- S2: 6075956, headless Ego capture and measured icon, text, rail, selection and chevrons matched the D4c geometry.
- S3: c00c5cc, headless Ego showed Viewer, Artwork, then Misc, a 2 px first heading inset, and no heading for the subject-less project.
- S4: d1dde26, `node --test tests/state.test.mjs` passed (3/3). Native CDP drag and Alt+Down changed order and survived reload. The cross-band drop was ignored, the focused header kept focus, and a redraw requested during the drag ran after dragend. The state API accepted 1,000 maximum-length names and returned 400 for invalid and oversized bodies.
- S5: 16fe532, `rg -n '14 px badge|subject-less passes first' SPEC.md` returned zero matches.

Acceptance at 16fe532:
- `node --test tests/projects.test.mjs tests/registry.test.mjs tests/state.test.mjs tests/names.test.mjs` passed (18/18).
- `node .scratch/2026-12-12-018-sidebar/qa.mjs final` passed. Fixture PID 42856 owned ports 8542 and 8544 before any registration. Data and both Ego profiles were under scratch. The CLI listed the absolute hashed copy, retained it when changing colour, rejected ground alone with the specified error, and printed `icon: none` after removing it. The icon returned 200 as immutable PNG, `x.png` returned 404, and the deleted copy returned 404.
- The dark screenshot and read-only D4c c/c reference agree on icon x 8–24, name x 32, pass text x 26, band x 14–17 and rail start at y 26. The selected row marker covers the same 3 px. Both chevron states, the folded peek, the neutral initial tile, and the 2 px first subject padding were verified. Misc appeared last and the all-subject-less project had no heading.
- Native drag saved the order Unlisted, DFDesigner, DFlow. Dropping in This week left it intact. Alt+Down saved Unlisted, DFlow, DFDesigner and kept DFDesigner focused. Reload restored the new order. A draw requested during the drag ran after dragend.
- `git status --short` was clean and `git diff --check 71ea727..HEAD` reported no issues. The fixture registry contained no stored icon field.

Evidence: `.scratch/2026-12-12-018-sidebar/sidebar-final.png`, `.scratch/2026-12-12-018-sidebar/sidebar-drag.png`, `.scratch/2026-12-12-018-sidebar/reference-d4c.png`, and `.scratch/2026-12-12-018-sidebar/final-cli.json`.

Follow-ups: None from execution. Setting icons on real projects remains the planned post-acceptance step.

Blocked: None.

Summary: Project icons and order persist in the viewer's data folder. The sidebar uses the D4c Band rail and border chevron, and files without a subject appear under Misc when needed. No plan deviations. The owner's server, data and profile were left alone.

### Response to R1 — 2026-12-12

- R1-A [must] fixed in f3cbe11. The whole band accepts drag targets and chooses insertion by project section midpoints. Headless CDP verified drops on open rows and between projects, insertion above the first project from the band label, no-op and cross-band rejection, reload persistence, and Alt+Down focus.
- R1-C [must] fixed in f3cbe11. Headless CDP verified one line per band, exact gap centering, 2 px thickness, the 7 px ring, matching glow, and no layout shift. It also verified the 90 ms animation and transition, reduced-motion behavior, and cleanup on leave, drop and cancel.
- Checks passed with `node .scratch/2026-12-12-018-sidebar/qa.mjs r1` and `node --test tests/projects.test.mjs tests/registry.test.mjs tests/state.test.mjs tests/names.test.mjs` (18/18). Fixture PID 7544 owned ports 1428 and 1429. Both profiles and the data folder were under scratch.
- Evidence: `.scratch/2026-12-12-018-sidebar/r1-drop-open-rows.png` and `.scratch/2026-12-12-018-sidebar/r1-drop-gap.png`.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: 71ea727..d082fd9
Checks run:
- `node --test tests/projects.test.mjs tests/registry.test.mjs tests/state.test.mjs tests/names.test.mjs` → 18/18 pass (run by the reviewer at d082fd9)
- Fixture CLI and HTTP checks (icon copy and listing, colour change keeps the icon, `--ground` alone rejected, `--no-icon` removes the copy, `/project-icons/` 200 immutable PNG, `x.png` 404) → accepted from Execution notes at 16fe532; only plan-file commits followed
- Native drag, Alt+Down, reload, cross-band drop ignored, render deferral → accepted from Execution notes at 16fe532
- Visual: `.scratch/2026-12-12-018-sidebar/sidebar-final.png` inspected by the reviewer against D4c "c · Band" + chevron c: the icon leads at x 8; the 3 px band at 30 % runs under the icon from below the header; the selected row's 3 px full-colour marker sits on the band; pass and subject text share one edge; the drawn chevron is right-aligned in both states (folded DFtawave points right); the neutral and colour initial tiles show for projects without icons; "Misc" is last; the subject-less-only project has no heading; no gap above the first subject.
- Diff read against Q1–Q11:
  - per-field merge in `set`: `--color` keeps the icon, and colour and ground are reset together;
  - content-hashed copy plus unreferenced-file cleanup;
  - `storedPass` strips `icon`;
  - order sort is stable, so never-dragged projects come first in activity order;
  - the `move` merge rule matches Q6;
  - Recent's selection bar is unchanged (rule scoped to `.project`).
Findings:
- **R1-A** [note] Drop targets are the project headers only (`wireProjectOrder` binds `dragover`/`drop` on `.project-toggle`), so dropping onto an open project's rows does nothing. This matches "the target's header" in Q6. If it feels fiddly in use, widen the target to the whole section in a later plan.
- **R1-B** [note] `src/ui/sidebar.js` is now 278 lines. If the sidebar grows again, drag ordering (`wireProjectOrder`, `markDropTarget`) is a natural module to split out.

Owner feedback after R1 (2026-12-12): "The snap can be a bit more forgiving, and the highlighted cyan line could perhaps have a little flair to it (the snapping line)." Recorded as Decisions Q12 and Q13.
- **R1-A** [must] Raised by the owner: drop only onto headers is too strict. Fix per Q12.
- **R1-C** [must] Drop line flair per Q13.

### R2 — 2026-12-12
Verdict: pass
Reviewed: ea48ede..6e8799e
Checks run:
- `node --test tests/projects.test.mjs tests/registry.test.mjs tests/state.test.mjs tests/names.test.mjs` → 18/18 and `node .scratch/2026-12-12-018-sidebar/qa.mjs r1` → pass; both accepted from the Response to R1 at f3cbe11 (only plan-file commits followed; the diff touches no tests)
- Visual (by the reviewer): `r1-drop-open-rows.png` and `r1-drop-gap.png`. The line sits centred in the gap between projects, with the ring on the icon column (x 16) and a soft glow. The dragged project is dimmed. Pointing at DFDesigner's rows inserts it after Unlisted, per the Q12 midpoint rule. Nothing shifts.
- Diff read against Q12–Q13:
  - `wireBandOrder` binds dragover/drop/dragleave on the band block;
  - `projectInsertion` uses section midpoints and gap centres (±3 px at the ends);
  - a no-op drop shows no line, and a cross-band drag gets `dropEffect` none;
  - one `.drop-line` per band, absolutely positioned, `hidden` toggled;
  - the 90 ms `scaleX`/fade keyframes replay on each show, the `top` transition is 90 ms, and both are off under reduced motion;
  - the old `drop-before`/`drop-after` rules are removed.
Earlier findings:
- R1-A [must] fixed (f3cbe11), verified by the diff and `r1-drop-open-rows.png`
- R1-C [must] fixed (f3cbe11), verified by the diff and both captures
- R1-B [note] still open: `sidebar.js` is now 290 lines; drag ordering is the module to split out if it grows
Findings: none new.

Owner feedback after R2 (2026-12-12): "if my mouse hovers over a board (pass), it currently erases the lines to the left of it". The row hover background painted over the band.
- Planner fix in 84131b1: `.project-open::before` gets `z-index: 1; pointer-events: none`, and the selected marker `z-index: 2`. A headless fixture run (`.scratch/2026-12-12-018-sidebar/hover.mjs`, which reuses the `qa.mjs` geometry assertions) passed: icon 8–24, name 32, pass 26, band 14 px / 3 px from 26 px, marker on the band. `hover-fix.png` shows the band continuing past the hovered row.
- Owner's real projects now have their Orca icons, set with `dfd project <Name> --icon art/project-icons/<app>.png`: DFSorter, DFVox, DFReel, DFlow, DFlow Dictation, DFDesigner, DFtawave, DFDesign, Video tool and GP. Scratchpad and Fixture keep their initial tiles.
- **R2-A** [note] `listEntry` reports a stored non-built-in project with no colour (GP) as `(built-in)` with blank colour and ground (`GP      aliases:   (built-in)`). It should read `(set)` with `none` for the colours. Cosmetic, CLI only.

Accepted by the owner 2026-12-12 ("accept"). Notes R1-B and R2-A → plans/README.md Ideas F10, F11.
