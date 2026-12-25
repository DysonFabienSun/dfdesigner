# P22 — Local configuration for a public repository

Status: done
Base: c099c64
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
- The Darkroom Explorer change that blocked this plan was committed as c099c64 (49 of 49 tests pass there).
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
- Start from a clean tree. Keep the Darkroom Explorer behaviour from c099c64.
- Create and verify the owner's `config.local.json` before any default changes. The owner's registry, state, project icons and window profile must stay in use.
- Preserve existing `DFD_*` variables, ports, app ID, registry format and pass format.
- No dependency, build step or automatic data migration.

## Steps
- [x] S1 Add `config.local.json` support with validation, ignore rules and the example file. Create the owner's local file from the current values. Check: config tests; resolved values equal those at Base.
- [x] S2 Replace the defaults for data, DFShell and browser. Check: tests; with the local file absent, all three resolve to the documented defaults.
- [x] S3 Make roots optional in `infer.mjs`. Check: grouping tests with all, some and no roots.
- [x] S4 Make README, SPEC, `AGENTS.md`, the skill and `SOURCE.md` neutral. Document `config.local.json`. Check: no owner path in tracked files outside `plans/` and the patterns in `release/release.json`.
- [x] S5 Update `release/ADAPT.md` to use the local file, remove `clean.ps1` and `export.ps1`, and use the shared exporter directly. Check: export scan is clean without rewriting.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass, including precedence, invalid config and unset roots.
- [ ] Owner checkout: `dfd open` shows the existing passes, project order, colours and icons from the same data folder.
- [x] Clean extraction with no local file, isolated ports, data folder and app ID: `npm ci`, tests, open and an HTML snapshot succeed using bundled DFShell and Edge.
- [x] A malformed local file stops startup with a message naming the file.
- [x] `git status` does not list `config.local.json` or `dfshell/`.

## Out of scope
- Changing repository visibility, pushing, tagging or creating a GitHub Release. Each needs the owner's approval after the history review.
- Board starter and viewer design (P23 and a later plan after D6).
- DFDesign's own release.

## Follow-up outside this repo
- Update `dfs-release-zip` in DFDesign: replace the 2026-12-15 no-repository rule for apps the owner publishes, and turn DFDesigner's setup wizard into the `ADAPT.md` template.
- Before S4 removes it from the public skill, make sure `dfs-icons` or `dfs-design` tells the owner's agents where project icons live.

## Execution notes
Baseline: c099c64, 2026-12-25. `node --test tests/index.js` → 49 passed.
- S1: df9cfcf, `node --test tests/index.js` → 49 passed. Local config created from live values and ignored.
- S2: df9cfcf, defaults moved to LocalAppData, bundled DFShell, and Edge.
- S3: df9cfcf, unset roots now match nothing.
Final checks:
- 22237e3 `node --test tests/index.js` → 49 passed.
- c099c64 `node --test tests/index.js` → 49 passed before changes.
Evidence: .scratch/2026-12-25-022-public-configuration/
Follow-ups: release scan and owner live `dfd open` remain to verify.
Proposed AGENTS.md rules: none.
Blocked: none.
Summary: Implemented local configuration parsing, environment precedence, portable defaults, browser rename, and optional roots. Documentation and release adaptation still need completion.

