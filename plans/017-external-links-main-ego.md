# P17 — External links open in the owner's main Ego
<!-- File plans/017-external-links-main-ego.md; ID P17. IDs: DFDesign standards/ids.md. -->

Status: done
Base: e339aa7
Created: 2026-12-12 · Approved: 2026-12-12 (owner: go)

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
Clicking a link to an outside website in a board opens it as a tab in the owner's everyday Ego browser (main profile, with their extensions and logins). DFDesigner's own window and profile stay as they are.

## Context
- GP audit: `D:\2. Library\GP\2026-12-12 Ego Profile Merge\README.md`. The owner chose to keep the shared app profile and hand external links to the main profile instead of merging profiles.
- **Today external links in boards don't work at all.** Boards load in `<iframe sandbox="allow-scripts allow-same-origin">` (`src/ui/viewer.js:34`), so `target="_blank"`, Ctrl-click and middle-click popups are blocked. The shell's CSP `frame-src ${BOARD_URL}/p/` (`src/server.mjs:265`) blocks a same-frame navigation to an outside site.
- Boards are served from `BOARD_URL` (`http://127.0.0.1:47801`), the shell from `URL_BASE` (`http://127.0.0.1:47800`), both in `src/config.mjs`.
- `src/ui/inject.js` (80 lines) is appended to every HTML board by `injectScript` (`src/pass.mjs:116`). It already posts `dfd-escape`, `dfd-select` and `dfd-restore` to the parent with `send(type, values)` and the viewer origin.
- `src/ui/app.js:76-89` handles board messages: it accepts only `event.origin === boardOrigin` and `event.source === boardFrame().frame.contentWindow`, then calls `api()` (`src/ui/dom.js:8`, JSON POST).
- `src/server.mjs` `handle()`: every `/api/` request with an `Origin` other than `URL_BASE` gets 403 (line 181). POST routes are matched on `request.url`. `readBody` parses JSON.
- `src/ego.mjs` exports `EGO` (the `ego.exe` path) and launches the app window with `--app=… --user-data-dir=<EGO_PROFILE>`.
- Main profile: Ego's default (`%LOCALAPPDATA%\Citro Labs\ego lite\User Data`). Running `ego.exe <url>` with no `--user-data-dir` hands the URL to the running main browser as a new tab, or starts it with that tab. Chromium's process singleton is per user-data-dir, so the app profile's running `ego.exe` is not involved.
- Mirror plan: DFtawave P7 (`D:\2. Library\DFtawave\plans\007-external-links-main-ego.md`) does the same for DFStation. The two plans don't depend on each other.

## Decisions
- Q1 Which links: a click on an `<a href>` or `<area href>` whose resolved URL is `http:` or `https:` and whose origin is neither `BOARD_URL` nor `URL_BASE`. Links within the pass keep today's behavior. (planner) Only outside sites benefit from extensions and logins.
- Q2 `target` doesn't matter: same-frame and new-window external links both go to the main Ego. (planner) Neither works inside the board today.
- Q3 Clicks counted: trusted (`event.isTrusted`) `click` and `auxclick` with `button === 1` (middle), any modifier keys. Enter on a focused link counts, because it fires a trusted click. Skip if `event.defaultPrevented` (the board handled it), if the link has a `download` attribute, or if the click is a pick (`[data-q][data-opt]`, handled by `pick`). Listen on `window` in the bubble phase so board handlers run first. Call `preventDefault()`, never `stopPropagation()`. (planner) `isTrusted` stops board scripts from opening tabs by themselves.
- Q4 Transport: `inject.js` sends `send('dfd-open-external', { url })`. `app.js` accepts it from the active board frame (same origin/source checks) and calls `api('/api/open-external', { url })`. Errors go to `console.error`, with no UI message.
- Q5 Server route: `POST /api/open-external`, body `{ url }`. A missing, non-string, unparsable, non-http(s) or over-8192-character URL gets 400 `{ error: 'Expected an http(s) URL.' }`. Success returns 200 `{ ok: true }`. A failure to launch returns 500 `{ error: 'Could not open the link.' }` and logs the error code.
- Q6 Launch: new module `src/external.mjs` exports `externalUrl(value)` (returns the normalized `href` or `null`) and `openExternal(href, { spawnImpl = spawn } = {})`. It runs `spawn(EGO, [href], { detached: true, stdio: 'ignore' })` and unrefs the child. The argument list is exactly `[href]`: no `--user-data-dir`, no `--app`, no other flags, and no shell. The tab opens wherever Ego puts new external tabs (its last active main window). DFDesigner doesn't change focus.
- Q7 Test hook: if `DFD_EXTERNAL_OPEN_LOG` is set, `openExternal` appends `href + '\n'` to that file instead of spawning. Fixture servers and every executor check set it. The executor never opens the owner's main Ego. The reviewer does the one real check.
- Q8 `window.open` from board scripts stays blocked by the sandbox. Out of scope.
- Q9 Rule wording: `AGENTS.md` keeps "never use the owner's default Ego profile" for windows, automation and profiles. It names one exception: `src/external.mjs` hands a clicked link to it as `ego.exe <url>` (P17).

