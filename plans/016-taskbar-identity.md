# P16 — DFDesigner gets its own taskbar group; the icon keeper exits with its window

Status: done
Renumbered: written as plan 015, but plan 015 was taken by "Sidebar type, project colours by command, packaged skill". This plan is P16 from 2026-12-12. Its step commits `0819a01`, `7629811`, `cc58c48` and `83236d9` say "P15-S1…S4" and belong to this plan, not the sidebar P15.
Base: aca10e4 (the uncommitted P14 plan edits belong to another session; leave them alone)
Created: 2026-12-12 · Approved: 2026-12-12 (owner: go)

> **Executor:** Read this whole file and `AGENTS.md` first. The Decisions are settled, so don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups only under Execution notes. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal

DFDesigner's window shows as its own taskbar button, with its icon and name, separate from DFStation and Ego, even though the two apps share DFDesigner's Ego profile. Pinning the button and clicking the pin reopens DFDesigner. DFDesigner's icon keeper also stops when its own window is gone, instead of waiting for the shared `ego.exe` to exit.

## Context
- **Shared profile.** Since 2026-12-12 the owner's DFS apps share one Ego profile (`D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile`), so no new first-run wizard appears. The new DFStation app (`D:\2. Library\DFtawave\Station`, its plan P5) opens its window in the same `ego.exe` and is found by its "DFStation" title.
- **Taskbar grouping (DFtawave P5 review R1-A).** Windows groups both apps' windows under one "ego (lite)" taskbar group, because Chromium gives every window of a profile the same AppUserModelID (AUMID).
- **Window AUMID.** A helper can set a window-level AUMID on another process's window through the documented `SHGetPropertyStoreForWindow` → `IPropertyStore::SetValue(PKEY_AppUserModel_ID)`. The open-source tool xixka/taskbar-grouping does this. Microsoft's sample `AppUserModelIDWindowProperty.cpp` says to set `RelaunchCommand`, `RelaunchDisplayNameResource` and `RelaunchIconResource` before the ID.
- **Icon keeper lingering (DFtawave P5 review R1-C).** In `src/icon-keeper.ps1` `Keep-WindowIcons`, once the DFDesigner window is gone but the Ego process still runs, which is the case while DFStation is open, `$absentSince` is never set. The keeper then polls forever.
- **Relevant code.** `src/icon-keeper.ps1` sets `WM_SETICON` through the `DfdWindowIcons` class and finds the window through `window-lookup.ps1` (`DfdWindow.Find`, title prefix "DFDesigner"). `src/ego.mjs` (`ensureIconKeeper`) spawns the keeper. `scripts/install-shortcut.ps1` writes `DFDesigner.lnk` without an AUMID.
- **Mirror plan.** DFStation makes the mirror change in its own plan, DFtawave P6 (AUMID `DFS.DFStation`). The two plans don't depend on each other.

## Decisions
- Q1 The AUMID is **`DFS.DFDesigner`**.
- Q2 The keeper sets the window properties once per window handle when it first finds the DFDesigner window, in this order:
  1. `PKEY_AppUserModel_RelaunchCommand`: the shortcut's command line, `"C:\Windows\System32\conhost.exe" --headless "<node>" "<repo>\bin\dfd.mjs" open`.
  2. `PKEY_AppUserModel_RelaunchDisplayNameResource`: `DFDesigner`.
  3. `PKEY_AppUserModel_RelaunchIconResource`: `<repo>\assets\icon\dfdesigner.ico,0`.
  4. `PKEY_AppUserModel_ID`: `DFS.DFDesigner`.

  Each `SetValue` is followed by `Commit()`.
- Q3 Re-apply: on each 1 s tick, read the ID back. If it has changed, set all four again. Never clear them.
- Q4 Implementation: inline C# in the existing `Add-Type`. It needs `SHGetPropertyStoreForWindow`, a minimal `IPropertyStore` interface, the `PROPERTYKEY` format ID `9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3` (PID 5 = ID, 2 = RelaunchCommand, 4 = RelaunchDisplayNameResource, 3 = RelaunchIconResource), and `InitPropVariantFromString` and `PropVariantClear`. A failure is logged once and never stops the icon refresh.
- Q5 Paths: `ego.mjs` passes the node path and the repo root to the keeper as parameters, the same values `install-shortcut.ps1` uses. Nothing is hard-coded twice.
- Q6 Shortcut: `install-shortcut.ps1` also writes `System.AppUserModel.ID = DFS.DFDesigner` on `DFDesigner.lnk`. The executor re-runs it once.
- Q7 Keeper exit (R1-C): track the absence of the **DFDesigner window**, not the Ego process. Once the keeper has found the window at least once, it exits after no "DFDesigner" window has been seen for 10 s, even while `ego.exe` keeps running. The existing 30 s startup wait stays.
- Q8 Don't touch DFStation, its windows, the shared profile's settings or `ego.exe`. Don't use injection, shell patching or registry edits.

