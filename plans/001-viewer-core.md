# P1 — Viewer core
<!-- File plans/001-viewer-core.md; ID P1. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 76cc9cd
Created: 2026-12-09 · Approved: 2026-12-09
> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
An agent runs `dfd show <folder or file>` and the owner sees that pass in one dedicated DFDesigner window (an Ego Lite app window), with earlier passes browsable in a left bar grouped by Project → Subject → Pass. Boards can optionally record the owner's option clicks in `selections.yaml`. Nothing opens in the owner's normal browser or other apps.

## Context
- Fresh repo at Base: only `AGENTS.md`, `SPEC.md`, `README.md`, `.gitignore`, `plans/`. No code yet. `SPEC.md` is the behavior source; this plan adds the implementation detail.
- Node v24.18.0 and npm 12 are installed. No other DF project uses Node, so there is no pattern to copy (`DFDesign/standards/patterns.md` has none for Node or web UIs).
- Ego Lite (Chromium fork) at `C:\Program Files\Citro Labs\ego lite\Application\ego.exe`. Verified 2026-12-09:
  - `ego.exe --app=<url> --user-data-dir=<dir>` opens a separate instance with a single app window whose title is the page `<title>`.
  - A brand-new `--user-data-dir` shows Ego's own first-run wizard once; `--no-first-run` is ignored. A second launch on the same profile does not show it.
  - `ego.exe --headless=new --disable-gpu --user-data-dir=<dir> --window-size=1440,900 --virtual-time-budget=3000 --screenshot=<png> <url>` writes a PNG in about 1 s.
- Theme source: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/design/generated/tokens.css` (generated from `design/tokens.json` v1.0.0; night palette `--dfs-night-c0`…`--dfs-night-text`, accent `--dfs-lead` #43B6C3, focus `--dfs-focus` #FFCD86, `--dfs-font-ui`, `--dfs-font-mono`, `--dfs-radius` 2px). Identity rules: `DFDesign/design/identity.md`. There is no `art/app-themes/` entry for DFDesigner.

## Decisions
- Q1 Option clicks: v1 records clicks on elements marked `data-q` / `data-opt` into `selections.yaml`; nothing else is recorded (owner: Q1a). Chat replies override the file.
- Q2 Discovery: only passes registered by `dfd show`; no folder scanning (owner: Q2a).
- Q3 Stack: Node localhost server, plain HTML/CSS/JS modules, no framework, no build step (owner: Q3a).
- Q4 Freezing: `dfd show` always saves PNG snapshots of HTML items; copying shared files into a pass is the board author's job, not the app's (owner: Q4a).
- Q9 Theme: DFS identity tokens, dark night palette, cyan lead accent. Copy `tokens.css` to `src/ui/tokens.css` unchanged, with a one-line comment above it naming the source path and `tokens.json` version (owner: Q9a).
- Q10 Data folder: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/` (owner: Q10, "next to DFDesign"; the owner keeps app data off C:). The env var `DFD_DATA_DIR` overrides it (tests and QA use a fixture folder under `.scratch/`). It holds `registry.json`, `state.json`, `config.json` (optional), `ego-profile/` (window) and `ego-headless-profile/` (snapshots). Create missing pieces on demand.
- Q11 Grouping: `dfd show` infers Project and Subject from the path; `--project`, `--subject` and `--title` override (owner: Q11a). Rules, first match wins (compare case-insensitively on normalized absolute paths with forward slashes):
  - under `E:/1. Workflow/1. Projects-II/<folder>/`: project = the name from `<date>, Project, <name> mk<N>` (e.g. `dflow`), else the folder name; subject = path between project root and the pass folder's parent (e.g. `.scratch`), empty if none.
  - under `D:/2. Library/GP/` (or `GP/ARCHIVE/`): project = `GP`; subject = the topic folder name.
  - under `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/`: project = `DFDesign art`; subject = the path from `art/` to the pass folder's parent, minus a trailing `passes` segment (e.g. `icon-themes/dflow-dictation`).
  - anything else: project = grandparent folder name; subject = empty.
  - Pass title = the pass folder name unless `--title` or `pass.yaml` `title` says otherwise.
  - The three roots are defaults in code; `config.json` `roots` can override them.