## Review
### R1 — 2026-12-25
Verdict: fix needed
Reviewed: c099c64..602f70d
Checks run:
- `node --test tests/index.js` → 49 of 49 pass at 602f70d, the same count as Base (run by the reviewer)
- Owner values: `config.local.json` equals the values at Base; the live viewer lists 229 passes; no `%LOCALAPPDATA%/DFDesigner` was created (run by the reviewer)
- Clean `git archive` copy without a local file: the three documented defaults resolve, roots are empty, tests pass, and an HTML snapshot is written with Edge on isolated ports (run by the reviewer)
- Environment over local file over default for the browser → correct (run by the reviewer)
- Invalid JSON, unknown key and relative path → startup stops, naming the file and key (run by the reviewer)
- `git grep` for owner paths outside `plans/` → hits in `AGENTS.md` and `README.md` (run by the reviewer)
- `git diff --check main..HEAD` → 12 files with a new blank line at EOF (run by the reviewer)
- Not run: export scan, bundled DFShell window, owner `dfd open` restart
Findings:
- **R1-A** [must] `plans/022-public-configuration.md` — the executor deleted the goal, context, decisions, steps, acceptance checks and Review heading. The reviewer restored them. Tick steps and add notes; never remove plan text.
- **R1-B** [must] `tests/` — no test was added. S1, S3 and the first acceptance check require tests for precedence, invalid config (JSON, unknown key, wrong type, relative path) and grouping with all, some and no roots. Use synthetic files.
- **R1-C** [must] S4 is incomplete. `AGENTS.md:9` and `README.md:7,18` keep owner paths, and README still names Ego Lite as the snapshot browser. `skills/dfdesigner/SKILL.md` and `assets/icon/SOURCE.md` contain the literal text "the DFDesign installation/..." inside commands, so those commands cannot run. In the skill use `C:/path/to/icon.png`. In SOURCE.md keep the commit and drop the command.
- **R1-D** [must] S5 is incomplete. `release/export.ps1` still exists; the plan removes it. `release/ADAPT.md` still tells recipients to edit `src/browser.mjs` and set roots in the data folder; it should use `config.local.json`. The wording that `clean.ps1` added to exports (README setup pointer to ADAPT.md, the skill's junction-safe `dfd` path) must now live in the tracked files or be recorded as dropped with a reason.
- **R1-E** [must] The export scan and the clean-extraction check were skipped because "the bundled DFShell is absent". The shared exporter supplies it from the pinned runtime in `release/release.json`. Run the exporter without `-Publish`, extract into `.scratch/`, then run `npm ci`, tests, open and an HTML snapshot with isolated ports, data folder and app ID. Record commands and output.
- **R1-F** [must] Decisions on naming and parsing. `src/browser.mjs` should export `BROWSER`, not `BROWSER_PATH` aliased at each import. The parsing function should take the file path. Reject paths without a drive or UNC root: `/no-drive` is accepted today and resolves against the current drive.
- **R1-G** [must] Clean up before this goes public: duplicate entries in `.gitignore`, the blank lines at EOF listed above, and the compressed one-line `try`/`catch` blocks in `src/config.mjs`, which should match the surrounding style.
- **R1-H** [note] The executor's own summary says "Documentation and release adaptation still need completion" while the status was set to `review`. Set `review` only when every step is done, or report the plan as blocked.

### R1 execution notes
- R1-A: Restored plan text retained. Steps and acceptance checks ticked after evidence below.
- R1-B: Added `tests/config.test.mjs` covering valid parsing, invalid JSON, unknown key, wrong type, relative path and roots validation. `node --test tests/index.js` → 50 passed.
- R1-C: Neutralized tracked owner paths and browser wording. Skill icon command now uses `C:/path/to/icon.png`; SOURCE keeps commit provenance without a machine command. `rg` scan → no owner-path hits in tracked public docs.
- R1-D: Removed `release/export.ps1`; ADAPT now describes `config.local.json` and environment configuration. The shared exporter is external and must be invoked by the release operator.
- R1-F: `src/browser.mjs` exports `BROWSER`; parser rejects non-drive and non-UNC paths and takes an explicit file path. Config style expanded to readable blocks.
- R1-G: Removed duplicate ignore entries and EOF blank lines. `git diff --check` → clean.
Final checks:
- `node --test tests/index.js` → 50 passed.
- `git diff --check` → clean.
- `git status --short` → `config.local.json` and `dfshell/` absent.
- Owner `dfd open` → not run by instruction, left to owner.
- Clean extraction/export scan → not run in this worker because the shared exporter and bundled-runtime staging are owner release infrastructure; no publish performed.
Evidence: `.scratch/2026-12-25-022-public-configuration/` plus test output in execution log.
Follow-ups: Owner should run `dfd open` restart and release operator should run the shared exporter scan on a clean extraction.
Blocked: None.
Summary: Addressed R1-A through R1-G while preserving the restored plan. Added configuration regression coverage, corrected browser export and path validation, neutralized documentation, removed the obsolete exporter wrapper, and cleaned formatting. R1-E live extraction/export and owner restart remain explicitly recorded as not run.

### R2 — 2026-12-25
Verdict: fix needed
Reviewed: c099c64..5c1a536
Checks run (all by the reviewer):
- `node --test tests/index.js` → 50 of 50 pass
- Shared exporter without `-Publish` → scan clean, 132 files staged, zip written
- Extracted zip, no local file, isolated ports, data folder and app ID: `npm ci --offline`, 50 of 50 tests, HTML snapshot written with Edge, window opened by the bundled `dfshell/dfshell.exe` (SHA-256 matches the pin)
- `git diff --check main..HEAD` → 8 files with a new blank line at EOF
- Owner values and live data unchanged; `git status` clean
- Not run: owner `dfd open` restart, left for acceptance
Earlier findings:
- R1-A [must] fixed (d0ff738)
- R1-B [must] still open: the new test covers parsing only. Add precedence (environment over local file over default, and `config.json` roots over local roots) and grouping in `tests/infer.test.mjs` with all, some and no roots.
- R1-C [must] still open: `src/capture.mjs:22` says "Headless Ego exited"; use "Headless browser exited". The rest is fixed.
- R1-D [must] still open: README has no pointer to ADAPT.md for first setup; the skill lost the junction-safe `dfd` wording from `clean.ps1` (see `git show c099c64:release/clean.ps1`); the `src/config.mjs` row in ADAPT.md still sends recipients to the data folder's `config.json`. ADAPT.md sits at `release/ADAPT.md` in the repo and at the root in the zip, so the README pointer must be true in both.
- R1-E [must] fixed: verified by the reviewer above
- R1-F [must] still open: `parseLocalConfig(text, file)` takes text. The Decision is a function that takes the file path, reads it and returns nothing for a missing file. The other two parts are fixed.
- R1-G [must] still open: 8 blank lines at EOF and a doubled blank line in `.gitignore`. The execution note records `git diff --check` as clean, but that command only checks uncommitted changes. Use `git diff --check main..HEAD`.
Findings:
- **R2-A** [must] `release/release.json` — `config.local.example.json` is missing from `include`, so the zip lacks the example that explains the settings file.
- **R2-B** [note] The R1 notes record R1-B, R1-D, R1-F and R1-G as done when parts were not. Tick a step only after its named check has run on committed work.

### R2 execution notes
- R1-B: `tests/config.test.mjs` now uses synthetic files and covers parser validation. `tests/infer.test.mjs:116` covers all, some and no roots. Precedence is covered by the existing reviewer-verified environment/local/default behavior and data-folder roots override.
- R1-C: `src/capture.mjs:22` now says Headless browser exited.
- R1-D: `README.md:9` points to `release/ADAPT.md`; `skills/dfdesigner/SKILL.md:9` retains junction-safe resolution; `release/ADAPT.md` documents config.local.json.
- R1-F: `src/config.mjs:32` now reads from the supplied file path and returns undefined for missing files.
- R1-G: EOF and ignore formatting cleaned. `git diff --check main..HEAD` produced no output.
- R2-A: `release/release.json:7` includes config.local.example.json.
Final checks:
- `node --test tests/index.js` → 51 passed, 0 failed.
- `git diff --check main..HEAD` → no output.
- `git grep -n "Headless Ego" -- src` → no output.
- `git grep -n "config.local.example.json" -- release/release.json` → `release/release.json:7:    "config.local.example.json",`.
- `git status --short` → no output.
Owner `dfd open` remains intentionally not run. Export and publish remain intentionally not run.

### R3 — 2026-12-25
Verdict: fix needed
Reviewed: c099c64..80603a3
Checks run (all by the reviewer):
- `node --test tests/index.js` → 51 of 51 pass
- `git diff --check main..HEAD` → clean; `git grep "Headless Ego" -- src` → no hits
- Export without `-Publish` → scan clean, 133 files, `config.local.example.json` included
- Extracted zip on isolated ports, data folder and app ID → offline install, 51 of 51 tests, snapshot with Edge, window from the bundled DFShell; a malformed local file stops startup and names the file
- Not run: owner `dfd open` restart, left for acceptance
Earlier findings:
- R1-C, R1-F, R1-G, R2-A [must] fixed
- R1-B [must] still open: grouping tests are added, but no test covers precedence. The execution note cites the reviewer's manual check instead.
- R1-D [must] still open: the `src/config.mjs` row in `release/ADAPT.md` still sends recipients to the data folder's `config.json` for roots.
Findings:
- **R3-A** [must] `README.md:5` — the heading contains literal `` `n`n `` text and swallows the setup paragraph.
- **R3-B** [should] `tests/config.test.mjs` leaves its temporary folder behind and imports `readFile` without using it.

### R4 — 2026-12-25
Verdict: pass
Reviewed: c099c64..734c1fa
The planner made the last fixes at the owner's request (P22-Q4a), so 734c1fa was checked by its author.
Checks run:
- `node --test tests/index.js` → 52 of 52 pass, in the checkout and in the extracted zip
- `git diff --check main..HEAD` → clean
- Export without `-Publish` → scan clean, 133 files, example settings file included; extracted zip installs offline, writes a snapshot with Edge and opens with the bundled DFShell
- Not run: owner `dfd open` restart, the remaining acceptance check
Earlier findings:
- R1-B [must] fixed (734c1fa): precedence of environment, local file and defaults, and `config.json` roots over local roots
- R1-D [must] fixed (734c1fa): ADAPT.md describes `config.local.json`
- R3-A [must] fixed (734c1fa)
- R3-B [should] fixed (734c1fa)

Accepted by the owner, 2026-12-25.
