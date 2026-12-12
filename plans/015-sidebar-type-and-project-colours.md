# P15 — Sidebar type, project colours by command, packaged skill
<!-- File plans/015-sidebar-type-and-project-colours.md; ID P15 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: done
Base: aca10e4
Created: 2026-12-12 · Approved: 2026-12-12

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
P14's sidebar reads cleanly:
- Project headers are no longer oversized.
- Subject labels read as headings in the project's colour.
- Number tags and ages sit on the name's baseline, with tags in one column.

Agents can give any project a sidebar colour themselves with `dfd project`, and that also tells DFDesigner which folders belong to it. DFDesigner ships its own agent skill inside the repo, so it can be moved or shared on its own.

## Context
- Design pass D3: DFDesign `art/app-themes/dfdesigner/passes/03-sidebar-type/board.html`. Owner screenshot, measurements and decisions are in the same folder's `FEEDBACK.md` → D3.
  - The board renders frozen copies of `src/ui/sidebar.js` and `app.css` (in `assets/ui/`), with the chosen CSS layered on top as `.after` rules.
  - Those rules are the reference for S1. The D3 options are `q1-b`, `q2-c` and `q3-b`, plus the "applied in every variant" block.
- Measured on the shipped sidebar (owner screenshot, 1× ink), and in the mock with the fix:

  | Measure | Shipped | With the fix |
  |---|---|---|
  | Tag baseline | 2 px above the name | 0 px |
  | Age baseline | 1 px above | 0 px |
  | Project count · age | 2 px above the project name | 0 px |
  | Rows | 29.5 px | 28–29 px |

  Tags are ragged in the shipped sidebar, starting at x 134 · 83 · 160. The cause of the offsets is `align-items: center` on `.pass-link`, `.row-meta` and `.project-toggle` in `src/ui/app.css`.
- Sidebar code:
  - `src/ui/sidebar.js` `passRow()` builds `.pass-link` (name, recent project, tag) and `.row-slot` (`.row-meta` with age and starred mark, `.row-actions` with star/hide).
  - `renderProject()` sets `--project-colour`/`--project-ground` from `pass.app` as `var(--dfs-app-<key>-main|dark)` via `setProjectColours()`.
- Apps table: `src/ui/names.js` `APPS` (9 built-in keys, names, `dftawave` alias `datawave`) and `appFor()`.
  - Used by `src/infer.mjs` `classify()` (`folderApp`, art `icon-themes`/`app-themes` rule, fallback app folder) and `src/registry.mjs` (`projectApps`, app after overrides).
  - P14-R1-A: new apps such as dfstation are missing from the table, so their art lands under DFDesign.
- CLI: `bin/dfd.mjs` has commands `show`, `open` and `stop`, its `usage` string, `startServer({ restart })` and `parseArgs`.
  - The server keeps app data in the DFDesigner data folder (`src/config.mjs` `DATA_DIR`) via `src/storage.mjs` `readJson`/`writeAtomic`/`createQueue`, as in `src/state.mjs`.
  - Server events: `src/events.mjs`, sent from `src/server.mjs` (`show`, `reload`, `snapshot`) and handled in `src/ui/app.js`.
- Agent instructions for `dfd` today are spread across the owner's global `CLAUDE.md` (HTML Output section), DFDesign `skills/dfs-design/SKILL.md`, `skills/dfs-icons/SKILL.md` and DFDesign `standards/ids.md` (`picks`). All of them hard-code `node "E:/…/bin/dfd.mjs"`. `dfd` is not on PATH on this machine.

## Decisions
- Q1 Baseline (D3-fix), in `app.css`:
  - `.pass-row` and `.pass-link`: `align-items: baseline`; `.pass-link` `line-height: 18px`.
  - `.recent-square`: `align-self: center`.
  - `.row-slot`: `display: block`.
  - `.row-meta`: `display: flex; align-items: baseline; font-size: 13px; line-height: 18px`, keeping the existing end alignment, gap and padding. The age and starred mark keep 11 px.
  - `.row-actions`: `position: absolute; inset: 0 0 0 auto; width: 48px` (`.pass-row` is already `position: relative`), keeping the existing hover swap.
  - `.project-toggle`: `align-items: baseline`; `.project-badge` and `.project-toggle::before`: `align-self: center`.