- Q12 Snapshots: `<pass>/.dfd/snapshots/<item file name>.png`, 1440×900 viewport, one per HTML item, overwritten on each `dfd show` (owner: Q12a). `.dfd/` is never listed. Snapshots run after the window is shown, so they never delay it; a failure is logged to the server log and the item still shows (tile falls back to a scaled live preview).
- Q13 Live reload: the server watches the pass currently open; when a listed file or anything under `assets/` changes, the UI reloads that pass, debounced 300 ms (owner: Q13a).
- Q14 Server: fixed `127.0.0.1:47800` (owner: Q14a). `dfd show` starts the server detached if `GET /api/health` fails, waits up to 5 s for it, then registers the pass. If at least one UI client is connected (server-sent events), the server sends it a `show` event and brings the window forward with `pwsh -NoProfile -Command "(New-Object -ComObject WScript.Shell).AppActivate('DFDesigner')"`; otherwise it launches Ego `--app=http://127.0.0.1:47800/#/pass/<id>` with `ego-profile/`. The server keeps running until `dfd stop` (`POST /api/stop`). If port 47800 is taken by something that is not DFDesigner, `dfd` exits with a clear message and code 1. Server log: `<data>/server.log`, truncated at 1 MB on start.
- Q15 Files: YAML via the `yaml` npm package, the only runtime dependency (owner: Q15a).
- Q16 Listing: top-level files in the pass folder with extensions html, htm, png, jpg, jpeg, webp, gif, svg, mp4, webm, case-insensitive. Subfolders (including `assets/` and `.dfd/`) and other files (including `pass.yaml`, `selections.yaml`) are not listed. `dfd show <file>` registers the file's folder as the pass and focuses that item.
- Q17 `pass.yaml` (optional): `title: <string>` and `items: [{file, title}]`. Listed items follow that order with those titles; listed files missing from `items` follow alphabetically; `items` entries whose file is missing are ignored. An invalid `pass.yaml` is ignored with a one-line notice in the pass header.
- Q18 Registry: `registry.json` holds `{passes: [{id, path, project, subject, title, registeredAt, lastShownAt}]}`. `id` = first 12 hex characters of SHA-1 of the normalized lowercase path. Re-showing a registered path updates `project`/`subject`/`title` (only those given by flags or inference) and `lastShownAt`. A pass whose folder no longer exists stays in the registry and shows greyed out with "Missing"; nothing is removed automatically. Writes are atomic (write temp file, rename).
- Q19 App state: `state.json` holds `{starred: [ids], hidden: [ids], expanded: [group keys]}`. Never written into pass folders.
- Q20 Left bar: a "Recent" section with the 10 most recently shown non-hidden passes, then the tree Project → Subject → Pass, projects and subjects ordered by their newest pass, passes newest first by `lastShownAt`. Passes with an empty subject sit directly under the project. Each subject (or project, if no subject) shows its newest 3 passes plus starred ones; the rest go under a collapsed "Older (n)" row. Each pass row has star and hide buttons on hover. A "Show hidden" toggle at the bottom of the bar shows hidden passes dimmed, with an unhide button. Clicking a pass opens it.
- Q21 Main pane: a header with the pass title, `project / subject`, and the folder path (click copies the path). One listed item that is HTML → it fills the pane in an iframe. Otherwise → a grid of tiles (min 280 px wide, wrapping), each showing a thumbnail and the item title: HTML tiles use the snapshot PNG (fallback: live iframe scaled down, pointer events off); images and GIFs show themselves; videos show muted with controls. Clicking a tile focuses it full-pane with a "Back to grid" button; Esc also returns. Empty pass → "No viewable files in this folder."
- Q22 Serving pass files: `GET /p/<id>/<relative path>` serves files from that registered pass folder only. Paths that resolve outside the folder return 403; unknown ids 404. HTML responses get one injected `<script src="/inject.js">` before `</body>` (or at the end if there is none); no other changes to the file.
- Q23 Selections: `inject.js` finds `[data-q][data-opt]` elements. Clicking one selects it for that `data-q` (replacing the previous option); clicking the selected one clears it. The selected element gets a 2 px `#43B6C3` outline (offset 2 px). It posts to `POST /api/pass/<id>/selections`, which writes `<pass>/selections.yaml`:
  ```yaml
  # Written by DFDesigner. The owner's chat reply overrides this file.
  updated: 2026-12-09T14:03:00+08:00
  board.html:
    Q1: b
    Q2: a
  ```
  Keys are the item file name; questions with no selection are removed, and the file is deleted only by the owner (when every selection is cleared the item key is removed and the file stays). On load, `inject.js` restores outlines from the file. Boards without `data-q` are untouched.