## Constraints
- Don't change the board sandbox, the shell CSP, the app window launch (`egoLaunchArgs`), `EGO_PROFILE`, the icon keeper or the taskbar identity.
- No new npm dependency.
- No visible Ego window in executor checks. Headless Ego over CDP only, with its own headless profile, on fixture ports with `DFD_EGO_PROFILE` and `DFD_EXTERNAL_OPEN_LOG` set (AGENTS.md → Verification).

## Steps
- [x] S1 `src/external.mjs` (Q5 validation, Q6, Q7) and `tests/external.test.mjs`, registered in `tests/index.js`. Tests: `externalUrl` accepts http and https and rejects `javascript:`, `file:`, `mailto:`, a relative path, non-strings and 8193 characters. `openExternal` with a fake `spawnImpl` receives `EGO` and exactly `[href]` with `detached: true`. With `DFD_EXTERNAL_OPEN_LOG` set (in a child process or by resetting the env in the test), it appends the line and doesn't call `spawnImpl`. — check: `node --test tests/external.test.mjs` passes.
- [x] S2 `POST /api/open-external` in `src/server.mjs` (Q5). — check: a fixture server on its own ports with `DFD_EXTERNAL_OPEN_LOG=<scratch>/opened.txt`. `Invoke-RestMethod` POSTs `{url:'https://example.com/a?b=1'}` with `Origin: http://127.0.0.1:<fixture port>` → 200 and one line in the log. `{url:'file:///C:/x'}` → 400. A foreign `Origin` → 403. Log lines unchanged after the rejected calls.
- [x] S3 `inject.js` click handling (Q1–Q3) and the `app.js` forward (Q4). — check: headless Ego over CDP, fixture server as in S2, a fixture pass with one board holding: an external `target="_blank"` link, an external same-frame link, a link to another board file in the pass, a `download` link to an outside URL, an outside link inside a `[data-q][data-opt]` option, and a button whose script calls `externalLink.click()`. Click each with `Input.dispatchMouseEvent` (left), and middle-click the first link. The log holds exactly the two external URLs, the first one twice (left + middle). The internal link navigated the board. The pick still saved to `selections.yaml`. Evidence under `.scratch/2026-12-12-017-external-links/`.
- [x] S4 Docs: SPEC `## Window` gets one bullet ("Links to outside websites in a board open as a tab in the owner's main Ego browser, not in the DFDesigner window"). Apply the `AGENTS.md` exception (Q9). Add a README line if it describes boards or links. — check: `rg -n "open-external|main Ego" SPEC.md AGENTS.md` shows both.

## Acceptance checks
- [x] `node --test tests/external.test.mjs tests/ego.test.mjs` → all pass.
- [x] `rg -n "user-data-dir" src` → only the existing `egoLaunchArgs` and window-lookup lines. `src/external.mjs` contains no `--` flag.
- [x] The S2 and S3 evidence files exist and match their expected log contents.
- [ ] Reviewer only, on the owner's real viewer after `dfd open` restarts the server: a board with an external `target="_blank"` link and a same-frame external link. Each click opens one new tab in the owner's main Ego (the process with no `--user-data-dir`). No new window appears in the DFDesigner profile, and the DFDesigner window keeps showing the board.

