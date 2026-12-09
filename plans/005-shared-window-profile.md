# P5 — One window profile
<!-- File plans/005-shared-window-profile.md; ID P5. IDs: DFDesign standards/ids.md. -->

Status: ready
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
- [ ] S1 Q1, Q2, Q5 in `src/config.mjs` and `src/ego.mjs`; new `tests/ego.test.mjs`. — check: `node --test tests/ego.test.mjs` passes, covering: with `DFD_DATA_DIR` set to a temp folder and no `DFD_EGO_PROFILE` (config imported in a child process), `egoLaunchArgs` contains `--user-data-dir=D:\1. Workflow\2. Resources (for Projects)\DFS\DFDesigner\ego-profile` (resolved form) and the `--app` URL; with `DFD_EGO_PROFILE` set, that path instead.
- [ ] S2 SPEC note under Window: one dedicated profile for every window, independent of the data folder. — check: SPEC states it.

## Acceptance checks
- [ ] `node --test tests/` → all pass.
- [ ] `rg -n "ego-profile" src` → only `src/config.mjs` (the default path); `rg -n "path.join\(DATA_DIR, 'ego-profile'\)" src` → no matches.
- [ ] Reviewer only: after `dfd stop`, a server started with `DFD_DATA_DIR` set to a new `.scratch` folder and `dfd show <fixture>` opens or reuses a window in the owner's existing profile (process command line shows `DFS\DFDesigner\ego-profile`), with no first-run wizard; the real server is restarted afterwards.

## Out of scope
- Seeding Ego's first-run markers; separate QA profiles; custom taskbar identity.

## Execution notes

## Review