- Q2 Project header (owner: D3-Q1b): `.project-badge` 14×14 px; `.project-name` 13 px, weight 600. Everything else in the header is unchanged: 30 px min-height, 8 px gap, older-band text2/500 and 70% badge.
- Q3 Subject label (owner: D3-Q2c): `.subject-label` 12 px, weight 600, letter-spacing 0, padding 9 px 8 px 2 px 32px, colour `color-mix(in srgb, var(--project-colour) 80%, var(--dfs-night-text))`. Projects without a colour use `var(--dfs-night-text)`, not the grey mix.
- Q4 Tag column (owner: D3-Q3b): `.pass-tag` `margin-inline-start: auto; text-align: right`, so tags right-align just before the age column in tree rows as they already do in Recent.
- Q5 Command (owner: Q4a):
  - `dfd project` with no arguments prints every known project with a colour, one per line: `<name>  <colour>  <ground or "auto">  aliases: <a, b>  (<built-in|set>)`.
  - `dfd project <name> --color <#RRGGBB|#RGB> [--ground <hex>] [--alias <folder>]...` creates or replaces the stored entry for that name and prints it. Repeating `--alias` adds several; giving any `--alias` replaces the stored alias list.
  - `dfd project <name> --clear` removes the stored entry; a built-in app reverts to its built-in look.
  - Errors exit 1 with one line: a bad hex (`Expected a colour like #E0A040.`), no `--color` and no `--clear` (usage), or `--clear` combined with other flags.
  - The CLI talks to the server: `POST /api/projects`, `GET /api/projects`. It starts the server if needed like `show`, with `restart: false`.
- Q6 Storage: `<DATA_DIR>/projects.json` = `{ "projects": { "<lower-case name>": { "name", "color", "ground"?, "aliases": [] } } }`. It is written by the server through a queue with `writeAtomic`, like `state.mjs`. Nothing is written into project or pass folders.
- Q7 App table:
  - The effective table = built-in `APPS` merged with stored entries.
  - A stored entry with the same lower-case name as a built-in replaces its colour, ground and aliases, but keeps the built-in key's folder matching.
  - Keys: the built-in key, or the stored entry's lower-case name.
  - Folder matching (`appFor`) uses the key, the name and the aliases, case-insensitively. `video` still has no folder matching.
  - `classify()` and `resolvePasses()` take the effective table instead of importing a fixed one (`registry.list(roots)` reads `projects.json`). `servingRoot` and pass IDs are unchanged.
- Q8 Colours to the UI: each listed pass carries `colour` and `ground` strings, and the sidebar sets them as `--project-colour`/`--project-ground` directly.
  - Built-in apps with no stored entry: `var(--dfs-app-<key>-main)` / `var(--dfs-app-<key>-dark)`.
  - Stored entries: their hex values. A missing ground becomes `color-mix(in srgb, <colour> 22%, var(--dfs-night-c0))`.
  - No colour: both empty, which keeps the neutral grey defaults.
- Q9 Live update: after a successful `POST /api/projects`, the server sends a `projects` event; `app.js` reloads the pass list and redraws, so an open viewer recolours without a reload.
- Q10 Skill (owner: Q5a): `skills/dfdesigner/SKILL.md` in this repo, Claude/Codex skill format.
  - Frontmatter: `name: dfdesigner`; a description triggering on showing HTML boards, images, GIFs or videos to the owner, design passes, `picks`, or setting a project's sidebar colour.
  - Body, impersonal and short:
    - What DFDesigner is.
    - `dfd` = `node "<this skill's folder>/../../bin/dfd.mjs"`, or `dfd` if on PATH.
    - `dfd show <folder|file>` and its flags, `dfd open`, `dfd stop`.
    - Check before handing over: `--no-window`, then `<pass>/.dfd/snapshots/<file>.png`.
    - Pass folder naming: a 2–4 word lowercase hyphenated slug; the folder name is the sidebar title, and a leading number becomes a tag.
    - What shows: top-level files only; a single HTML board plus a thumbnail strip, else a grid; optional `pass.yaml`.
    - Questions on boards: `data-q`, `data-opt`, `data-rec`; `selections.yaml`; `picks` rules (unclicked = recommendation, text overrides, deny = ask; the chat reply wins).
    - Project colours: when to set one (a project's first pass, or when the owner asks), the `dfd project` syntax, and that `--alias` makes art folders and stray folders group under it.
    - The viewer never edits pass folders.
  - No owner-specific paths, names or drives.
- Q11 Install: `README.md` gets an "Agent skill" section. It says to link `skills/dfdesigner` into the agent's skills folder, with the Windows command `New-Item -ItemType Junction -Path <skills>/dfdesigner -Target <repo>/skills/dfdesigner`. As part of S5, the executor creates that junction for Claude (`C:/Users/DFS1/.claude/skills/dfdesigner`) and for its own Codex skills folder. A junction is a link, not a copy, so it adds no data on C:.
- Q12 Outside this repo: the planner, not the executor, updates the owner's `CLAUDE.md` HTML Output section and DFDesign `skills/dfs-design` and `skills/dfs-icons` to defer to the `dfdesigner` skill, after acceptance (DFDesign branch worktree, merged on the owner's approval).

