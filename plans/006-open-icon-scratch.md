# P6 — Open command, Start shortcut, crisp icon, scratch grouping
<!-- File plans/006-open-icon-scratch.md; ID P6. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 2b7417b
Created: 2026-12-09 · Approved: 2026-12-09

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The owner can open DFDesigner from the Start menu without a pass. The window's taskbar icon is crisp every time. Passes in agent scratch folders are grouped under readable project names instead of a session ID.

## Context
- `bin/dfd.mjs` has only `show <path>` and `stop`. `show` posts to `/api/show`; `src/server.mjs` `showWindow(show)` either sends a `show` event and calls `activateEgo()` (window connected) or launches Ego with `launchEgo(pendingShow)` after `WINDOW_RECONNECT_MS`. `egoLaunchArgs(show)` in `src/ego.mjs` always builds a `#/pass/<id>` URL.
- `src/ui/app.js` `currentRoute()` returns no id for an empty hash; the viewer then shows no pass.
- Blurry icon (P5-R1-A): Ego sets the window's big icon (32×32) by upscaling the 16 px favicon. Sending `WM_SETICON` (0x80) with `LoadImage(assets/icon/dfdesigner.ico, IMAGE_ICON, 32, 32, LR_LOADFROMFILE)` for `ICON_BIG` and the 16×16 frame for `ICON_SMALL` fixed it (owner confirmed), but it is lost when the window is reopened. `assets/icon/dfdesigner.ico` has 16, 20, 24, 32, 48, 256 frames.
- `src/activate-window.ps1` finds the DFDesigner window (visible, owned by an `ego.exe` with the window profile, title starting `DFDesigner`) and foregrounds it.
- `src/infer.mjs` `classify()`: paths outside the projects, GP and art roots fall to the default (project = grandparent folder name, serving root = grandparent). Claude session scratchpads look like `C:/Users/<u>/AppData/Local/Temp/claude/<id>/<session-uuid>/scratchpad/<pass>`, so the project shows as the session UUID. Orca chat scratch looks like `C:/Users/<u>/AppData/Roaming/orca/chat-scratch/<id>/<pass or file>`.
- Existing DFS Start shortcuts live in `%APPDATA%\Microsoft\Windows\Start Menu\Programs\` (e.g. `DFVox.lnk`: windowless target, `IconLocation` = the project `.ico`, `WorkingDirectory` = the project folder).

## Decisions
- Q1 Claude scratchpad rule (owner: ok): a folder whose normalized path contains `/Temp/claude/<seg>/<seg>/scratchpad/` (case-insensitive) gets project `Scratchpad`, subject empty, title = the folder name as today, serving root = that `scratchpad` folder. A pass that is the `scratchpad` folder itself gets the same project and root.
- Q2 Orca chat rule (owner: ok): a folder under `/orca/chat-scratch/<id>/` (case-insensitive) gets project `Orca chat`, subject empty, serving root = the `<id>` folder. The pass `<id>` folder itself gets the same.
- Q1 and Q2 are checked before the projects/GP/art rules. Recognition is by path pattern only; no new config root.
- Q3 Crisp icon (owner: ok): a helper sets `WM_SETICON` on the DFDesigner window: `ICON_BIG` from the ICO at `GetSystemMetricsForDpi(SM_CXICON, dpi)` and `ICON_SMALL` at `GetSystemMetricsForDpi(SM_CXSMICON, dpi)`, with `dpi = GetDpiForWindow(window)`; `LoadImage` picks the nearest frame. The helper is `src/activate-window.ps1` with a new `-IconOnly` switch (shared window lookup); without the switch it sets the icon and then activates, as today. Icon handles are not destroyed (the window keeps using them).
  - It runs on every `/api/events` connection (window opened, reloaded or reconnected) with `-IconOnly`, so it never steals focus on reload, and on every activation (`activateEgo`).
  - The window title may not be set yet when the event stream connects: in `-IconOnly` mode the lookup retries for up to 3 s before giving up quietly (log one line, exit 0).
  - `src/ego.mjs` exports `setEgoIcon()` (spawns the helper with `-IconOnly`); ICO path from `assets/icon/dfdesigner.ico` resolved from the module URL and passed as `-Icon`.
- Q4 `dfd open` (owner: ok): new CLI command with no arguments. It starts the server like `show`, then `POST /api/open`. The server: window connected → `activateEgo()`; otherwise launch Ego at the viewer root URL (no hash), using the same launch/reconnect timer path as `showWindow` so concurrent `open`/`show` calls don't open two windows. `egoLaunchArgs(show)` accepts `undefined` and then omits the hash. The viewer with no hash opens the most recent pass in Recent if there is one, else shows the empty state.
  - `/api/open` has the same same-origin and method checks as `/api/show`. Usage string gains `dfd open`.
- Q5 Start shortcut (owner: ok): `scripts/install-shortcut.ps1` (new, idempotent) writes `%APPDATA%\Microsoft\Windows\Start Menu\Programs\DFDesigner.lnk`: target `C:\Windows\System32\conhost.exe`, arguments `--headless "<node.exe>" "<repo>\bin\dfd.mjs" open` (node path from `(Get-Command node).Source`), `WorkingDirectory` = repo, `IconLocation` = `<repo>\assets\icon\dfdesigner.ico,0`, description `DFDesigner`. The executor writes and tests the script but does **not** run it against the real Start menu: test it with `-Path` pointing into `.scratch/`. The reviewer installs the real shortcut.
- Q6 The taskbar still groups the window under Ego Lite; a separate taskbar identity is out of scope.

## Constraints
- **Do not open any visible Ego window** (AGENTS.md). Icon and `open` window behaviour are checked by the reviewer.
- Do not stop or restart the owner's running server on port 47800; use fixture data folders and, for server tests, ports the tests already use.

## Steps
- [x] S1 Q1, Q2 in `src/infer.mjs`; cases in `tests/infer.test.mjs` (synthetic paths, both slash styles): a Claude scratchpad pass, the scratchpad folder itself, an Orca chat pass, and an unrelated `Temp` folder still using the default rule. — check: `node --test tests/infer.test.mjs` passes.
- [x] S2 Q3: `-IconOnly`/`-Icon` in `src/activate-window.ps1`, `setEgoIcon()` and the `-Icon` argument in `src/ego.mjs`, calls in `src/server.mjs` on each events connection. — check: `pwsh -NoProfile -File src/activate-window.ps1 -Profile <nonexistent folder> -Icon assets/icon/dfdesigner.ico -IconOnly` exits 0 with one "not found" line after ≤ 3 s; the script parses (`[scriptblock]::Create`) and the C# compiles in a headless run.
- [x] S3 Q4: `dfd open`, `/api/open`, `egoLaunchArgs(undefined)`, viewer default to the most recent pass. — check: `tests/ego.test.mjs` covers `egoLaunchArgs(undefined)` (root URL, no `#`); a headless CDP screenshot of the viewer root on a fixture data folder with two passes shows the most recent one; `node bin/dfd.mjs` usage lists `open`.
- [x] S4 Q5: `scripts/install-shortcut.ps1` with a `-Path` parameter (default the Start menu path above). — check: run with `-Path .scratch/2026-12-09-006/DFDesigner.lnk`; reading it back via `WScript.Shell` shows the target, arguments, working directory and icon from Q5.
- [x] S5 SPEC: Showing gains `dfd open`; Window notes the ICO-based icon; Unit notes the scratch grouping. — check: SPEC states all three.