- Q24 Window title: `DFDesigner` while no pass is open, `DFDesigner — <pass title>` otherwise (keeps the `AppActivate('DFDesigner')` prefix match working).
- Q25 Look: night palette background `--dfs-night-c0`, panels `c1`/`c2`, lines `--dfs-night-line`, text `--dfs-night-text`/`text2`/`muted`; `--dfs-lead` for selection and focus rings, `--dfs-focus` only for keyboard focus; `--dfs-font-ui` for UI text and `--dfs-font-mono` for paths; 2 px corners; no web font downloads (system fonts per the token stacks). Left bar 280 px, resizable is not required.
- Q27 Foreground fallback (added 2026-12-09 after S6 found `AppActivate` returns true without foregrounding): replace the bare `AppActivate` call with a Windows-specific helper run through `pwsh -NoProfile` (Add-Type P/Invoke). It finds the visible top-level window of the DFDesigner Ego instance whose title starts with `DFDesigner`, restores it if minimized (`ShowWindow SW_RESTORE`), then attaches to the current foreground window's input thread (`AttachThreadInput`), calls `SetForegroundWindow` and `BringWindowToTop`, and detaches. If the window is still not the foreground window afterwards, it flashes its taskbar button until it is focused (`FlashWindowEx`, `FLASHW_ALL | FLASHW_TIMERNOFG`). No synthetic keystrokes, no topmost toggling, no new window. Acceptance: the second show either foregrounds the window or leaves its taskbar button flashing; record which happened.
- Q26 First run: the first window launch on a new `ego-profile/` shows Ego's setup wizard once. Document it in `README.md`; don't try to suppress it.
- Q28 Serving root (added after R1; replaces the "registered pass folder only" part of Q22) (owner: Q28a): each pass has a serving root, computed from the same rules as Q11: a Projects-II pass → its project folder; a GP pass → its topic folder (`GP/<topic>` or `GP/ARCHIVE/<topic>`); a DFDesign art pass → the DFDesign root (the parent of `art/`, so `design/generated/` is reachable); any other pass → the pass folder's grandparent. Board files are served by URL path relative to the serving root, so a board's `../../refs/x.png` resolves inside it. Anything resolving outside the serving root (including through symlinks or junctions) → 403; above the URL root → 404. Store nothing new in pass folders; compute the root at request time (registry entries need no migration).
- Q29 Board with side items (added after R1-B) (owner: R1-B a): a pass with exactly one HTML item and other listed items shows the HTML full-pane, with a strip under the header of the other items as small thumbnails (height 64 px, title under each). Clicking one focuses it with "Back to board" (Esc also returns). Two or more HTML items → the grid, as before.
- Q30 Board origin (added after R1-C) (owner: recommendation accepted): serve board files from a second loopback listener, `127.0.0.1:47801`, which serves only serving-root files per Q28 and no API routes. Board HTML is served without the `sandbox` CSP, so boards get a real origin and same-origin ES module imports work. The viewer (47800) embeds boards from 47801; selection clicks keep going from `inject.js` to the viewer by `postMessage`, and the viewer accepts messages only from `http://127.0.0.1:47801`. The API on 47800 keeps rejecting requests whose `Origin` is not `http://127.0.0.1:47800`. Image, GIF and video tiles may stay on 47800. Both listeners start and stop together; if 47801 is taken, `dfd` fails the same way as for 47800.

