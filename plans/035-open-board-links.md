# P35 — Open a board in DFDesigner from an Orca link

Status: done
Base: 62df891
Created: 2026-12-29 · Approved: 2026-12-29

> **Executor** — Read `dfs-execute-plan`, `AGENTS.md` and this whole file. Follow the approved Decisions. On the `plan/035-open-board-links` branch set the plan and index to `in progress` at the start. Work the Steps in order, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set the plan and index to `review` when every step is done and checked.

## Goal

Clicking a board name in an Orca reply should bring the native viewer forward on that exact board. Sending a design, rendering a chat preview or merely refreshing a link must leave a selected board alone.

## Context

- Two different projects can both have D5. The title on a card can change. The viewer uses a registry ID and optional item in `src/ui/dom.js` and `src/ui/app.js`. A link to the existing hash route alone opens another browser viewer.
- In this installation of Orca 1.4.326, native chat file links use the editor or configured browser. The shell route depends on the destination and modifier. Windows file associations cannot guarantee a plain click. HTTP links can open a browser tab.
- `bin/dfd.mjs` (313 lines at Base) registers through `POST /api/show`. Its stdout is a machine-readable ID. Folder and single-file calls already distinguish the item. The sidebar description and diagnostics go to stderr. Scripts must keep working with the same stdout.
- `src/server.mjs` (608 lines) checks the exact loopback Host and API Origin. `requestWindow` has two callers. Show sends a passive event. `POST /api/open` requests focus without a target. Neither is an explicit selection request. The server stays up when the window closes.
- `src/window.mjs` (132 lines) coalesces focus and queues passive shows. `src/events.mjs` (42 lines) skips stale versions and distinguishes viewer streams. `src/dfshell.mjs` (84 lines) can start at `#/select`. Reuse the focus route in `src/activate-window.ps1`. It restores a minimised window and falls back to a taskbar flash if Windows declines activation.
- `src/ui/incoming.js` (5 lines) and `src/ui/app.js` (478 lines) keep a selected board when a different pass arrives. See SPEC under viewer behaviour. Preserve all passive arrival tests. At Base there are 16 references in tests to the show event, incoming policy, window manifest and viewer window factory.
- A disposable loopback probe with Ego distinguished a user click from a simple preview fetch, iframe and background fetch. Direct browser navigation also sent the user header. Treat that header as just one signal. See `.scratch/2026-12-29-open-board/intent.log`.

## Decisions

- Q1 Board history was settled separately in `62df891`. Every available registered board belongs in history. Missing or empty folders remain searchable. A link must work after dismissal, renaming and project folding.
- Q2 Use a local web link to select the exact board and bring DFDesigner forward, including when its window is closed and its server is running (owner choice in chat). A stopped server requires reopening DFD from Start before retrying. No Windows registration.
- Address a registered pass by its 12 lowercase hex ID and optional exact, URL-encoded top-level item. Use the configured viewer origin and port. A folder link opens its normal view. A file link opens that item. Show the current contents. Never guess a target from the tag or title. Use a visible, localized error for unknown boards, unavailable folders or missing items. Keep the current selection on failure.
- Generate a dedicated link, separate from both viewer and board origins' content routes. Emit the link on stderr after successful `dfd show`, including `--no-window`, with exactly the original ID on stdout. Provide `dfd link <id>` for an already registered pass without showing it again. The printed address contains no absolute paths. Report unsupported older servers without printing a broken link or changing existing show success.
- A top-level link page may hand off once on a fresh, visible, focused, user-initiated navigation. Only a same-origin activation POST may actually request selection. Plain GET/HEAD, unfurls, prefetch, prerender, embedded loads, reload, history restoration and background tabs must never activate. If intent is unclear, wait for a deliberate **Open in DFDesigner** click. Never queue automatic activation on later focus. A failed handoff offers a retry. Leave a short status in the browser, without closing a pre-existing tab.
- An explicit handoff selects the target even with another board open, resets an obstructing search, and uses the normal board route and its read behaviour. The same target already open keeps its scroll and selections. A click is navigation, never a new show, version or stamp. Preserve pins, dismissals, timestamps, picks and file contents. A later passive arrival cannot take priority. Expire unfulfilled explicit requests on timeout or failure. The latest valid explicit click wins.