## Acceptance checks
- [x] `node --test tests/` → all pass.
- [x] `rg -n "chat-scratch|scratchpad" src/infer.mjs` → both rules present.
- [x] Reviewer only: install the real shortcut; Start → DFDesigner opens or focuses the window with no console flash; after a fresh launch the taskbar icon is crisp (`WM_GETICON ICON_BIG` returns a handle whose `GetIconInfo` bitmap is the ICO's 32 px frame); a scratchpad pass shows under `Scratchpad`.

## Out of scope
- Own taskbar identity (AppUserModelID), pinning, hiding existing scratch passes in the owner's registry, uninstalling the shortcut.

## Execution notes

Baseline: `670167a`, 2026-12-09, clean `main`. `node --test tests/infer.test.mjs tests/ego.test.mjs` passed 6/6. The recorded plan base `2b7417b` differs from the execution baseline because the intervening commit only updates plans, including adding P6. The implementation matches the plan context.

- S1 `91f7e5f`. `node --test tests/infer.test.mjs` passed 6/6, including both scratch roots, mixed case and separator styles, priority over a configured project root, and the fallback for an unrelated Temp folder.
- S2 `45aa1b3`. `[scriptblock]::Create` parsed the helper. `pwsh -NoProfile -File src/activate-window.ps1 -Profile <nonexistent fixture profile> -Icon assets/icon/dfdesigner.ico -IconOnly` compiled the C# and exited 0 in 2,802 ms, emitting only `DFDesigner app window was not found.`
- S3 `9a96fbb`. `node --test tests/ego.test.mjs` passed 1/1 and the CLI usage listed `dfd open`. `node .scratch/2026-12-09-006/verify-open.mjs` verified the root launch arguments, GET 404, cross-origin POST 403, connected POST 200 with no second launch, and coalesced show/open requests retaining the explicit pass. The headless Ego screenshot shows the newer of two Recent passes active and rendered. The QA server used a scratch copy on ports 47830/47831 and recorded app-window launches to a log. Its connected activation reached the helper, which found no visible window as expected in headless QA.
- S4 `d15d375`. `pwsh -NoProfile -File .scratch/2026-12-09-006/verify-shortcut.ps1` passed. `WScript.Shell` verified both runs wrote the same target `C:\Windows\System32\conhost.exe`, quoted Node and CLI paths with `--headless` and `open`, repository working directory, absolute ICO location with index `0`, and `DFDesigner` description.
- S5 `ae59fdf`. `rg -n 'Scratchpad|Orca chat|dfd open|from its ICO' SPEC.md` found all three requirements in Unit, Showing and Window at lines 11, 17 and 24.

Acceptance at `ae59fdf`: `node --test tests/` passed 17/17 with zero failures or skips. `rg -n "chat-scratch|scratchpad" src/infer.mjs` found the Claude rule on lines 23–24 and the Orca rule on line 25. `git diff --check 670167a..HEAD` passed.

Evidence: `.scratch/2026-12-09-006/viewer-root-recent.png` (headless Ego CDP, 1440×900), `.scratch/2026-12-09-006/DFDesigner.lnk` (fixture shortcut), and the `verify-open.mjs` and `verify-shortcut.ps1` probes in the same directory.

Summary: S1–S5 are complete with one implementation commit per step. The QA server used isolated data and a scratch profile. The owner's server, data folder and Start menu shortcut were left untouched. The reviewer-only acceptance check remains open for the real Start shortcut, visible launch and focus behavior, the freshly launched window's 32 px `ICON_BIG` bitmap, and a scratchpad pass under `Scratchpad`.

### Response to R1 — 2026-12-09

- R1-A fixed in `cbf4c95`. The detached icon keeper owns and refreshes the DPI-sized icon handles. The server ensures a keeper after launch and on each event connection. Activation uses the shared window lookup and only handles focus.
- All three PowerShell scripts parsed and their C# compiled. `pwsh -NoProfile -NonInteractive -File src/icon-keeper.ps1 -Profile <nonexistent scratch profile> -Icon assets/icon/dfdesigner.ico` exited 0 in 30,991 ms.
- `node --test tests/ego.test.mjs` passed 2/2, including single spawn while running and replacement after exit or spawn failure. `node --test --test-reporter=tap tests/` passed 18/18 with no failures or skips.
- `pwsh -NoProfile -File .scratch/2026-12-09-006/verify-r1-icon-handles.ps1` verified that a hidden Win32 fixture could read valid 32 px and 16 px bitmaps from handles owned by another process and recover those same handles after a reset. The visible Ego taskbar check remains with the reviewer.
- R1-B [note] accepted in R1. Previously registered scratch passes are regrouped when shown again.

### Response to R2 — 2026-12-09

- R2-A fixed in `8147547`. An isolated startup probe reproduced exit 0 before the first script statement when Node spawned `pwsh` detached. Direct non-detached `pwsh` ran the script but did not survive the Node parent in the same probe. Node now starts a hidden launcher that uses `Start-Process -WindowStyle Hidden` to give the keeper its own console. The launcher waits so the live server can still track the process.
- R2-B fixed in `8147547`. The keeper takes a session-local named mutex keyed by a hash of the normalized, case-insensitive profile path. Another keeper for that profile exits 0 before entering the polling loop.
- `node .scratch/2026-12-09-006-r2/verify-keeper.mjs` passed on isolated ports 47830/47831 with a nonexistent fixture profile. The detached fixture server's keeper was alive five seconds after spawn and five seconds after the server exited. The same PID remained the only owner after restart, and a duplicate with equivalent case and separators exited 0 in 772 ms.
- `node --test --test-reporter=tap tests/` passed 18/18. The hidden Win32 fixture still read both 32 px and 16 px frames and confirmed their handles were restored after a reset. The visible Ego taskbar check remains with the reviewer.

## Review

### R1 — 2026-12-09
Verdict: changes requested
Reviewed: 670167a..7943aa1
Checks run:
- `node --test --test-reporter=tap tests/` at 7943aa1 → 17 passed, 0 failed (run by the reviewer).
- Diff read by the reviewer: S1 scratch rules, S3 `dfd open` / `/api/open` (covered by the global `/api/` origin check), S4 shortcut script and S5 SPEC match the Decisions.
- Visible check (run by the reviewer): `dfd stop`; `scripts/install-shortcut.ps1` wrote the real `DFDesigner.lnk` (target, arguments, icon as Q5); starting the shortcut launched the server and one window `DFDesigner — rounded-preview` (the most recent pass), no console window. `WM_GETICON` on that window then returned handles for which `GetIconInfo` fails with 1402 (`ERROR_INVALID_CURSOR_HANDLE`) for both `ICON_BIG` and `ICON_SMALL`.
Findings:
- **R1-A** [bug] The icon helper loads the icons with `LoadImage` in a short-lived pwsh process and exits. Icons are owned by the process that loads them and are destroyed when it exits, so the window is left holding invalid handles and the taskbar falls back to a generic icon. (The reviewer's P5-R1-A experiment ran in a long-lived shell, which hid this.) Fix (decided, replaces the icon parts of Q3):
  - New `src/icon-keeper.ps1`, a long-lived helper. It takes `-Profile` and `-Icon`, loads the ICO frames once at the window's DPI sizes (as Q3), and holds them for its lifetime. Every 1 s it checks the DFDesigner window (same lookup as `activate-window.ps1`; reuse the handle while `IsWindow` is true, look again only when not), and sends `WM_SETICON` for both sizes whenever `WM_GETICON(ICON_BIG)` is not its own handle (new window, reload, or Ego resetting it). It exits after the DFDesigner Ego processes have been gone for 10 s, or after 30 s if it never finds a window.
  - `src/ego.mjs` `ensureIconKeeper()` spawns it (`windowsHide`, `detached`, `stdio` ignored, `unref`) only when no keeper it started is still running; `setEgoIcon()` is replaced by it. `server.mjs` calls it on each events connection and after `launchEgo`.
  - `activate-window.ps1` drops `-Icon`/`-IconOnly` and the icon code and goes back to activation only, keeping its existing behaviour.
  - Checks: the keeper parses and compiles; with a nonexistent profile it exits 0 after about 30 s; a unit or script check covers "spawn once while running". The visible 32 px check stays with the reviewer.
- **R1-B** [note] Grouping is computed when a pass is registered; already registered scratch passes keep their old project until shown again. Accepted as is.

### R2 — 2026-12-09
Verdict: changes requested
Reviewed: 1c4170e..a309e13
Checks run:
- Diff read by the reviewer: keeper design matches R1-A.
- Visible check (run by the reviewer): real server restarted through the Start shortcut; the window reported `ICON_BIG` 32×32, but no `icon-keeper` pwsh process existed, so that was Ego's own upscaled favicon (also 32×32), not the ICO frame.
- `pwsh -File src/icon-keeper.ps1 …` started by hand (Start-Process, hidden) → keeps running (run by the reviewer).
- `node .scratch/2026-12-09-006-r2/keeper-spawn.mjs <log>` (spawns the keeper exactly as `ensureIconKeeper` does: `detached: true, windowsHide: true`, stderr to a file) → the child exits with code 0 at once, nothing on stderr. With `detached: false` it stays alive while the parent runs, but was gone 2 s after the parent exited.
Findings:
- **R2-A** [bug] The keeper never runs when the server starts it: a detached (`DETACHED_PROCESS`, no console) pwsh exits 0 immediately. Find the cause and fix it so the keeper (a) starts from the server and (b) keeps running after the server exits or restarts while the window stays open. Prove both with a node spawn probe like the one above: keeper alive 5 s after spawn, and still alive 5 s after the spawning node process exited (against a fixture hidden window or the nonexistent-profile 30 s path). No visible Ego window.
- **R2-B** [bug] A restarted server has no record of a keeper started by its previous run, so it starts a second; two keepers would keep swapping the window's icons every second. Make the keeper single-instance per profile (a named mutex derived from the profile path; a second instance exits 0 at once) and cover it in the probe.

### R3 — 2026-12-09
Verdict: pass
Reviewed: 5918aa7..a6474ef
Checks run:
- Diff read by the reviewer: `-Launch` starts the keeper as its own hidden pwsh; named mutex per normalized profile path (R2-A, R2-B).
- Visible check (run by the reviewer): before the fix the window's icons differed from the ICO frames in 1020/1024 (32 px) and 250/256 (16 px) pixels (Ego's upscaled favicon). `dfd stop`, window closed, Start shortcut → one keeper (plus its launcher); `WM_GETICON` big and small matched the ICO's 32 and 16 px frames in every pixel. After `dfd stop` the keeper survived and the icons stayed exact; after a restart through the shortcut there was still exactly one keeper and the icons stayed exact. No console window appeared.
- `dfd show <session scratchpad>/p6-scratch-check --no-window` → `/api/passes` lists it as project `Scratchpad`, no subject (run by the reviewer).
Findings: none.