## Constraints
- Viewer only (AGENTS.md): no moves, renames, deletes or edits in pass folders except `selections.yaml` and `.dfd/snapshots/`.
- Never launch Edge or the owner's default Ego profile.
- Server binds 127.0.0.1 only; no outbound network requests.
- Runtime dependency: `yaml` only. Tests use `node:test` and `node:assert`; no test frameworks.

## Steps
- [x] S1 Skeleton: `package.json` (type module, `bin: {dfd: bin/dfd.mjs}`, dependency `yaml`), `src/config.mjs` (data dir per Q10, roots per Q11, port), `src/server.mjs` on 127.0.0.1:47800 serving `src/ui/` (`index.html`, `app.css`, `app.js`, `tokens.css` copied per Q9) and `GET /api/health` → `{ok: true, app: "dfdesigner"}`. — check: start the server with `DFD_DATA_DIR` set to a `.scratch/` folder; `Invoke-RestMethod http://127.0.0.1:47800/api/health` returns `ok: True`.
- [x] S2 Grouping and registry: `src/infer.mjs` (Q11) and `src/registry.mjs` (Q18, atomic writes); `bin/dfd.mjs show <path> [--project] [--subject] [--title] [--no-window]` registers via `POST /api/show`, starting the server first per Q14. — check: `node --test tests/infer.test.mjs tests/registry.test.mjs` passes, covering one path per Q11 rule, flag overrides, re-show updating `lastShownAt`, and same id for different path casing.
- [x] S3 Pass contents and file serving: `src/pass.mjs` (Q16 listing, Q17 `pass.yaml`), `GET /api/passes`, `GET /api/pass/<id>`, `GET /p/<id>/...` with containment and script injection (Q22). — check: `node --test tests/pass.test.mjs` passes (listing filters, `pass.yaml` order, invalid `pass.yaml`, `..` traversal → 403).
- [x] S4 Left bar: Recent, tree, Older collapse, star/hide/show hidden, missing passes (Q19, Q20), `state.json` via `POST /api/state`. — check: headless Ego screenshot of the UI against a fixture data folder with at least 2 projects, a subject with 5 passes, 1 starred, 1 hidden, 1 missing; saved to `.scratch/2026-12-09-001/sidebar.png` and inspected.
- [x] S5 Main pane: header, single-HTML full view, grid, focus and back, empty state (Q21, Q24, Q25). — check: screenshots `.scratch/2026-12-09-001/single.png`, `grid.png` (fixture pass with 1 HTML, 1 PNG, 1 GIF, 1 MP4, plus an `assets/` folder that must not appear), `focused.png`.
- [x] S6 Window launch and focus: server-sent events `/api/events`, `show` handling in the UI, Ego launch with `ego-profile/`, `AppActivate`, `dfd stop` (Q14). — check: `node bin/dfd.mjs show <fixture pass A>` opens one window; `node bin/dfd.mjs show <fixture pass B>` switches the same window to B with no second window (count visible Ego windows titled `DFDesigner*` = 1); `node bin/dfd.mjs stop` ends the server.
- [x] S7 Snapshots (Q12): after a `show`, a background headless Ego run per HTML item writes `.dfd/snapshots/`, using `ego-headless-profile/`; the grid uses them. — check: after `dfd show` of the fixture pass, `<pass>/.dfd/snapshots/<item>.png` exists, is 1440×900, and the grid tile shows it.
- [x] S8 Selections (Q23): `src/ui/inject.js`, `POST /api/pass/<id>/selections`, YAML write and restore. — check: `node --test tests/selections.test.mjs` passes (select, replace, clear, multiple items in one file); a fixture board with `data-q="Q1" data-opt="a|b"` and `Q2` shows the outline after clicking and again after reload.
- [x] S9 Live reload (Q13). — check: with the fixture pass open, editing its HTML updates the window within 1 s; editing a file in an unrelated folder does nothing.
- [x] S10 Docs: `README.md` run instructions (`dfd show`, `dfd stop`, data folder, first-run wizard per Q26, `data-q`/`data-opt` markup for board authors). — check: README covers each item listed here.