## Constraints
- AGENTS.md: viewer only (no writes to pass folders), 127.0.0.1 only, no new npm dependency, no build step, impersonal UI text.
- Registry and state formats unchanged; `projects.json` is new and optional (absent = built-ins only).
- Existing `dfd show/open/stop` behaviour and output unchanged.
- QA on a fixture copy with its own ports (e.g. 47950/47951) and data folder under `.scratch/2026-12-12-015-sidebar-type/`. Confirm the fixture owns the ports before any `dfd` call against it. The owner's viewer is not restarted, registered into, or given projects.

## Steps
- [x] S1 Sidebar type (Q1–Q4) in `src/ui/app.css`; also Q3's no-colour fallback.
  - Check: fixture screenshot of the default state, compared side by side with the D3 board's After panel (D3 picks: 1b, 2c, 3b).
  - Ink measurements on the fixture screenshot (as `D3` did) for ≥ 4 tree rows, one Recent row and one project header: name, tag and age bottoms equal, within ±0 px on rows without descenders; tag right edges within 1 px; rows 28–30 px. Record them.
  - Hover screenshot: actions shown, age hidden, row height unchanged.
- [x] S2 Effective app table (Q7) through `names.js`, `infer.mjs` and `registry.mjs`; a `projects.json` reader (`src/projects.mjs`).
  - Tests:
    - A stored `DFStation` with alias `dfstation` groups `art/icon-themes/dfstation/passes/01-x` as DFStation / Icon.
    - A projects-root `…, Project, dfstation mk1` gives project DFStation.
    - A stored entry for `DFlow` keeps dflow folder matching.
    - Absent `projects.json` changes nothing (existing tests pass unchanged).
  - Check: `node --test tests/infer.test.mjs tests/registry.test.mjs tests/names.test.mjs`.
- [x] S3 Server API and colours on passes (Q6, Q8, Q9): `GET`/`POST /api/projects` with validation, `colour`/`ground` on `/api/passes` and `/api/pass/:id`, `projects` event; `app.js` and `sidebar.js` use `pass.colour`/`pass.ground`.
  - Tests for the store: create, replace, clear, bad hex rejected, atomic write.
  - Check: those tests, plus a fixture check that a `POST` recolours an open headless viewer without reload (screenshot before/after).
- [x] S4 CLI `dfd project` (Q5) and the `usage` string.
  - Check on the fixture:
    - list, set (`--color`, `--ground`, two `--alias`), set without `--ground` (auto), `--clear` of a built-in override, and the three error cases.
    - Each prints the specified line and exit code. Log under `.scratch/…/cli.log`.
- [x] S5 Skill and install (Q10, Q11): `skills/dfdesigner/SKILL.md`, README "Agent skill" section, and both junctions created.
  - Check: `rg -n "E:/|D:/|C:/|DFS1|Qisheng" skills/dfdesigner` → no matches. Listing the two skills folders shows `dfdesigner` resolving to the repo folder.
- [x] S6 Docs: `SPEC.md`:
  - Window → Left bar: the type rules in brief.
  - Showing: `dfd project`.
  - Grouping: stored projects take part.
  - Add `projects.json` to what the data folder holds.

  Mark F-ideas only if new ones arise. Check: the diff reads as those edits.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fixture sidebar (night theme, 1100×1000, headless Ego): `default.png`, `hover.png`, and `recoloured.png` after `dfd project DFStation --color "#E0A040" --alias dfstation`, with a dfstation art pass in the registry. They show:
  - The D3 After look: 14 px badges, 13 px / 600 names, subject labels in the project colour, tags in one column.
  - The measured baselines recorded in S1.
  - The dfstation pass under DFStation in amber, without a page reload.
