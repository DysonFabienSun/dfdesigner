# P19 — `dfd show` glows on the taskbar instead of taking focus
<!-- File plans/019-show-glows-in-background.md; ID P19 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: done
Base: 71ea727
Created: 2026-12-12 · Approved: 2026-12-12 (owner: go)

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
When an agent shows a pass while DFDesigner is open in the background, DFDesigner switches to the pass quietly and its taskbar button glows until the owner opens it. It never jumps in front of what the owner is doing. Opening DFDesigner on purpose (Start menu, `dfd open`) still brings it to the front.

## Context
- `src/activate-window.ps1`:
  - `DfdActivation.Activate` restores a minimised window (`ShowWindow(SW_RESTORE)`), then forces it to the front (`AttachThreadInput` + `SetForegroundWindow` + `BringWindowToTop`).
  - It flashes the taskbar (`FlashWindowEx`, `FLASHW_ALL | FLASHW_TIMERNOFG`) only when Windows refuses the focus change.
  - It returns `foreground` or `taskbar flash requested`, and finds the window with `window-lookup.ps1`.
- `src/ego.mjs` `activateEgo()` spawns that script with `-Profile`.
- `src/server.mjs`, the three `activateEgo()` call sites:
  - `showWindow(show)` when the viewer is connected. This is reached from `POST /api/show` (unless `noWindow`) and from `POST /api/open` (`showWindow()` with no show).
  - `GET /api/events` when a pending `launchTimer` is cancelled because a viewer reconnected.
- When no viewer is connected, `showWindow` launches a new Ego window after `WINDOW_RECONNECT_MS`. A new window appears in front, which is expected.
- `src/ui/app.js` handles the `show` SSE event by routing to the pass; it never calls `window.focus()`.
- Spec: `SPEC.md` line 17 (`dfd open` opens or focuses the viewer). `skills/dfdesigner/SKILL.md` lines 15–16 say `dfd show` opens or focuses.
- Owner request (2026-12-12): "if DFDesigner receives updates, do not just pop it out. Go thru the windows notifications system and make it glow instead, just stay in the background unless it was already in the foreground in the first place."

## Decisions
- Q1 Meaning of "glow": the taskbar attention flash (`FlashWindowEx`). (planner) It is how Windows lets an app ask for attention without focus. On Windows 11 the button pulses, then stays highlighted until the window is activated. No toast notification.
- Q2 `dfd show` with a connected viewer: activation mode `attention`.
  - If the DFDesigner window is already the foreground window, do nothing ("foreground").
  - Otherwise call `FlashWindowEx` with `FLASHW_TRAY | FLASHW_TIMERNOFG` (flags `2 | 12`, count 0, timeout 0) and return `taskbar flash requested`.
  - Never `ShowWindow`, `SetForegroundWindow`, `BringWindowToTop` or `AttachThreadInput` in this mode. A minimised window stays minimised.
  - The viewer still switches to the shown pass through the `show` event, as today. (owner)
- Q3 `dfd open` and the Start menu shortcut: activation mode `focus`, which is today's behaviour unchanged (restore, force foreground, flash only if refused). (owner: "unless it was already in the foreground", applied to agent shows; opening the app is the owner's own action)
- Q4 No window yet: `dfd show` launches a new window as today. (owner: a) There is nothing to glow yet.
- Q5 Reconnect path: when `GET /api/events` cancels a pending `launchTimer`, activate with the mode of the pending requests: `focus` if any pending request since the timer started was an open, else `attention`. (planner) An agent's show during a server restart must not steal focus either.
- Q6 Plumbing:
  - `activate-window.ps1` gains `[ValidateSet('focus','attention')] [string] $Mode = 'focus'`, and `DfdActivation` gains `Attention(IntPtr)` next to `Activate`.
  - `activateEgo(mode = 'focus')` passes `-Mode`.
  - `showWindow(show, { focus = false } = {})`: `/api/show` calls it without focus, `/api/open` with `{ focus: true }`.
  - The pending-mode flag for Q5 is a module variable reset when the timer fires or is cancelled.
  - The script still prints `Window activation: <result>`.

## Constraints
- Window lookup, the Ego profile, launch arguments, the icon keeper and the AppUserModelID are unchanged.
- `--no-window` is unchanged (no activation at all).
- No new dependencies; stay with the existing PowerShell + inline C# helper.

## Steps
- [x] S1 Helper. Add `-Mode` and `DfdActivation.Attention` (Q2, Q6) to `src/activate-window.ps1`. Add `activateEgo(mode)` to `src/ego.mjs` and a unit test in `tests/ego.test.mjs` that the spawned arguments include `-Mode attention` / `-Mode focus` (inject or stub `spawn` the way existing ego tests do, or export an args builder like `egoLaunchArgs`).
  - check: `node --test tests/ego.test.mjs` passes; `pwsh -NoProfile -File src/activate-window.ps1 -Profile <x> -Mode bogus` fails parameter validation.
- [x] S2 Server. Thread the mode through `showWindow`, `/api/show`, `/api/open` and the reconnect path (Q2–Q5).
  - check: with a fixture server whose viewer is connected (headless is fine), stub or log `activateEgo` calls: `dfd show` → `attention`, `dfd open` → `focus`.
- [x] S3 Docs.
  - `SPEC.md` → Window: "`dfd show` switches an open viewer to the pass without taking focus; if the window is not in front, its taskbar button flashes until it is opened. `dfd open` and the Start menu shortcut bring it to the front."
  - `skills/dfdesigner/SKILL.md` line 15: `dfd show` opens the pass and makes the taskbar button glow if the window is in the background. Line 16: `dfd open` opens or focuses the viewer.
  - check: `rg -n "focus" SPEC.md skills/dfdesigner/SKILL.md` reads consistently.