## Acceptance checks
- [x] `node --test tests/` → all tests pass, zero failures.
- [x] `node bin/dfd.mjs show <fixture pass>` with no server running → server starts, one Ego app window titled `DFDesigner — <title>` opens on that pass. No Edge window and no tab in the owner's normal Ego profile.
- [x] Repeating with a second pass → the same single window switches to it and comes to the front.
- [x] `Invoke-WebRequest http://127.0.0.1:47800/p/<id>/..%2F..%2Fsecret.txt` → 403; `netstat -ano | Select-String 47800` shows only `127.0.0.1:47800` listening.
- [x] Left bar, dark theme, fixture data from S4: Recent lists ≤10, subject with 5 passes shows 3 + "Older (2)", starred pass visible outside Older, hidden pass absent until "Show hidden", missing pass greyed with "Missing". Matches Q20/Q25 and `DFDesign/design/identity.md` (night palette, cyan lead, 2 px corners). Screenshot in `.scratch/2026-12-09-001/`.
- [x] Grid of the S5 fixture pass: 4 tiles in `pass.yaml` order, no `assets/` or `.dfd/` entries, HTML tile shows its snapshot.
- [x] Clicking `Q1 b` on the fixture board → `selections.yaml` contains `board.html:` / `Q1: b` and the header comment; clicking it again removes `Q1`.
- [x] `git status` in a pass folder that is inside a git repo shows only `selections.yaml` and `.dfd/` as new; no other file changed.

## Out of scope
- Annotations, pins and in-place editing (F1).
- Changing `dfs-design` or the owner's HTML-output rule to use `dfd show` (F2).
- Folder scanning, MCP, git integration, installer, tray icon, releases.
- Resizable left bar, light theme, search.

## Execution notes
Baseline: 62bd0ac, 2026-12-09. Clean main. Only the plan and index differ from Base 76cc9cd. Node v24.18.0 and npm 12.0.1 available. `node --test tests/` reported "Could not find 'tests/'". No listener on port 47800. Ego executable and DFS token source present.

- S1: Fixture server /api/health → {"ok":true,"app":"dfdesigner"} (implementation in this commit).

- S2: node --test tests/infer.test.mjs tests/registry.test.mjs → 6 passed, 0 failed (implementation in this commit).

- S3: node --test tests/pass.test.mjs → 4 passed, 0 failed; server syntax valid (implementation in this commit).

- S4: Inspected the Ego sidebar screenshot with 11 passes across 2 projects, starred rows, missing label and Older (2) (implementation in this commit).

- S5: Captured and inspected single.png, grid.png and focused.png in headless Ego. Grid showed four top-level items in manifest order (implementation in this commit).

- S6: Window check opened Previous board, then Asset comparison in the same visible foreground Ego HWND. dfd stop removed the listener; restart also reused the window (implementation in this commit).

- S7: dfd show produced board.html.png; PIL measured 1440×900, API reported the snapshot, and Ego grid.png showed the HTML tile (implementation in this commit).

- S8: node --test tests/selections.test.mjs → 2 passed, 0 failed. Headless Ego confirmed Q1 b YAML, 2 px cyan outline, reload restoration and second-click clearing (implementation in this commit).