## Constraints

- Serve only on the configured 127.0.0.1 viewer port. Retain Host, Origin and viewer-only stream checks. Exclude foreign origins, embedded board requests and arbitrary navigation, files, commands and paths. Validate the target against the registry and actual item list before dispatch. Use non-cacheable, non-frameable handoff responses and keep untrusted labels out of HTML interpolation.
- No Orca changes, new dependency, configuration migration, DFShell binary update, external service or release. Respect the other session's edits to `skills/dfdesigner/SKILL.md`. Inspect the current file before S4. Never undo their option-list rules.
- Use `dfs-localization` for S2 and S4, covering English and Chinese handoff messages and documentation. Use `ego-browser` for isolated CDP checks. Use `dfdesigner` to verify agent instructions and hand the visual evidence to MAIN. Follow AGENTS.md for fixture ports, profiles and native foreground checks.

## Steps

- [x] S1 Define and test link formatting, parsing and validation. Cover duplicate tags, renamed labels, encoded Unicode, spaces, punctuation, bad IDs and nonmembers with synthetic entries.
- [x] S2 Add an inert handoff document and explicit activation POST in a small module. Verify trusted click behaviour, errors, retries and denied automatic activations against a fake window. No executable handoff through the board server.
- [x] S3 Route explicit intent separately from passive shows to the native window and viewer. Check cold launch with the server still running, a different selected pass, the same pass, the same folder with another file, concurrent passive arrivals, reconnection and failed launch. Do not replay old clicks after timeout.
- [x] S4 Expose the CLI link, document it in SPEC, both READMEs and both guides, and teach the repository DFDesigner skill to use the exact linked sidebar name and tag in owner replies. Preserve options in chat and existing picks handling. Verify stdout and a real clickable handoff.

## Acceptance checks

- [x] Through the DFDesign test limiter run `node --test tests/incoming.test.mjs tests/events.test.mjs tests/dfshell.test.mjs tests/registry.test.mjs tests/guide.test.mjs tests/i18n.test.mjs tests/board-links.test.mjs`. Existing passive and new explicit cases all pass.
- [x] In an isolated fixture, verify both port owners before registering two synthetic boards with the same tag. The printed ID remains the only stdout from show. The links differ and still resolve after a rename. Running link alone does not change the registry, create a version or open a window.
- [x] Exercise Chromium and the native viewer with a unique app ID. A deliberate link opens the right pass and item and restores the viewer to the foreground. Check the actual foreground handle. Discard interrupted trials. Repeating the link to an open target preserves the document and scroll. A normal show during or after the click never changes that selection. With no native window, a click opens the intended target first.
- [x] Preview requests, reload, stale or foreign input, iframe, invalid item, duplicate parameters, missing folder and a failed launch leave the current selection alone. A failed click cannot wake later and redirect a new session. Preserve the older server and stopped-server behaviour in Decisions.
- [x] Check the launch page and retry text in both languages and themes against DFDesign's DFDesigner app theme. Capture under `.scratch/YYYY-MM-DD-035-open-board-links/`. Test the Orca path without modifying the owner's settings or sending messages. If real chat activation requires the owner's click, report it separately from simulated checks.

## Out of scope

Windows protocol or file handlers, links to temporary imports, archiving content, public links, editing another project, changing implicit navigation and publishing a release.

## Execution notes

Baseline: 70430b2, 2026-12-29. Clean main, ready at approval, no other active plan. Since 62df891 only the option-list skill update (4110943) and this plan and index changed. The six existing acceptance test files passed 21/21 under run-check (Node 24.18.0).