## Out of scope
- `window.open` from boards, links in images or the lightbox, a UI message on failure.
- Merging profiles or moving the main profile.
- DFStation (DFtawave P7).

## Execution notes

Baseline: `48ae7af`, 2026-12-12. `node --test tests/ego.test.mjs` passed 2 of 2 with the fixture profile and open log set. No `open-external` route or message exists. The code at `Base` matches HEAD.

Acceptance clarification: The coordinator confirmed that the profile check allows exactly the three baseline matches (headless snapshot capture, app-window launch and window lookup), with no new matches and no flags passed by `src/external.mjs`.

- S1: `1fe4f4b`. `node --test tests/external.test.mjs` passed 4 of 4, covering normalization, launch arguments, asynchronous spawn errors and log-only mode.

- S2: `fef1313`. Fixture ports 47970/47971 belonged to the fixture server. Invoke-RestMethod returned 200, 400 and 403 as expected, and the rejected requests left the log at one line.

Transport clarification: The coordinator confirmed that the owner and agents supply trusted board content and approved Q4 as written. An active board script can post `dfd-open-external` directly. The `isTrusted` guard applies to DOM clicks, preventing synthetic clicks from opening tabs by accident.

- S3: `e7fb981`. Headless Ego over CDP on fixture ports 47972/47973 logged `new-tab`, `same-frame`, and `new-tab` in order (left, left, middle). The download, scripted click, pick and internal navigation added no entries. The pick saved `Q1: A` and the internal link loaded the second board in the same iframe.
- S4: `a18c2cf`. `rg -n "open-external|main Ego" SPEC.md AGENTS.md` matched both files. `rg -n "main Ego" README.md` matched the board guidance.

Acceptance at `a18c2cf`:
- `node --test tests/external.test.mjs tests/ego.test.mjs` passed 6 of 6, with 0 failures and 0 skips.
- `rg -n "user-data-dir" src` matched `src/capture.mjs:76`, `src/ego.mjs:16` and `src/window-lookup.ps1:2`. All three lines match the baseline. `rg -n -- "--" src/external.mjs` returned no matches.
- The fixture API and CDP scripts reran successfully. The API log contains exactly `https://example.com/a?b=1`. The CDP log contains `https://example.com/new-tab`, `https://example.com/same-frame`, and `https://example.com/new-tab` in that order.

Evidence in `.scratch/2026-12-12-017-external-links/`: `s2-opened.txt`, `s2-results.txt`, `s3-opened.txt`, `s3-results.txt`, `s3-selections.yaml`, `s3-board.png`, and `s3-internal.png`.

Follow-ups: None. The real-profile tab-opening check is reserved for the reviewer.
Blocked: None.

Summary: Trusted external link clicks in the active board reach the viewer API, which validates HTTP(S) URLs before launching Ego with the URL as its only argument. Executor checks used the log hook, scratch profiles and fixture ports. The owner's viewer and main browser were untouched.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: e339aa7..be70261
Checks run:
- `git diff e339aa7..be70261` read by the reviewer: Q1–Q7 and Q9 as written; no change to the sandbox, shell CSP, `egoLaunchArgs`, `EGO_PROFILE` or the icon keeper; no new dependency.
- `node --test tests/external.test.mjs tests/ego.test.mjs` → 6 pass, accepted from Execution notes at a18c2cf (only plan-file commits follow).
- `rg -n user-data-dir src` → the three baseline lines; `src/external.mjs` passes no flag; accepted from Execution notes, matches the diff.
- Real viewer (run by the reviewer): `dfd open` → "Restarted DFDesigner: code changed" (version a4dad6fe3298). `POST /api/open-external` with `Origin: http://127.0.0.1:47800` and `https://example.org/…` → 200 `{"ok":true}`; ego.exe processes unchanged (main PID 30448 without `--user-data-dir`, app window PID 35300); no new window in the DFDesigner profile.
- Owner click check: board `.scratch/2026-12-12-017-link-review/board.html` shown in the real viewer (outside `_blank`, outside same-frame, in-board anchor); awaiting the owner's confirmation.
Findings:
- **R1-A** [note] An active board script can post `dfd-open-external` itself; `isTrusted` guards DOM clicks only. Accepted by the planner during execution (boards are owner/agent content).

Accepted by the owner 2026-12-12 after the click check.
