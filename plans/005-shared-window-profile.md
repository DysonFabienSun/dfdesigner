# P5 — One window profile
<!-- File plans/005-shared-window-profile.md; ID P5. IDs: DFDesign standards/ids.md. -->

Status: review
Base: f359f1a
Created: 2026-12-09 · Approved: 2026-12-09

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
Ego's first-run wizard never appears again because of DFDesigner: every visible DFDesigner window uses the one Ego profile the owner has already set up, whichever data folder the server uses.

## Context
- The window profile is derived from the data folder: `src/ego.mjs:7` `const profile = path.join(DATA_DIR, 'ego-profile')`, used by `launchEgo` (`--user-data-dir`) and `activateEgo` (`-Profile` to `src/activate-window.ps1`, which finds the window by that exact `--user-data-dir`). `DATA_DIR` comes from `DFD_DATA_DIR` or the default (`src/config.mjs:9-10`).
- So every fixture data folder used for a visible check got a new profile and showed the wizard on the owner's screen: `.scratch/2026-12-09-001/data` (19:07), `.scratch/2026-12-09-001-r1/data` (19:47), `.scratch/2026-12-09-004/data` (21:09). The owner's real profile `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile` (20:36) showed it once and not since.
- A completed profile has `ego_config.json` `{"not_first_run": true}` and Local State `browser.first_run_finished`, `ego.welcome_page_shown`, `ego.metrics_consent.answered`. The owner chose not to fake these (P5 option b rejected: it would answer Ego's metrics consent for them).
- Snapshots use a separate headless profile, `src/capture.mjs:76` `<DATA_DIR>/ego-headless-profile`; headless runs show nothing.
- `AGENTS.md` already states the rule (commit f359f1a).

## Decisions
- Q1 Window profile (owner: Q1a): `src/config.mjs` exports `EGO_PROFILE = path.resolve(process.env.DFD_EGO_PROFILE || 'D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile')`, independent of `DFD_DATA_DIR`. `src/ego.mjs` uses it for both launch and activation. No other code builds a window profile path.
- Q2 Headless profile: unchanged (`<DATA_DIR>/ego-headless-profile`). It must not share the window profile, which is in use while the window is open.
- Q3 `DFD_EGO_PROFILE` exists for the owner only; tests and QA never set it.
- Q4 No migration: the default equals the current real profile path. Old fixture profiles under `.scratch/` are left for the owner to prune.
- Q5 Testability: `src/ego.mjs` exports a pure `egoLaunchArgs(show)` returning the argv used by `launchEgo`, so the profile can be checked without opening a window.

## Constraints
- **Do not open any visible Ego window** in this plan (AGENTS.md). All checks are unit tests or headless.
- Behaviour of launch, focus and reuse is otherwise unchanged.

## Steps
- [x] S1 Q1, Q2, Q5 in `src/config.mjs` and `src/ego.mjs`; new `tests/ego.test.mjs`. — check: `node --test tests/ego.test.mjs` passes, covering: with `DFD_DATA_DIR` set to a temp folder and no `DFD_EGO_PROFILE` (config imported in a child process), `egoLaunchArgs` contains `--user-data-dir=D:\1. Workflow\2. Resources (for Projects)\DFS\DFDesigner\ego-profile` (resolved form) and the `--app` URL; with `DFD_EGO_PROFILE` set, that path instead.
- [x] S2 SPEC note under Window: one dedicated profile for every window, independent of the data folder. — check: SPEC states it.

## Acceptance checks
- [x] `node --test tests/` → all pass.
- [x] `rg -n "ego-profile" src` → only `src/config.mjs` (the default path); `rg -n "path.join\(DATA_DIR, 'ego-profile'\)" src` → no matches.
- [ ] Reviewer only: after `dfd stop`, a server started with `DFD_DATA_DIR` set to a new `.scratch` folder and `dfd show <fixture>` opens or reuses a window in the owner's existing profile (process command line shows `DFS\DFDesigner\ego-profile`), with no first-run wizard; the real server is restarted afterwards.

## Out of scope
- Seeding Ego's first-run markers; separate QA profiles; custom taskbar identity.

## Execution notes
Baseline: `20f090d690bc9501557fc20af8571755397b4508`, 2026-12-09. Clean `main`. The only commit since `f359f1a` added P5 and its index entry. `node --test tests/` passed all 15 tests. Both profile searches matched `src/ego.mjs:7`, confirming the window profile depended on `DATA_DIR`. The snapshot launch uses `ego-headless-profile` in `src/capture.mjs:76`.

- S1 `e7b7000` — `node --test tests/ego.test.mjs` passed 1 test. The test checks the app URL with an encoded item name, the resolved default profile with a temporary data directory, and the profile override. The override is scoped to a child Node process that only reads arguments and never starts Ego. `tests/index.js` registers the new test for the directory runner.
- S2 `ac647e3` — `rg -n -A 3 '^## Window$' SPEC.md` showed the shared-profile requirement on line 21.

Acceptance at `ac647e340a775ab6157b23c591d0fec3c5456b42`:

- `node --test tests/` passed 16 tests with 0 failures and 0 skips.
- `rg -n "ego-profile" src` matched only the default at `src/config.mjs:12` and exited 0. `rg -n "path.join\(DATA_DIR, 'ego-profile'\)" src` found no matches and exited 1. `rg -n "ego-headless-profile" src/capture.mjs` confirmed the data-scoped snapshot profile at line 76.
- The visible launch and reuse check is pending reviewer verification. The executor opened no Ego window and did not stop or restart the server.

Follow-ups: None.

Blocked: None.

Summary: Ego launch and activation both use `EGO_PROFILE` independently of `DFD_DATA_DIR`. The Window section in SPEC describes the shared profile. The reviewer owns the first-run wizard and process command-line checks.

## Review

### R1 — 2026-12-09
Verdict: pass
Reviewed: 20f090d..6476272
Checks run:
- `node --test --test-reporter=tap tests/` at 6476272 → 16 passed, 0 failed (run by the reviewer; includes `tests/ego.test.mjs`).
- `Select-String src\*.mjs,src\*.ps1,src\ui\*.js -Pattern ego-profile` → only `config.mjs:12`; no `path.join(DATA_DIR, 'ego-profile')` left (run by the reviewer).
- Diff read by the reviewer: `EGO_PROFILE` in `src/config.mjs` from `DFD_EGO_PROFILE` or the fixed default; `src/ego.mjs` `egoLaunchArgs` and `activateEgo` both use it; headless profile unchanged (Q1, Q2, Q5).
- Visible check (run by the reviewer): `dfd stop`; server with `DFD_DATA_DIR=.scratch/2026-12-09-005-review/data`; `dfd show` of a fixture → no `ego-profile` folder created under the test data folder, no new Ego process; the existing instance (PID 43112, `--user-data-dir=...DFS\DFDesigner\ego-profile`) showed `DFDesigner — fixture`, no first-run wizard. Then `dfd stop` and a real `dfd show` restored the owner's server (5 passes in the real registry).
Findings:
- **R1-A** [note] Found during this review: the window's taskbar icon is blurry. Ego builds the window's 32×32 big icon by upscaling the 16 px favicon (read via `WM_GETICON`); the taskbar then scales it to 24 px. Setting the ICO's own 32/16 frames with `WM_SETICON` made it crisp (owner confirmed). Proposed as P6.