- S1: 08e8453, `node --test tests/board-links.test.mjs` passed 3/3. Exact registry IDs and current top-level items survived a rename and disambiguated two D5s. Invalid encodings, paths, duplicates, missing items and unavailable folders failed without writes.
- S2: a4e56ab, link and i18n tests passed 7/7. Isolated Ego with a fake window passed launch, retry, negative and background checks (see Final checks). A separate foreground tab in headless Ego did not hide the first window, so the background trial used a tab created with `background: true`.
- S3: e1593c9, link, events, incoming and DFShell tests passed 19/19, including delayed focus, stale streams, failed launch and timeout. Real DFShell on a non-input Windows desktop opened the exact item first, restored it after minimizing, preserved the loaded frame and 610 px scroll, switched files and ignored later shows. Windows returned foreground handle 0 there, exercising the existing taskbar fallback only.
- S4: 70f960d, guide, i18n and link tests passed 14/14. Only the two-line addition before “Give every choice in chat too” differs from the 4110943 skill. Printed addresses worked in isolated Chromium and DFShell (below).

### Final checks

All servers and browsers ran under DFDesign's `run-check.py --root .`. Profiles, disposable code and fixture data were under `DFS_TEST_TEMP`. The runner warned about the existing 2.5 GB scratch directory. No cleanup was performed.

- 70f960d · `node --test tests/incoming.test.mjs tests/events.test.mjs tests/dfshell.test.mjs tests/registry.test.mjs tests/guide.test.mjs tests/i18n.test.mjs tests/board-links.test.mjs` passed 32/32 with no skips. Includes passive policy, stale streams, receipt order, focus during attention, supersession, failures and expiry. See `tests.log`.
- 70f960d · `desktop.py native.mjs full` verified PID 27864 on 54723 and 54724 before showing two D5 passes. Both normal and no-window shows printed just the ID on stdout. File and folder links differed. The renamed pass kept its ID. `dfd link` returned its renamed sidebar label and folder URL with no registry, version or window change. Unknown ID failed. See `native.log`.
- 70f960d · Ego clicked the printed file URL and opened the renamed second HTML file first in DFShell (unique ID `DFS.DFDesigner.P3510720`, HWND 15799934). Minimize and reopen restored that window and cleared search, with the same iframe, load ID and 610 px scroll. Switching between the grid, both files and the other pass worked with the project folded and card dismissed. Concurrent and subsequent passive shows kept the clicked file. Checked pins, dismissal, shown times, board contents and saved picks. No foreground claim from this non-input desktop (HWND 0 in front). See `native.log`.
- 70f960d · `node compat.mjs` checked both fixture port owners, the server from 70430b2 (show succeeded without a link, link reported incompatibility), a stopped server (stayed stopped), bad Host (403), a missing DFShell executable (503) and a fresh viewer stream (no replay or registry change). `native.mjs` also confirmed board-port refusal, foreign Origin, missing folder or item, bad or unknown ID and duplicate parameters all left selection alone. See `compat.log` and `native.log`.
- 70f960d · `node handoff.mjs` ran isolated headless Ego against a fake window. One trusted anchor and four failure/retry pairs made nine requests. An iframe, preview fetch, reload, synthetic click, back navigation and background tab brought forward made none. Checked English and Chinese launch and retry captures in both themes and the narrow error state. `node intent.mjs` additionally simulated 11 timing and document states including prerender. See `handoff.log` and `intent.log`.
- 70f960d · Orca 1.4.326 handoff simulated by a clickable sidebar label in Ego and direct browser navigation to the emitted URL. No Orca settings or owner chat messages changed. An actual click in the owner's Orca chat remains separate.
- 70f960d · `node foreground.mjs 240` skipped the input-desktop trial after four minutes of activity. The 90-second idle guard never permitted a launch. No owner window was taken over. See `foreground.log`.

### Evidence

Under `.scratch/2026-12-29-035-open-board-links/`: the logs named above, `en-dark-launch.png`, `en-dark-retry.png`, `en-light-launch.png`, `en-light-retry.png`, `zh-CN-dark-launch.png`, `zh-CN-dark-retry.png`, `zh-CN-light-launch.png`, `zh-CN-light-retry.png`, `missing-narrow.png` and `success.png`.

