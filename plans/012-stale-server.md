# P12 — An updated DFDesigner never runs on a stale server
<!-- File plans/012-stale-server.md; ID P12 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: review
Base: 69a4d67
Created: 2026-12-12 · Approved: 2026-12-12

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
After DFDesigner's code changes (a plan lands, a pull), the next `dfd show` or `dfd open` runs the new code, and an open window picks it up by itself. A new UI module can never leave the window blank. Promotes F8.

## Context
- Incident 2026-12-12 (F8): the server started at 00:44; P11 (01:22) added `src/ui/pixel-scale.js` and its route in `uiFiles` (`src/server.mjs:31`). The running server kept its startup route table, answered 404 for `/pixel-scale.js`, but served the new `viewer.js` from disk (UI files are read per request with `Cache-Control: no-store`), so `app.js` failed at import and the window showed only `index.html`'s static header. `dfd stop` + `dfd open` fixed it.
- `bin/dfd.mjs`: `checkHealth()` reads `/api/health` (`{ ok, app: 'dfdesigner' }`, `server.mjs` `handle()`) and returns `ready | starting | absent | occupied`; `startServer()` launches only when `absent`; `stop()` posts `/api/stop`; `launchServer()` spawns `src/server.mjs` detached with `server.log`.
- Events: `src/events.mjs` `connect()` writes `retry: 500` and an optional initial `show`; `src/ui/app.js` opens `EventSource('/api/events')` after the first render and listens for `reload`, `snapshot`, `show`. After a server restart the page reconnects within about 0.5 s; `showWindow()` already waits `WINDOW_RECONNECT_MS` (650) for that before launching a new window.
- `src/` is 27 files, about 95 KB, so hashing it on each CLI call is cheap.
- Fixture QA runs a copy of the repo on other ports (AGENTS.md, P11-R1-B). A CLI from another checkout must never restart the owner's server.