## Acceptance checks
- [x] `node --test tests/ego.test.mjs` → pass.
- [ ] Reviewer, on the owner's real viewer (visible window check, DFDesigner window profile). Four cases:
  - DFDesigner behind another window: `dfd show <pass>` → the window stays behind, its taskbar button flashes and then stays highlighted, and opening it shows that pass.
  - DFDesigner minimised: same, and it stays minimised.
  - DFDesigner already in front: `dfd show` switches the pass with no flash.
  - DFDesigner behind: `dfd open` brings it to the front.
- [x] No viewer window: `dfd show <pass>` opens a new window on the pass.
- [x] `dfd show --no-window` → no activation at all; the helper is not spawned.

## Out of scope
- Windows toast notifications, the badge count on the taskbar icon, sounds.
- Changing how a new window launches (start minimised).
- Other DFS apps (DFStation etc.). If they want the same, record it in DFDesign `standards/patterns.md` after acceptance.

## Execution notes

Baseline: `be8f454`, 2026-12-12. Clean worktree. `node --test tests/ego.test.mjs` → 2 passed. The stubbed fixture CLI probe (`probe.mjs --baseline`) delivered show events, launched Ego on the pass with no viewer, and spawned no activation or launch for `--no-window`. Connected show/open and each reconnect all used implicit focus, so show-only requests did not meet Q2 or Q5. P18 landed after the declared base `71ea727`; the activation paths still matched P19's assumptions.

- S1: `c0c7c88`. `node --test tests/ego.test.mjs` → 3 passed. `pwsh -NoProfile -File src/activate-window.ps1 -Profile <scratch> -Mode bogus` exited 1 with `Cannot validate argument on parameter 'Mode'`. Compiled the isolated `Add-Type` block successfully without running window lookup or activation.
- S2: `fcc5615`. `node .scratch/2026-12-12-019-show-attention/probe.mjs` → connected show/open requested attention/focus, and the viewer received the show event. Show-only reconnects requested attention, both mixed orders requested focus, and a later show-only reconnect requested attention after a pending open ran to launch. `node --test tests/events.test.mjs` → 2 passed.
- S3: `85c6ed0`. `rg -n 'focus' SPEC.md skills/dfdesigner/SKILL.md` → 7 matches, with viewer focus described consistently. Search for the two superseded focus phrases → 0 matches.

Acceptance at `85c6ed0`:

- `node --test tests/ego.test.mjs` → 3 passed. `node --test tests/ego.test.mjs tests/events.test.mjs` → 5 passed. The invalid PowerShell mode again exited 1 with a parameter validation error.
- `node .scratch/2026-12-12-019-show-attention/probe.mjs` → 10 passing fixture checks. With no viewer, `dfd show` queued one Ego launch on the requested pass and item, with zero activation calls. Headless Ego opened that launch route and rendered the pass. Connected and disconnected `dfd show --no-window` each made zero launch and activation calls. The connected case also emitted zero show events.
- The four visible-window cases are unchecked for the reviewer. The fixture used ports 14561 and 14563 with scratch data and Ego profile paths. The owner's server and window were left alone.

Evidence: `.scratch/2026-12-12-019-show-attention/` contains `probe.mjs`, `baseline.log`, `s2.log`, `final-fixture.log`, and `final-tests.log`.

Follow-ups: None.

Blocked: None.

Summary: Connected and reconnecting viewers now route to the shown pass and request taskbar attention while in the background. An explicit open still requests focus and takes precedence if it shares a pending reconnect timer with a show. The reviewer should verify the taskbar flash and focus behavior on the visible viewer.

## Review

### R1 — 2026-12-12
Verdict: pass on code; the visible-window cases wait for the owner's confirmation
Reviewed: be8f454..239f65a
Checks run:
- `node --test tests/ego.test.mjs tests/events.test.mjs` → 5/5 pass (run by the reviewer at 239f65a)
- Invalid `-Mode` rejection, the fixture probe (10 checks: connected show/open modes, reconnect priority, no-viewer launch, `--no-window` silent) → accepted from Execution notes at 85c6ed0; only plan-file commits followed
- Diff read against Q2–Q6:
  - `Attention()` returns early when the window is in front, otherwise calls `FlashWindowEx(FLASHW_TRAY | FLASHW_TIMERNOFG)`; no restore, no SetForegroundWindow and no AttachThreadInput in that path;
  - `/api/show` → attention, `/api/open` → focus;
  - `pendingFocus` is OR-ed while a launch timer is pending and reset when it fires, is cancelled or on stop.
- Owner's real viewer, after `dfd open` restarted it on P19 code (reviewer, `server.log`):
  - `dfd open` → `foreground`;
  - `dfd show` with DFDesigner not in front, and with it minimised → `taskbar flash requested` each time;
  - one later `dfd open` → `taskbar flash requested`, meaning Windows refused the focus change. That was focus mode falling back to its flash, as before P19.
- Not verified by the reviewer: window state. The reviewer's shell cannot enumerate the owner's desktop windows (`EnumWindows` sees no visible windows; `Get-Process ego` shows no DFDesigner title), so the minimise and restore helper (`.scratch/2026-12-12-019-review/win.ps1`) could not place the window or read its state.
Findings:
- **R1-A** [note] Acceptance's four visible cases need the owner's eyes: behind → glow and stays behind; minimised → glow and stays minimised; in front → no glow; `dfd open` → comes to front.
- R1-A confirmed by the owner 2026-12-12. After a further `dfd show` with DFDesigner not in front (`server.log`: `taskbar flash requested`), the owner said: "Beautiful." The single jump the owner saw was the reviewer's `dfd open` restart. Accepted: "accept".