## Steps
- [x] S1 Keeper exit on window absence (Q7). Check: open DFDesigner with another app window open in the same profile (for example DFStation, or a test `--app=about:blank` window titled differently). Close DFDesigner, and its keeper `pwsh` exits within about 12 s while `ego.exe` stays.
- [x] S2 AUMID and relaunch properties in the keeper (Q2–Q5). Check: `PKEY_AppUserModel_ID` reads back `DFS.DFDesigner`. A taskbar screenshot (`Graphics.CopyFromScreen` of the taskbar strip) under `.scratch/YYYY-MM-DD-015-taskbar/` shows DFDesigner as its own button.
- [x] S3 Shortcut AUMID (Q6) and re-run the installer. Check: the `.lnk` property store reads `DFS.DFDesigner`.
- [x] S4 Pin test: pin, close, click the pin, and DFDesigner opens. Unpin afterwards unless the owner keeps it. Check: screenshots.

## Acceptance checks
- [x] With DFDesigner and DFStation open, the taskbar shows two separate buttons with their own icons, and neither is "ego (lite)". If DFStation's P6 isn't done yet, DFDesigner alone is separated from the Ego group.
- [x] The window and shortcut AUMIDs are both `DFS.DFDesigner`.
- [x] A pinned DFDesigner button relaunches DFDesigner.
- [x] Closing DFDesigner while another app holds `ego.exe` ends its keeper within about 12 s.
- [x] `dfd show` and `dfd open` behave as before (smallest relevant tests per AGENTS.md).

## Out of scope
- DFStation's own change (DFtawave P6), jump lists and auto-start.

## Execution notes

Baseline: `79fde0d`, 2026-12-12. `node --test tests/ego.test.mjs` passed 2/2. The DFDesigner and P15 fixture companion windows shared Ego PID 35300. After closing DFDesigner, its keeper PID 24084 was still alive after 13 s while the companion held Ego open. Stopped that stale DFDesigner keeper to free its mutex for S1. The default Start-menu shortcut was absent. The pre-existing changes to P14 and `plans/README.md` are another session's work. There was no runtime code drift from `aca10e4`.

- S1 (`0819a01`). `node bin/dfd.mjs open` restarted the server and opened DFDesigner. WM_CLOSE removed its window and the new keeper PID 14420 exited in 11.11 s while the companion remained in Ego PID 35300. `node --test tests/ego.test.mjs` passed 2/2.
- S2 (`7629811`). `node bin/dfd.mjs open` restarted the server. The window property-store probe returned `DFS.DFDesigner`, the quoted conhost/node/CLI relaunch command, `DFDesigner`, and `dfdesigner.ico,0`. After the probe changed only the ID to `DFS.P15Probe`, all four values matched the original readout again within 2 s. Taskbar UI Automation listed separate `DFS.DFDesigner` and `DFS.DFStation` buttons and the secondary-monitor screenshot shows both icons. `node --test tests/ego.test.mjs` passed 2/2. `InitPropVariantFromString` is inline in the Windows SDK, so the shared interop code implements its string allocation using COM memory and calls `PropVariantClear`.
- S3 (`cc58c48`). Ran `scripts/install-shortcut.ps1` for a scratch link and for the actual Start-menu link. Explorer's property store returned `DFS.DFDesigner` for both. Both links retained the conhost target, node/CLI arguments, repository working directory, and `dfdesigner.ico,0`.
- S4. Used the DFDesigner taskbar context menu to pin the running window, sent WM_CLOSE to its HWND, and clicked the remaining pin. The new window HWND 2295176 read back `DFS.DFDesigner` in the same Ego process (PID 35300). The keeper for the closed window (PID 15204) exited in 11.91 s while the fixture companion held Ego open. Unpinned DFDesigner and verified the taskbar returned to its original seven pinned links.