- S9: Headless Ego reloaded edited HTML in 343 ms. An edit outside the open pass left the same iframe active (implementation in this commit).

- S10: README covers show and stop, the data directory, the first-run wizard and author markup. Added an explicit Node directory test entry to support the plan acceptance command (implementation in this commit).

Step commits: S1 `16b048c`, S2 `686c967`, S3 `e48e264`, S4 `2f33fd9`, S5 `97b52de`, S6 `75fa620`, S7 `7b9cd61`, S8 `331a423`, S9 `4ded37b`, S10 `6cbabf2`.

- Q27: `380b7e3` replaced the activation command with a helper scoped to the dedicated Ego profile. It restores minimized windows, attempts foreground activation, and requests a taskbar flash if Windows keeps focus elsewhere.

Acceptance at `380b7e3`

- `node --test tests/` → 12 passed, 0 failed, 0 skipped. `git diff --check 62bd0ac..HEAD` → clean.
- `& .scratch/2026-12-09-001/final-window.ps1` started the server and one Ego window titled `DFDesigner — Previous board` with the isolated fixture profile. Second show switched HWND 1446146 to `DFDesigner — Asset comparison` and changed its foreground flag from false to true. Other visible browser windows were one Ego and zero Edge before and after. The helper logged `Window activation: foreground`, so this run did not exercise the flash branch. A separate check minimized the fixture window. The next show restored and foregrounded the same HWND.
- `Invoke-WebRequest -SkipHttpErrorCheck` with the encoded traversal → 403. `netstat -ano` → one listener, `127.0.0.1:47800`.
- `node .scratch/2026-12-09-001/verify-ui.mjs` → 10 Recent, three visible Layout studies passes plus Older (2), the starred older Colour pass visible, hidden row only under Show hidden, grey Missing row, night `rgb(11, 14, 19)`, cyan `rgb(67, 182, 195)`, 2 px corners. Four tiles in order Layout studies, Motion, Palette, Loop. HTML loaded the 1440 px snapshot, video showed muted controls, tile focus and Escape worked.
- `node .scratch/2026-12-09-001/selection-browser.mjs` → clicking Q1 b wrote the header and keys, restored a 2 px cyan outline with 2 px offset after reload, and cleared Q1 and the empty item on the second click. `git -C <synthetic pass> status --short` → only `?? .dfd/` and `?? selections.yaml`. PIL verified the PNG was 1440×900.
- `node .scratch/2026-12-09-001/reload-browser.mjs` → the HTML change appeared in 357 ms, and a change outside the pass left the same iframe active.

Evidence: `.scratch/2026-12-09-001/sidebar.png`, `sidebar-hidden.png`, `single.png`, `grid.png`, `focused.png` and `selections.png`.

Follow-ups: The opaque board iframe supports inline and classic scripts. A compatibility probe confirmed that local module imports require a same-origin resource policy. Evaluate a pass-scoped origin for boards that use modules or other CORS-dependent assets.

Proposed AGENTS.md rules: Set headless Ego viewport metrics explicitly for exact-size PNGs. On this Windows desktop the screenshot CLI alone returned 1440×900 images with wrapped edges. Keep an index entry point for `node --test tests/` on Node 24.

Blocked: None. At `aa52753`, `AppActivate('DFDesigner')` returned true while the foreground HWND stayed on another app. Q27 resolved the blocker, and the second-show check passed at `380b7e3`.

Summary: The CLI, sidebar, viewer, snapshots, selection support, and live reload are implemented. A 650 ms reconnect window prevents duplicate Ego windows on server restart. Sandboxed boards relay selection messages through the viewer, which posts to the local API. All acceptance checks passed.

### Response to R1 — 2026-12-09

Baseline: clean `6601801`. The existing viewer served files from the pass folder, put a board with side items in the grid, and embedded boards with opaque origins. The fixes follow Q28–Q30.