- [x] `dfd project` lists built-ins and stored entries; `--clear` reverts; bad input exits 1 with the specified lines (`cli.log`).
- [x] `skills/dfdesigner/SKILL.md` has no machine-specific paths; both junctions exist.
- [x] The owner viewer on 47800/47801 is untouched (same PID before and after QA). After acceptance the owner runs `dfd open` (new server code).

## Out of scope
- Editing colours from the viewer UI.
- Per-pass colours.
- Changing the D2 structure (bands, folding, Recent).
- Owner `CLAUDE.md` and DFDesign skill edits (Q12, planner after acceptance).
- `npm link` / putting `dfd` on PATH.
- Worktree art paths (P14-R1-B).

## Execution notes

Baseline: `90c78b1`, 2026-12-12. Clean worktree; `node --test tests/index.js` passed 37/37. Changes since `aca10e4` cover taskbar identity and plan records; the sidebar and project command code still match the plan context. The owner’s listeners on 47800 and 47801 both belonged to PID 25312.

- S1 `e977120`. Headless Ego fixture at 1100×1000, night theme, 1×; compared visually with D3 After (1b/2c/3b). Menu, Rail, Card and Tile each measured 29 px high. Their name, tag and age ink bottoms were respectively `356/356/356`, `385/385/385`, `414/414/414` and `443/443/443` px. Their tag right edges were `210, 210, 209, 209` px. Recent Menu name/tag ink bottoms were `109/109` px (29 px row) and the DFlow header name/count-age bottoms were `298/298` px (30 px header). The first tree row stayed 29 px on hover, with hidden age and visible star/hide buttons. The 14×14 px badge, 13 px/600 project name, 12 px/600 coloured subject and neutral subject fallback matched computed styles.
- S2 `3b062cd`. `node --test tests/infer.test.mjs tests/registry.test.mjs tests/names.test.mjs` passed 18/18, including registry re-inference for DFStation art, a projects-root folder and a stray alias, plus preserved DFlow key matching. Existing tests passed unchanged with absent `projects.json`.
- S3 `1ac39df`. `node --test tests/projects.test.mjs tests/registry.test.mjs` passed 9/9. `node qa.mjs s3` confirmed both listeners belonged to the isolated fixture process, live regrouping to DFStation / Icon with `#E0A040` without navigation, and matching `colour`/`ground` from both pass APIs. Inspected before and API-recoloured captures.
- S4 `d8aea9d`. `node qa.mjs final` passed the fixture CLI checks. Nine built-ins were listed with their CSS colour tokens. Set with ground and two aliases, set with auto ground and retained aliases, built-in clear, and listing the added DFStation all exited 0. Bad hex, missing `--color` or `--clear`, and `--clear` with an alias each printed one line and exited 1. The log contains the commands, output and codes.
- S5 `e9659fd`. `rg -n 'E:/|D:/|C:/|DFS1|Qisheng' skills/dfdesigner` returned no matches (exit 1). `Get-Item` reported both the Claude and Codex `dfdesigner` links as junctions targeting this checkout's `skills/dfdesigner` directory.
- S6 `9a10680`. Reviewed `git diff -- SPEC.md` for the sidebar type, command, grouping and data-folder edits. `git diff --check` passed.

Acceptance on `17d38bf` (P15 runtime code from `1ac39df` and `d8aea9d`):

- `node --test tests/index.js` passed 41/41 with zero failures, skips or cancellations.
- `node qa.mjs s1`, `node qa.mjs s3`, `node qa.mjs final` and `python ink.py` in the evidence directory all passed. The fixture confirmed both listener PIDs before CLI calls. The final ink measurements matched S1. `recoloured.png` shows the amber DFStation / Icon art pass after the CLI set, and a document marker confirmed the viewer stayed on the same page.
- The CLI listed nine built-ins, then nine built-ins plus DFStation. `--clear` restored DFlow’s colour token on the pass API. Each of the three specified errors exited 1 with one stderr line and no stdout. Built-ins print their theme token references in the command output.
- `rg -n 'E:/|D:/|C:/|DFS1|Qisheng' skills/dfdesigner` returned zero matches. `Get-Item` verified both junctions against the same repository target.
- `Get-NetTCPConnection -LocalPort 47800,47801 -State Listen` returned PID 24592 for both owner ports before and after the isolated final QA. The owner PID had changed since the baseline during concurrent P16 work. P15 made no requests against the owner ports. Preliminary headless runs inherited the owner profile path for the icon keeper. No fixture keeper using that profile was still running at inspection, and the final QA used the scratch profile for both Ego and its keeper.

