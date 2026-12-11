# P13 — Only `dfd open` restarts an out-of-date server
<!-- File plans/013-restart-on-open-only.md; ID P13 (P7 = plans/007). IDs: DFDesign standards/ids.md. -->

Status: review
Base: 1542627
Created: 2026-12-12 · Approved: 2026-12-12

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
Agents showing passes never restart the owner's viewer. Only the owner, through `dfd open` (the Start menu shortcut runs it), moves the viewer onto changed code. Follows P12-R1-B.

## Context
- P12 made `startServer()` in `bin/dfd.mjs` (line ~100) restart a same-checkout server whose health `version` differs from `sourceVersion(root)`; both `show()` (line ~138) and `openViewer()` (line ~163) call it.
- The owner's viewer runs from this development checkout. During P12, two `dfd show` calls from other sessions restarted it, the second onto the executor's uncommitted edits (P12 Execution notes, R1-B). Owner decision 2026-12-12: option b, restart only on `dfd open`.
- Since P12, UI `.js`/`.css` files are served by name from disk (Q4), so a stale server can no longer 404 a new module; the open window reloads itself on a version change (`hello`, `src/ui/app.js`).

## Decisions
- Q1 `dfd show` with an out-of-date same-checkout server: uses it as it is and prints one line to stderr, `DFDesigner is running older code; dfd open restarts it.` (owner: Q1a, via `go`)
- Q2 `dfd open` keeps P12's behavior: restart, then one line `Restarted DFDesigner: code changed.` The line moves to stderr, so `dfd show`'s stdout stays the pass ID alone (P12-R1-C).
- Q3 Unchanged: an absent server is started with the current code by either command; foreign-root handling (warn, use) stays for both.
- Q4 Implementation: `startServer({ restart })` takes an option; `openViewer()` passes `restart: true`, `show()` passes `false`. No other callers.

## Constraints
- No changes to the server, events, UI or version hashing. Ports, commands and flags unchanged.
- QA follows AGENTS.md: fixture copy on isolated ports and data; record the owner server's PID before and after.

## Steps
- [x] S1 `bin/dfd.mjs`: `startServer({ restart })` (Q4); stale + `restart: false` prints the Q1 line to stderr and continues; restart line to stderr (Q2) — check: fixture copy, change a byte in its `src/ui/app.css`, run its `dfd show <pass>` → stdout is the pass ID only, stderr has the Q1 line, server PID unchanged; run its `dfd open` → stderr has the restart line, PID changes; `dfd open` again → silent.
- [x] S2 Docs: `SPEC.md` → Showing sentence from P12 becomes "After code changes, `dfd open` restarts an out-of-date server from the same checkout, and the open viewer reloads itself at its current route; `dfd show` uses the running server and says so." `AGENTS.md` Environment note stays accurate ("`dfd open` restarts the server after code changes") — check: diff reads as that one SPEC edit.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fixture: stale server + `dfd show` → no restart (PID unchanged), pass ID alone on stdout, one stderr line; the connected headless window shows the pass. Stale server + `dfd open` → restart, window reloads at its route. Logs under `.scratch/2026-12-12-013-restart-on-open/`.
- [x] Owner server PID unchanged before and after QA.

## Out of scope
- A separate live install (P12-R1-B option a); auto-restart without a CLI call.

## Execution notes

Baseline: `55db9bc`, 2026-12-12. The worktree was clean and the CLI and server matched the plan's base. `node --test tests/index.js` passed 32 of 32 tests. `node .scratch/2026-12-12-013-restart-on-open/qa.mjs baseline` reproduced the stale `show` restart on fixture ports 48772/48773. The fixture PID changed from 55408 to 50612, and stdout had the restart message followed by the pass ID. Owner ports 47800/47801 both reported PID 44216 before and after.

- S1 (`5b61c15`): `node --test tests/version.test.mjs tests/events.test.mjs` passed 4 of 4 tests. The isolated fixture check (`qa.mjs step`) showed `db0a0da115b9` alone on stdout, the approved warning alone on stderr, and unchanged PID 48480. The first `open` emitted the restart line on stderr and changed the PID to 40096. The second `open` was silent.
- S2 (`bdf0232`): `git diff -- SPEC.md AGENTS.md` showed the single approved edit to Showing in `SPEC.md`. The existing Environment wording in `AGENTS.md` still applies.
- Acceptance at `bdf0232`: `node --test tests/index.js` passed 32 of 32 tests. `node .scratch/2026-12-12-013-restart-on-open/qa.mjs final` used fixture ports 48772/48773 and headless Ego over CDP. After appending one byte to the fixture CSS, `show` printed `e9d1ff3016c9` alone on stdout and `DFDesigner is running older code; dfd open restarts it.` alone on stderr. PID 43196 and the page time origin stayed the same as the board appeared. `open` printed `Restarted DFDesigner: code changed.` alone on stderr, changed the PID to 52876 and reloaded the page at `#/pass/e9d1ff3016c9/board.html`. The second `open` was silent and kept PID 52876. Both owner ports reported PID 44216 before and after every fixture run.

Evidence in `.scratch/2026-12-12-013-restart-on-open/`: `baseline-tests.log`, `baseline-fixture.log`, `step-fixture.log`, `final-tests.log`, `final-fixture.log`, `owner-pids.log`, `final-stale-show.png` and `final-open-reload.png`. Both final screenshots were inspected and show the same board.

Follow-ups: None.

Blocked: None.

Summary: `dfd show` uses a stale same-checkout server and prints the approved warning to stderr. `dfd open` restarts that server, prints the restart line to stderr, and the connected viewer reloads at its current route. The CLI and SPEC changes follow the approved plan. The isolated fixture disables visible Ego launch, activation and the icon keeper for headless QA.

## Review

### R1 — 2026-12-12
Verdict: pass
Reviewed: 55db9bc..5c4433b
Checks run:
- `git diff 55db9bc..HEAD -- bin src tests SPEC.md AGENTS.md` read in full (run by the reviewer): Q4 `startServer({ restart })`, `show()` passes false, `openViewer()` true, no other callers; Q1 stale + no restart prints the approved line on stderr and returns without stopping anything; Q2 restart line moved to `console.warn`; Q3 absent and foreign paths unchanged; no changes under `src/` or `tests/`; SPEC Showing sentence as planned.
- `node --test tests/index.js` → 32 passed, accepted from Execution notes at bdf0232 (the diff touches no tests; 5c4433b is plan-only).
- Fixture QA (stale `show`: ID alone on stdout, warning on stderr, PID and page unchanged; `open`: restart line on stderr, PID changes, page reloads at its route; repeat `open` silent), accepted from Execution notes at bdf0232 with logs and screenshots in `.scratch/2026-12-12-013-restart-on-open/`.
- Owner viewer (run by the reviewer): `/api/health` version `89ceca58dccd` equals `sourceVersion()` of the checkout's `src/`, so the running viewer is already on the accepted code; PID 44216 unchanged through QA per `owner-pids.log`.
Findings: none.