## Decisions
- Q1 Out-of-date server: `dfd show` and `dfd open` stop it and start the current code, then carry on; they print one line, `Restarted DFDesigner: code changed.` (owner: Q1a, via `go`)
- Q2 Server from another checkout on the port (its `root` differs from the CLI's `src/`): leave it running, use it, and print a warning naming both paths. (owner: Q2a, via `go`)
- Q3 Open window after a restart: it reloads itself once it reconnects and sees a different version, keeping its current route (`#/pass/<id>/<item>`). (owner: Q3a, via `go`)
- Q4 UI files: the server serves any `src/ui/<name>.js` and `src/ui/<name>.css` by name (`name` matches `^[a-z0-9-]+$`), so a new module needs no route entry; `/`, the favicon and icon routes stay explicit. (owner: Q4a, via `go`)
- Q5 Version: `sourceVersion()` in new `src/version.mjs` returns the first 12 hex digits of a SHA-256 over every file under `src/` (relative path with `/` separators, a NUL, the bytes; sorted by path). The server computes it once at startup. `/api/health` adds `version` and `root` (the absolute `src/` path, as `fileURLToPath` gives it).
- Q6 Decision logic is a pure function `serverAction(health, local)` in `src/version.mjs` returning `use | restart | foreign`, so it can be unit-tested; `health` without `version` (a server from before this plan) counts as out of date when its `root` is missing too, i.e. `restart`.
- Q7 Restart = existing `/api/stop`, wait until `checkHealth()` is `absent` (5 s deadline, then the existing timeout error), then `launchServer()` and `waitForServer()`. No process killing.
- Q8 The window learns versions from a new event `hello` (`{ version }`) that `events.connect()` writes first on every connection. `app.js` keeps the first version it saw; a later `hello` with a different version calls `location.reload()`.

## Constraints
- Viewer-only rules hold: nothing written to pass folders; bind 127.0.0.1 only.
- No new npm dependencies. `node:crypto` and `node:fs` only.
- Existing commands, flags and output stay the same apart from the Q1/Q2 lines. Ports stay 47800/47801.
- Never restart a server whose `root` differs from the CLI's (Q2), and never kill processes.

## Steps
- [x] S1 `src/version.mjs`: `sourceVersion(srcDir)` (Q5) and `serverAction(health, local)` (Q6); `tests/version.test.mjs` with a temp folder (same files → same version; one byte or one new file → different; path order independent) and the action table (same root and version → use; same root, other version → restart; other root → foreign; no version and no root → restart); add to `tests/index.js` — check: `node --test tests/version.test.mjs` passes.
- [x] S2 Server reports it: compute the version at startup; `/api/health` returns `{ ok, app, version, root }`; `events.connect()` writes `hello` first (Q8) — check: start the server on fixture ports, `GET /api/health` shows a 12-hex version and the `src` path; an EventSource client receives `hello` first.
- [x] S3 UI files by name (Q4) in `server.mjs` `handle()`: a `GET` for `/<name>.js|.css` serves `src/ui/<name>.<ext>` if the file exists, with the same headers as now; unknown names 404; traversal (`..`, `%2f`, backslash) 404s. Remove the now-redundant `.js`/`.css` entries from `uiFiles` — check: on the fixture server, every UI module loads; `GET /pixel-scale.js` 200; `GET /..%2fserver.mjs` and `/nope.js` 404.
- [x] S4 CLI restarts (Q1, Q2, Q7) in `bin/dfd.mjs` `startServer()`, used by `show` and `open` — check: on a fixture copy, start the server, change a byte in a copied `src/ui/app.css`, run the copy's `dfd open` → prints `Restarted DFDesigner: code changed.`, health shows the new version; run it again → no restart; run the main checkout's `dfd` against the copy's port (or a stub health with another `root`) → warning, no restart.
- [x] S5 Window reloads (Q3, Q8) in `src/ui/app.js` — check: headless Ego over CDP connected to the fixture viewer on a pass route; trigger S4's restart; the page reloads (new `performance.timeOrigin`), keeps the same `location.hash`, and renders the pass.
- [x] S6 Docs: `SPEC.md` → Showing gets one sentence (the CLI restarts an out-of-date server; the window reloads itself); `AGENTS.md` Environment line notes that `dfd open` restarts the server after code changes — check: diff reads as those two additions.

## Acceptance checks
- [x] `node --test tests/version.test.mjs` → all pass; `node --test tests/index.js` → all pass.
- [x] Incident replay on a fixture copy (isolated ports per AGENTS.md): start its server, then add a new module `src/ui/probe.js` imported by `viewer.js` in the copy, run the copy's `dfd open`: restart line printed, the connected headless window reloads and renders the sidebar and current pass (not the blank header). Capture before/after under `.scratch/2026-12-12-012-stale-server/`.
- [x] Same replay without the CLI (server not restarted): `GET /probe.js` → 200 thanks to S3, and a manual page reload renders normally.
- [x] Foreign root: the main checkout's CLI never stops a server whose health `root` is another path (warning printed, server PID unchanged).
- [x] The owner's running viewer is never stopped or registered into during QA (fixture ports and data only); record the owner server's PID before and after.

## Out of scope
- Watching `src/` and restarting without any CLI call; auto-updating from git.
- Changing ports, the window launch, or the icon helper.
- F7 (lightbox fit for small images).

## Execution notes

Baseline: `fa8b287`, 2026-12-12, clean main. `node --test tests/index.js` passed 28/28. The plan's Base `69a4d67` differs from execution HEAD only by the approved plan and index. At baseline health has no version or root, JS/CSS routes are enumerated, and SSE has no hello event.

- S1: f704a0f, `node --test tests/version.test.mjs` passed 2/2.

- S2: 29c0224, fixture `qa.mjs s2` reported version `c41a6f958b0a` and its absolute source root. EventSource received `hello` first with the same version.

- S3: cf6ab5d, fixture `qa.mjs s3` returned 200 with the expected headers for all nine UI modules and styles, including `/pixel-scale.js`. Five missing or traversal request targets returned 404.

- S4: d35aeb0, fixture `qa.mjs s4` printed one restart line (version `f4ac49371e03` → `b077c2f83094`, PID 55004 → 44024). Repeat open was silent, and the foreign CLI printed one warning with both paths and left PID 44024 serving both ports. A traced attempt exposed pooled HTTP connections returning 503 from the stopped process, so health and stop use `Connection: close`.

- S5: 2b66889, fixture `qa.mjs s5` in headless Ego over CDP reloaded from time origin 1797010986811.5 to 1797010987508.4, retained `#/pass/28c9878b7829/board.html`, and rendered the sidebar and board under the new version.

- S6: 4c38d40, reviewed the two requested documentation additions in `git diff -- SPEC.md AGENTS.md`.

Deviation (approved during execution): `9d3716c` carries a pending show through a restart. The server places its version in the SSE event ID, so a reconnect carrying an older `Last-Event-ID` counts as an attached window but does not consume the pending show. The reloaded page connects with a fresh stream and receives the pending route. Before this change, the fixture reproduced a reload discarding a one-shot show event and staying on the previous pass.

Acceptance at code commit `9d3716c`:
- `node --test tests/version.test.mjs` passed 2/2. `node --test tests/events.test.mjs` passed 2/2. `node --test tests/index.js` passed 32/32.
- `node .scratch/2026-12-12-012-stale-server/qa.mjs final`: adding and importing `probe.js` printed one restart line (version `ca2feb5625fb` → `4d7ff335a33e`, fixture PID 54140 → 54076). Repeat open was silent. Headless Ego time origin changed from 1797011317680.9 to 1797011318456.9, with `#/pass/4969691472e7/board.html` retained and the sidebar, board, and new module rendered.
- `node .scratch/2026-12-12-012-stale-server/qa.mjs manual`: after adding the module, `GET /probe.js` returned 200 and manual reload rendered the sidebar, board, and module with fixture PID 46324 and version `db5ce06c0934` unchanged.
- `qa.mjs final` ran the main checkout's CLI through a test loader that verified the isolated port pair 48762/48763 before importing the CLI. It printed one warning naming both roots and fixture PID 54076 stayed unchanged.
- `node .scratch/2026-12-12-012-stale-server/qa.mjs show`: after changing the fixture source, `dfd show` printed one restart line and the new pass ID, and the reloaded window rendered that pass. Route changed from `#/pass/aee71b14dfcd/board.html` to `#/pass/fe8843759c0e/board.html`, time origin from 1797011324255 to 1797011324950, and fixture PID from 53428 to 47668.
- All server requests during QA targeted fixture listeners. Fixture registrations and the CLI restart checks used those ports after confirming listener ownership. The owner's 127.0.0.1:47800/47801 PID was 47464 before and after the original planned checks and 44216 before and after all three final acceptance runs. Two intervening owner PID changes followed external invocations of the main CLI, per the coordinator's investigation. See Follow-ups.

Evidence: `.scratch/2026-12-12-012-stale-server/` contains inspected dark-theme CDP captures `before.png`, `after.png`, `manual.png`, and `show-after.png`, plus `final-9d3716c.log`, `manual-9d3716c.log`, `show-9d3716c.log`, and `owner-pid.txt`.

Follow-ups:
- The owner's live viewer runs from this development checkout. A regular `dfd show` or `dfd open` can restart it onto uncommitted source edits. The default PID changed from 47464 to 50612 at 01:45:03 and then to 44216 at 01:47:05. The worker command audit found no main CLI call around either change. Its sole earlier main CLI call used the verified fixture port override at 01:44:00, and the 01:47:05 PID change preceded the supplementary fixture CLI call. The coordinator is raising the checkout arrangement with the owner.
- A page loaded before P12 requires a manual reload once to pick up the automatic reload behavior. A page from the intermediate P12 revision without SSE event IDs cannot participate in the pending-show handoff until it loads the finished code.
- One pre-commit run hit the existing 650 ms window-launch fallback in the fixture. The fixture's visible-window guard stopped the launch and exited that server. The subsequent uninstrumented show run and all final acceptance runs passed.

Blocked: None.

Summary: The CLI restarts stale same-checkout servers and warns on foreign roots. UI modules load by filename, and open viewers reload at the current route on version change. A concurrent `dfd show` delivers its requested route after the new page reconnects.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: fa8b287..2978548 (b50f4d1 "Rebuild app icons (DFDesign v1.9.2)" in the range is another session's icon rollout, outside this plan)
Checks run:
- `node --test tests/index.js` at 2978548 → 32 passed, 0 failed (run by the reviewer; the diff adds tests).
- `git diff fa8b287..HEAD -- src bin tests SPEC.md AGENTS.md` read in full (run by the reviewer): Q5 `sourceVersion()` hashes sorted relative paths + NUL + bytes under `src/`; Q6 `serverAction()` returns use/restart/foreign with versionless and rootless health → restart; Q7 restart via `/api/stop`, wait for absent, launch, wait, one stdout line, no process killing; Q2 foreign root warns on stderr and leaves the server; Q4 `/<name>.js|css` served from `src/ui/` with `^[a-z0-9-]+$` names only (no `.`, `%` or `/`, so no traversal), explicit `.js`/`.css` routes removed; Q8 `hello` first on every connection, `app.js` reloads on a changed version; SPEC and AGENTS.md one addition each.
- Headless QA results (restart line, silent repeat, foreign warning, reload keeps route, new module with and without restart, `dfd show` after restart opens the new pass), accepted from Execution notes at 9d3716c (later commits are an unrelated icon rollout and the plan file). Inspected `.scratch/2026-12-12-012-stale-server/show-after.png`: the reloaded fixture viewer shows the newly shown pass, DFS night theme.
- Owner server: PID 44216 before and after the final acceptance runs (Execution notes, `owner-pid.txt`); health at review time reports the main checkout's root.
Findings:
- **R1-A** [note] Deviation accepted: pending `show` survives the reload by tagging the SSE stream with the version as event ID; a reconnect from an older page is "attached" but does not take the show, the reloaded page does. Covered by `tests/events.test.mjs`.
- **R1-B** [note] The owner's live viewer runs from this development checkout, so with P12 any `dfd show`/`dfd open` from any session restarts it onto uncommitted edits (observed twice during execution: PIDs 50612 at 01:45:03 and 44216 at 01:47:05; the second ran the worker's unfinished S5 handoff, version 89ceca58dccd). Owner decision pending: separate live install with an explicit update (recommended, as P13), restart only on `dfd open`, or accept.
- **R1-C** [note] The restart line goes to stdout, where `dfd show` also prints the pass ID; anything that parses that output as the ID alone now sees two lines on a restart. Consider stderr in a later change.
