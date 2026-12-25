# P22 — Local configuration for a public repository

Status: ready
Base: c6bcdfb
Created: 2026-12-25 · Approved: 2026-12-25

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled. Work the Steps in order on a `plan/022-public-configuration` branch, one commit per step where practical, and tick each step after its checks pass. Record baseline, results, deviations and follow-ups under Execution notes. Stop and ask if a step conflicts with the code. Set Status to `review` when done.

## Goal
Anyone can clone or unzip DFDesigner and run it without editing source, and the owner's installation keeps its data, browser, DFShell and grouping. One repository serves both.

## Context
- `src/config.mjs`: `DATA_DIR` falls back to an owner path after `DFD_DATA_DIR`. `defaultRoots` holds three owner paths. `readRoots()` merges `roots` from `config.json` in the data folder; the owner has no such file.
- `src/dfshell.mjs`: `defaultHost` is an owner path after `DFD_DFSHELL_PATH`.
- `src/ego.mjs`: `EGO` is a fixed Ego path, used by `src/capture.mjs` and `src/external.mjs`, and by `tests/external.test.mjs`.
- `src/infer.mjs`: `under()` passes each root to `normalizePath()`, which throws on an unset root.
- `release/clean.ps1` rewrites these values with regexes for each export, plus passages in README, SPEC, the skill and `assets/icon/SOURCE.md`. `release/export.ps1` patches the shared exporter to call it.
- Owner paths also appear in `README.md`, `assets/icon/SOURCE.md` and `skills/dfdesigner/SKILL.md`.
- Baseline: `node --test tests/index.js` passes 49 of 49.
- At planning time `SPEC.md`, `src/explorer.mjs` and `tests/explorer.test.mjs` held uncommitted Darkroom work from another session. S4 edits `SPEC.md`.
- `sourceVersion()` hashes `src/` only, so editing the local file does not trigger a restart.
- The live skill is a junction into this repo, so skill edits affect the owner's agents immediately.

## Decisions
- Q1 Repository: one repository per app; personal settings stay local (owner: ok, 2026-12-25).
- Q2 History: published in full if the secret scan and read-through are clean (owner: ok, 2026-12-25). Plans keep their original paths.
- Q3 DFShell: bundled in the zip (owner: ok, 2026-12-25).
- Local file: `config.local.json` in the repository root, git-ignored, optional. Keys: `dataDir`, `dfshell`, `browser` (absolute path strings) and `roots` (`projects`, `gp`, `art`). Unknown keys, wrong types, relative paths and invalid JSON stop startup with an error naming the file and key.
- Precedence: environment variable, then `config.local.json`, then default. For roots, `config.json` in the data folder still overrides `config.local.json`.
- Add `DFD_BROWSER_PATH`, matching the existing variables.
- Defaults: data in `%LOCALAPPDATA%/DFDesigner`; DFShell at `<repo>/dfshell/dfshell.exe` (git-ignored, supplied by the zip); browser is Microsoft Edge under `Program Files (x86)`; no roots.
- An unset root matches nothing. Such passes use the existing fallback grouping.
- Rename `EGO` to `BROWSER` and `src/ego.mjs` to `src/browser.mjs`. Keep the `ego-headless-profile` folder name so existing profiles are reused.
- `config.local.example.json` documents every key with generic paths.

- Config changes apply after `dfd stop` and `dfd open`. Document this in README.
- A git worktree has no `config.local.json` and uses the defaults. Fixtures keep setting `DFD_DATA_DIR`.
- Parsing lives in a function that takes the file path, so tests use synthetic files and never read the owner's file.

## Constraints
- Do not start while the uncommitted Darkroom work above is still in the tree.
- Create and verify the owner's `config.local.json` before any default changes. The owner's registry, state, project icons and window profile must stay in use.
- Preserve existing `DFD_*` variables, ports, app ID, registry format and pass format.
- No dependency, build step or automatic data migration.

## Steps
- [ ] S1 Add `config.local.json` support with validation, ignore rules and the example file. Create the owner's local file from the current values. Check: config tests; resolved values equal those at Base.
- [ ] S2 Replace the defaults for data, DFShell and browser. Check: tests; with the local file absent, all three resolve to the documented defaults.
- [ ] S3 Make roots optional in `infer.mjs`. Check: grouping tests with all, some and no roots.
- [ ] S4 Make README, SPEC, `AGENTS.md`, the skill and `SOURCE.md` neutral. Document `config.local.json`. Check: no owner path in tracked files outside `plans/` and the patterns in `release/release.json`.
- [ ] S5 Update `release/ADAPT.md` to use the local file, remove `clean.ps1` and `export.ps1`, and use the shared exporter directly. Check: export scan is clean without rewriting.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass, including precedence, invalid config and unset roots.
- [ ] Owner checkout: `dfd open` shows the existing passes, project order, colours and icons from the same data folder.
- [ ] Clean extraction with no local file, isolated ports, data folder and app ID: `npm ci`, tests, open and an HTML snapshot succeed using bundled DFShell and Edge.
- [ ] A malformed local file stops startup with a message naming the file.
- [ ] `git status` does not list `config.local.json` or `dfshell/`.

## Out of scope
- Changing repository visibility, pushing, tagging or creating a GitHub Release. Each needs the owner's approval after the history review.
- Board starter and viewer design (P23 and a later plan after D6).
- DFDesign's own release.

## Follow-up outside this repo
- Update `dfs-release-zip` in DFDesign: replace the 2026-12-15 no-repository rule for apps the owner publishes, and turn DFDesigner's setup wizard into the `ADAPT.md` template.
- Before S4 removes it from the public skill, make sure `dfs-icons` or `dfs-design` tells the owner's agents where project icons live.

## Execution notes

## Review