Evidence: `.scratch/2026-12-12-015-sidebar-type/` contains `default.png`, `hover.png`, `recoloured.png`, `api-recoloured.png`, `d3-comparison.png`, `metrics.json` and `cli.log`.

Follow-ups: After acceptance, the owner runs `dfd open`, and the planner handles Q12's external instruction updates.

Proposed AGENTS.md rules: Point `DFD_EGO_PROFILE` at the fixture's headless profile when running viewer QA because connecting the fixture's event stream also starts its icon keeper.

Blocked: None.

Summary: Matched the D3 typography, added persistent project colours and aliases with live regrouping, and installed the portable agent skill. P16 commits landed concurrently on the shared branch and are included in the plan-base range. All P15 acceptance checks passed against the isolated final fixture.

### Response to R1 — 2026-12-12

- R1-A [must] fixed in `7062142`. Atomic rename now makes up to five attempts on `EPERM`, `EACCES` or `EBUSY`, with 10, 20, 30 and 40 ms between attempts. The concurrent-read test was retained. Before the fix, `node --test tests/index.js` reproduced `EPERM` in 3 of 20 runs. After the fix, the same command passed 41/41 in 30 consecutive runs with zero failures. A Windows file-handle probe (`node .scratch/2026-12-12-015-sidebar-type/r1-a-lock.mjs`) confirmed success after lock release and verified that a persistent lock preserves the original contents and leaves no temporary file. Logs are `r1-a-baseline.log` and `r1-a-fixed-confirmation.log` in the evidence directory. `git diff --check` passed.

### Response to R1-B..E (planner, at the owner's request) — 2026-12-12

- R1-B fixed in `f9745ef`: `dfd project` lists built-ins as hex values read from `src/ui/tokens.css` (e.g. `DFlow  #BD423A  #1A1514`). The served CSS still uses the tokens. Test added in `tests/projects.test.mjs`; listing in `.scratch/2026-12-12-015-r1-fixes/list.log`.
- R1-C fixed in `f9745ef`: without `--alias`, a stored entry keeps its stored aliases, or else the built-in ones (`DFtawave` keeps `datawave`). Test added; SPEC and skill updated.
- R1-D adopted in `1ecc798`: AGENTS.md Verification has the reworded fixture `DFD_EGO_PROFILE` rule.
- R1-E: history left as is. DFDesign branch `std/plan-number` (`80e7a44`, worktree `DFDesign-wt/std-plan-number`, unmerged) makes `dfs-plan` re-check the next plan number right before committing.
- `node --test tests/index.js` × 10 at `1ecc798` → 42/42 every run.

## Review

### R1 — 2026-12-12
Verdict: fix needed
Reviewed: 90c78b1..00c69f6, P15 commits only: e977120, 3b062cd, 1ac39df, d8aea9d, e9659fd, 9a10680, 00c69f6. The range also holds P16 commits from another session; those were reviewed under P16.
Checks run:
- Full diffs of the seven P15 commits (run by the reviewer):
  - S1 CSS matches Q1–Q4. `--project-colour: initial` plus `var()` fallbacks give the white subject fallback for projects without a colour.
  - S2: the effective table is passed through `classify`/`resolvePasses`, and `servingRoot` is unchanged.
  - S3: the API sits behind the existing Origin check; there is a `projects` event; hex is validated before reaching `setProperty`.
  - S4: CLI flags and errors are as specified.
  - S5: the skill and the README install section.
  - S6: the SPEC edits.
  - No scratch committed, no new dependency.
