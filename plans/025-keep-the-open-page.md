# P25 — Keep the open page while the viewer is in front

Status: done
Base: aafa92c
Created: 2026-12-25 · Approved: 2026-12-25

> Requested directly by the owner and implemented by the planner.

## Goal
An agent never pulls the viewer to another page while someone is looking at it. Owner: "Add a small feature in dfd where ur viewing page is never redirected to a SEPARATE PAGE (an update in place is allowed) when the dfd is in foreground. In background, it's allowed."

## Decisions
- D1 In front means Windows reports the DFDesigner window as the foreground window, or the page has focus. Focus alone is not enough: a real window that was activated but not clicked reported no focus. The server already asks Windows for the taskbar glow, so a show now waits for that answer.
- D2 In front with a pass open: another pass is only marked `New` in the sidebar, until it is opened. The mark lasts for the session. (planner)
- D3 The same pass, or another item in it, refreshes the current page in place. It does not move to the other item.
- D4 In the background, or with no pass open, the viewer switches as before.
- D5 A new window still opens the pass that launched it: a show in the first 2 seconds after loading always opens. (planner)
- D6 A marked pass never opens by itself when the window later goes to the background. (planner)

## Execution notes
- `node --test tests/index.js` → 62 of 62 pass.
- Real DFShell window, isolated ports, data and app ID: in front before and after the show → page stays on "First board" and "Second board" is marked `New`; the same pass shown again → stays; minimised → switches to "Third board"; a new window opens the pass that launched it.
- The first version used page focus only and failed this check: an activated but unclicked window reported no focus.
- Headless: the board frame is not reloaded by a marked show, several marks can wait, they survive a sidebar redraw, and opening a pass clears its own mark only.
- Cost: a show in an open window now waits about a second for Windows' answer before the page changes. The `dfd show` command takes as long as before.
- Not covered by an automated test: the server side in `src/window.mjs`, which needs a real window.

Accepted by the owner, 2026-12-25.