- R1-A [must] fixed in `2cde2e5`. Serving roots are inferred at request time. The copied dealer-ii `01-concept` opened in the dedicated Ego window via `dfd show`. Both `../../refs/` PNGs returned 200 and decoded in the viewer at native widths of 122 px and 729 px. Encoded traversal and a link outside the serving root returned 403. A URL normalized above the pass route returned 404. Root inference and containment have synthetic regression tests.
- R1-B [should] fixed in `86b17c2`. The one-board fixture filled the pane with two 64 px thumbnails beneath the header. Clicking a thumbnail opened it with “Back to board”, and Escape returned to the board. A second fixture with two boards kept the four-tile grid and displayed both board snapshots.
- R1-C [note, accepted] fixed in `2d9db9f`. A board on 47801 imported `./helper.mjs`, rendered the module output, and wrote and restored Q1 b via the viewer. Both listeners bound to 127.0.0.1. The board listener returned 404 for API requests, and the viewer returned 403 for API calls bearing the board's Origin. An occupied board port produced a clear exit-1 error and no leftover viewer listener. Concurrent shows shared the listeners, and `dfd stop` closed both.
- R1-D [note] deferred to F3 by the owner.
- R1-E [note] completed by the reviewer in `6553dd5`. This round used headless Ego CDP captures.

Checks at `2d9db9f`: `node --test tests/` → 14 passed, 0 failed. `node .scratch/2026-12-09-001-r1/acceptance.mjs` → passed board rendering, module execution, selections, both layouts, containment, API separation and 1440×900 snapshots. `node .scratch/2026-12-09-001-r1/ports.mjs` → passed startup collision, concurrent show and shutdown checks. `git diff --check 6601801..HEAD` → clean.

Evidence: `.scratch/2026-12-09-001-r1/real-board.png`, `module-with-side-items.png`, `focused-side-item.png`, and `multi-board-grid.png`.

Follow-ups: F3 cosmetics. R1-C resolves the earlier module-compatibility follow-up. Blocked: none.

## Review

### R1 — 2026-12-09
Verdict: fix needed (R1-A needs an owner decision on Q22 first)
Reviewed: 76cc9cd..f0a0869
Checks run:
- `node --test tests/` → 12 passed, 0 failed, accepted from Execution notes at 380b7e3 (f0a0869 changes only plan files).
- Window reuse, foreground via Q27, traversal 403, loopback-only listener, sidebar/grid/selection/reload checks → accepted from Execution notes at 380b7e3; screenshots `.scratch/2026-12-09-001/grid.png` and `sidebar.png` inspected by the reviewer and match Q20/Q21/Q25 (night `#0B0E13`, cyan lead, 2 px corners, 3 + "Older (2)", starred older pass visible, Missing greyed).
- `git ls-files` → no `.scratch/` or `.dfd/` files tracked (run by the reviewer).
- `src/activate-window.ps1` searched for `keybd|SendInput|TOPMOST|SendKeys` → no matches; Q27 constraints hold (run by the reviewer).
- Real-board compatibility (run by the reviewer): of 29 HTML boards under `DFDesign/art/`, 10 load files through `../` paths and 0 use module scripts. A copy of `art/bots/dealer-ii/` registered with `--no-window` under a review data folder: `/p/<id>/board.html` → 200; the board's `../../refs/dealer-i-avatar.png` resolves to `/refs/dealer-i-avatar.png` → 404, and the encoded form → 403. Screenshot `.scratch/2026-12-09-001-review/real-board.png` shows both reference images broken.
Findings:
- **R1-A** [must] `src/pass.mjs:85-106` with `/p/<id>/` routing — boards that reference shared files outside their pass folder (10 of 29 existing DFDesign boards: `../../refs/*.png`) render with broken images. The code follows Q22 as written; Q22 itself is too narrow for how boards are authored. Expected: those boards render as they do from disk, without serving files outside a bounded root. Needs owner decision Q28 before the fix.
- **R1-B** [should] `src/pass.mjs:35-58` with Q21 — existing boards keep their own images at the pass top level (e.g. `art/promo/dflow-forum/passes/02-shorter/`: `board.html`, `a-no-proxy.png`, `b-proxy.png`), so such a pass opens as a 3-tile grid instead of the board. Owner call: keep the `assets/` convention (and change board authoring under F2), or show a lone HTML board full-pane with the other items as secondary tiles.
- **R1-C** [note] Executor follow-up: sandboxed (opaque-origin) boards cannot load local ES modules. No current board does, but `dfs-design` tells board authors to import `design/generate/mascot.mjs`; resolve together with R1-A.
- **R1-D** [note] Header path in `grid.png`/`real-board.png` renders with uneven wide spacing in the mono stack; Recent's "Missing" badge wraps to a second line. Cosmetic; later pass.
- Owner decisions after R1 (2026-12-09): R1-A → Q28a, R1-B → fix per Q29, R1-C → fix per Q30, R1-E → reviewer's reworded rule adopted (committed to AGENTS.md by the reviewer), R1-D → idea F3. Additional acceptance for the fix round: a copy of `art/bots/dealer-ii/` shown with `dfd show` renders both `../../refs/*.png` images; a request for a file outside the serving root → 403; a fixture board importing a sibling `./helper.mjs` via `<script type="module">` runs it; a fixture pass with `board.html` + 2 PNGs opens the board full-pane with a 2-item strip; Q1 selection still writes `selections.yaml`; `node --test tests/` passes with new tests for Q28 root computation and containment.
- **R1-E** [note] Proposed AGENTS.md rules: adopt a reworded rule — "For headless QA screenshots, drive Ego over CDP (`Emulation.setDeviceMetricsOverride`, `Page.captureScreenshot`); `--screenshot` alone wraps edges and does not exit on the viewer page, whose event stream stays open" (the reviewer reproduced the hang). Reject the `tests/index.js` rule; the entry point already exists in code.