**Follow-ups**: MAIN can check the foreground handle during review on an idle input desktop. From the DFDesigner checkout, run the guarded fixture with the limiter:

```powershell
py -3.12 -I "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/scripts/run-check.py" --root . -- node .scratch/2026-12-29-035-open-board-links/foreground.mjs 240
```

Keep `handles.ps1` beside the script. It checks the unique app ID and actual foreground handle, and discards interrupted trials. Separately, the owner can click a linked board name in Orca. Browser simulations did not exercise the real Orca chat click.

**Proposed AGENTS.md rules**: None.

**Blocked**: No implementation blocker. MAIN approved review with the foreground check left open. The non-input desktop reported no foreground HWND, and activity interrupted the wait for an idle interval on the input desktop.

**Summary**: The CLI supplies a local link with an ID and optional filename. Only an explicit activation can select a target. DFShell requests focus and the current native stream acknowledges navigation before queued passive arrivals resume. Review the intent checks and the timeout and reconnect handling first. No build step, deployment, shared runtime changes or release.

## Review

### R1 — 2026-12-29
Verdict: pass
Reviewed: 62df891..68d1aa6

Checks run:
- Reviewer inspected the four steps, both CLI consumers of the link formatter, the native selection and acknowledgement path, and the distinction between explicit navigation and passive shows. `git diff --check 62df891..68d1aa6` passed. The two lines in the skill preserve the chat option rules from 4110943.
- Accepted the seven-file test command at 70f960d from Final checks, 32/32 passed. Accepted its `native.mjs`, `compat.mjs`, `intent.mjs` and `handoff.mjs` results for CLI output, exact file selection, the 610 px scroll position, passive arrivals, retries, failed launches, older servers and preview behaviour. Only the plan and index changed in 68d1aa6.
- Reviewer ran `git merge-tree --write-tree main 68d1aa6` against 84496ea. The clean projected tree effa99f passed the seven-file command plus `tests/sidebar.test.mjs`, `tests/sidebar-search.test.mjs` and `tests/share.test.mjs` under the limiter, 45/45 with no skips. See `.scratch/2026-12-29-age-and-feedback/combined-tests.log`.
- Reviewer ran `node foreground-final.mjs 20` under the limiter at 68d1aa6 with explicit permission on the input desktop. Both ports belonged to the sample server. A direct activation POST launched DFShell with HWND 12654310 in front. With that window minimised, a separate sample window held foreground HWND 14095064. The second POST restored the original DFShell HWND to the foreground. Closing the samples returned focus to HWND 1968778. Last input stayed unchanged. Earlier interrupted or inconclusive trials were discarded. See `.scratch/2026-12-29-035-open-board-links/foreground-final.log`.
- Reviewer inspected the ten launch, retry, success and missing-file captures. The DFDesigner icon, message and action share their left edge. Both themes use the viewer accent. Retry wraps in English and the narrow Chinese message fits. The review sheet is `.scratch/2026-12-29-p35-review/sheet.html`.

Findings:
- None. The real Orca chat click remains an owner check. A trusted browser click and native foreground activation were verified separately. Acceptance and publication remain separate decisions.

### Acceptance — 2026-12-29

The owner requested Ctrl+W for the active card before acceptance. It landed separately on main in `dad620d`, after the card age and Copy board changes. The projected tree `1ad0207` combining that commit and `c59fc51` passed all 53 targeted tests, including the previous review set and `tests/pass.test.mjs`. In a separate DFShell window the reviewer opened a dismissed board by link, showed it again, opened it by link and dismissed its card with Ctrl+W. The same board stayed open when another pass arrived. See `.scratch/2026-12-29-dismiss-key/{node-combined,combined-native}.log`.

The owner accepted R1 and requested a development refresh. Publication remains separate.