Final acceptance ran with the completed taskbar code (`cc58c48`) on shared checkout HEAD `e977120`.
- Grouping. Taskbar UI Automation enumerated `DFS.DFDesigner` and `DFS.DFStation` as separate named buttons. The secondary-monitor taskbar screenshot records their distinct icons while both were running.
- Identity. `property-probe.ps1` read `DFS.DFDesigner` on the relaunched HWND and Explorer's `ExtendedProperty('System.AppUserModel.ID')` returned the same value on the installed Start-menu link.
- Relaunch and keeper exit. `check-pin.ps1` recorded the closed pin, new HWND, and 11.91 s keeper exit with the fixture still open. The fixture companion was closed after the checks.
- CLI. `node --test tests/ego.test.mjs` passed 2/2. `node bin/dfd.mjs open` reused HWND 2295176, and a scratch copy of `node bin/dfd.mjs show <fixture>/board.html --project 'P15 Fixture' --title 'P15 show' --no-window` returned pass ID `8ed65ac3d59a`, verified in the fixture registry. Fixture server PID 9076 held both loopback ports (47970 and 47971) before registration and stopped via `dfd stop`. `git diff --check` passed for the plan's changes.

Evidence: `.scratch/2026-12-12-015-taskbar/` contains `separate-taskbar.png`, `pinned-running.png`, `pinned-closed.png`, `pinned-relaunched.png`, and `unpinned.png`. The captures use the secondary monitor's unobstructed taskbar.

Follow-ups: Reconcile the two P15 entries with the coordinator before editing `plans/README.md`. The dispatch reserves that file for the sidebar session. Update the taskbar-grouping description in `SPEC.md` separately.

Blocked: None.

Summary: The keeper applies and checks a window-level identity and exits when DFDesigner has been absent for 10 s. The Start-menu installer applies the matching shortcut identity. The Windows taskbar checks verified separate icons, pin relaunch, and pin cleanup.

### Response to R1

- R1-A [should] fixed in `12e075d` on 2026-12-12. `SPEC.md` now describes the shared Ego profile, title-based window lookup, the `DFS.DFDesigner` identity on the window and Start menu shortcut, and relaunch from the taskbar pin. `git diff --check -- SPEC.md` passed, and `git show --numstat 12e075d -- SPEC.md` confirmed the edit replaced only the three requested lines. The owner had already accepted P16.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: 79fde0d..83236d9. Only this plan's commits: `0819a01`, `7629811`, `cc58c48`, `83236d9`. The interleaved `90c78b1`, `e977120` and `3b062cd` belong to the sidebar P15.
Checks run:
- `git show 0819a01` read by the reviewer: the keeper now resets `$absentSince` only while its own window is found. It exits 10 s after the window is gone, whatever happens to `ego.exe`. The 30 s startup wait is unchanged (Q7).
- Diff read by the reviewer for `7629811` and `cc58c48`:
  - `shell-identity.ps1` holds the shared interop: the property keys, `VT_LPWSTR` through CoTaskMem, `PropVariantClear` and `Commit`.
  - The keeper sets the relaunch values before the ID and re-applies them when the ID changes (Q2, Q3).
  - `ego.mjs` passes the node path and repo root (Q5).
  - The installer writes `System.AppUserModel.ID` (Q6).
  - No injection and no registry edits (Q8).
- Taskbar inspected by the reviewer, from DFtawave P6's capture `acceptance-groups.png`: separate orange DFDesigner and lime DFStation buttons.
- Accepted from Execution notes at `cc58c48`/`83236d9`:
  - `node --test tests/ego.test.mjs` 2/2.
  - The property probe reads `DFS.DFDesigner` and restores it within 2 s after a forced change.
  - UI Automation shows separate groups.
  - The Start menu link reads `DFS.DFDesigner`.
  - A pin relaunch, unpinned afterwards back to the original 7 pins.
  - The keeper exits in 11.1–11.9 s while another app holds Ego.
  - `dfd open` reuses the window, and a fixture `dfd show` registered.
Findings:
- **R1-A** [should] `SPEC.md` still describes the old shared Ego taskbar grouping. Update it to say DFDesigner has its own taskbar identity `DFS.DFDesigner` and shares its Ego profile with other DFS apps.
- **R1-B** [note] The step commits say "P15-S…", which collides with the sidebar P15. They are kept as history, and the mapping is recorded above.
- **R1-C** [note] Shared pattern with DFtawave P6. A `standards/patterns.md` row is suggested in DFtawave P6 R1-C.

Owner, 2026-12-12: "accept p6 p16 fix p16 r1-A". P16 accepted. The R1-A fix was sent to the executor as a follow-up.