### R2 — 2026-12-09
Verdict: pass
Reviewed: 6601801..764a4af
Checks run:
- `node --test --test-reporter=tap tests/` at 764a4af → 14 passed, 0 failed (run by the reviewer; includes new serving-root and containment tests).
- Copy of `art/bots/dealer-ii/` under `.scratch/2026-12-09-001-review/copy/`, `dfd show --no-window` (run by the reviewer): board URL `http://127.0.0.1:47801/p/<id>/.scratch/.../passes/01c-headset/board.html` → 200; its `../../refs/dealer-i-avatar.png` → 200; encoded traversal above the serving root to `AGENTS.md` → 403; `http://127.0.0.1:47801/api/passes` → 404 (board listener has no API).
- API isolation (run by the reviewer): `POST /api/stop` and `GET /api/passes` on 47800 with `Origin: http://127.0.0.1:47801` → 403 each. `netstat` → listeners only on `127.0.0.1:47800` and `127.0.0.1:47801`; both gone after `dfd stop`.
- Viewer screenshot `.scratch/2026-12-09-001-review/real-board-r2.png` (run by the reviewer): both reference images render (were broken in R1).
- Module import fixture, board-plus-strip layout, multi-board grid, selection persistence, snapshots and port-collision handling → accepted from Execution notes at 2d9db9f/764a4af.
Earlier findings:
- R1-A [must] fixed (2cde2e5), verified by the dealer-ii copy checks above.
- R1-B [should] fixed (86b17c2) per Q29, accepted from Execution notes.
- R1-C [note] fixed (2d9db9f) per Q30, verified by the API isolation checks; module fixture accepted from Execution notes.
- R1-D [note] deferred to F3. R1-E [note] done (6553dd5).
Findings:
- **R2-A** [note] The board listener serves any file type inside a serving root (for a project pass, the whole project folder, including ignored files such as `.env`). Exposure is loopback-only with a Host check and no CORS headers, so other sites cannot read responses; acceptable for v1. Revisit if DFDesigner is ever shown passes from folders holding secrets.