- `node --test tests/index.js`, repeated (run by the reviewer at 00c69f6; the diff adds tests). Results: 40/41 on runs 1, 9 and 11 of the batches, 41/41 otherwise. The failure is always `tests/projects.test.mjs:45` (see R1-A). Log: `.scratch/2026-12-12-015-sidebar-type/review-run.log`.
- `cli.log` read (run by the reviewer): list, set with ground and two aliases, set with auto ground keeping aliases, clear of a built-in, DFStation set, and the error cases, as specified.
- `ls -la ~/.claude/skills` (run by the reviewer): `dfdesigner` links to `<repo>/skills/dfdesigner`. The Codex junction and `rg` for machine paths are accepted from Execution notes.
- Screenshots `default.png` and `recoloured.png` (inspected by the reviewer):
  - They match D3 After (1b/2c/3b): 14 px badges, subject labels in the project colour, the white fallback on "Unlisted", tags in one column.
  - DFStation regroups from DFDesign / "Icon themes / Dfstation" to DFStation / Icon in amber.
  - The blue/orange fringes on the tags are ClearType subpixel anti-aliasing in the capture. The CSS is still `--dfs-night-muted`.
- Ink baselines (0 px) and the hover state are accepted from Execution notes and `metrics.json`. The owner viewer PID is accepted from Execution notes.
Findings:
- **R1-A** [must] `tests/projects.test.mjs:45` is flaky on Windows: about 1 in 10 runs fails with `EPERM` on `rename` in `src/storage.mjs:18` `writeAtomic`. The test reads `projects.json` while writes are queued. Windows refuses to rename over a file that another handle has open.
  - This is a real race: `GET /api/passes` reads `projects.json` (`readApps`) while a `POST /api/projects` writes it, so `dfd project` can fail intermittently. `state.json` and `registry.json` share `writeAtomic` and the same exposure.
  - Expected: `writeAtomic` retries the rename a few times on `EPERM`/`EACCES`/`EBUSY` with a short backoff (e.g. 5 tries, 10–50 ms) before failing. Keep the concurrent-read test, and run the suite ≥ 20 times with 0 failures.
- **R1-B** [should] `dfd project` lists built-ins as `var(--dfs-app-dflow-main)` / `var(--dfs-app-dflow-dark)` rather than colours. An agent choosing a colour for a new project cannot see the existing ones to avoid a clash. Suggest printing the built-in hex values (from `tokens.css`, or listed in `APPS`); the served CSS can keep using the tokens.
- **R1-C** [note] Following Q7, a stored entry for a built-in replaces its aliases. `dfd project DFtawave --color …` without `--alias` drops `datawave`, so `icon-themes/datawave` art moves to DFDesign. Keeping built-in aliases unless `--alias` is given would be friendlier; for the index Ideas.
- **R1-D** [note] Proposed AGENTS.md rule (fixtures set `DFD_EGO_PROFILE` to a scratch profile, because connecting a fixture viewer starts its icon keeper): recommend adopting it, reworded under Verification, e.g. "Fixture servers also set `DFD_EGO_PROFILE` to a scratch profile; a connected fixture viewer starts an icon keeper with that profile."
- **R1-E** [note] Commits `7629811`, `cc58c48` and `83236d9` belong to the taskbar plan (now P16) but are labelled `P15-S2/S3/S4`, because both plans were first numbered 015. Leave history as is; plans written concurrently should check `plans/README.md` for the next number right before committing.

### R2 — 2026-12-12
Verdict: pass
Reviewed: 0326795..7396d57
Checks run:
- `git show 7062142` (run by the reviewer): `writeAtomic` retries `rename` up to 5 times on `EPERM`/`EACCES`/`EBUSY` with 10–40 ms backoff. Other errors still throw, and the temp file is still removed in `finally`. The concurrent-read test is unchanged.
- `node --test tests/index.js` × 20 (run by the reviewer at 7396d57) → 41/41 every run, 0 failures (before the fix: 3 failures in ~45 runs).
- Baseline reproduction (3/20), the 30-run confirmation and the persistent-lock probe are accepted from the Response to R1 (logs in `.scratch/2026-12-12-015-sidebar-type/`).
Earlier findings:
- R1-A [must] fixed (7062142), verified by the 20-run loop above.
- R1-B [should] fixed by the planner (f9745ef), see the Response.
- R1-C [note] fixed (f9745ef); R1-D adopted (1ecc798); R1-E handled outside the repo (DFDesign `std/plan-number`, awaiting merge approval).
Findings: none new.
