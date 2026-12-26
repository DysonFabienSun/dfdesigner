# P30 — Folder buttons in the header, and a handoff rule for agents

Status: done
Base: 49b6063
Created: 2026-12-26 · Approved: 2026-12-26

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/030-folder-header` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The owner can see which folder a pass refers to and open it with one click, in both header modes. When the finished files are stored outside the pass, the header names and opens that folder. Agents learn to hand over finished files from the place they will be used, and get a short menu of what a board can do.

## Context
- `src/ui/viewer.js` `header()` builds one `.pass-path` button. Click copies `pass.path`; Ctrl+click posts to `/api/pass/<id>/open-folder` (added in 49b6063). `pass.path` is always the pass folder, including while a single file is focused.
- Compact mode shows only `Copy path` (`.path-short`). The full path is in its tooltip.
- Ctrl state is tracked in `src/ui/viewer.js` (`setCtrlHeld`), `src/ui/app.js` (two listener groups and the `dfd-ctrl` message) and `src/ui/inject.js` (`dfd-ctrl`). Nothing else uses it. The `event.ctrlKey` test in `src/ui/lightbox.js` is unrelated.
- `src/pass.mjs` `readManifest` validates `pass.yaml` (`title`, `items`). `inspectPass` returns selected fields, and `passDetails` in `src/server.mjs` spreads them into `GET /api/pass/<id>`.
- `inspectPass` also runs for every pass in `GET /api/passes` (259 registered on the owner's machine), so it must not gain disk checks on other folders.
- `openExplorer` in `src/explorer.mjs` opens a folder and honours `DFD_EXTERNAL_OPEN_LOG`. The separate `/explorer` route serves Darkroom's registered board actions.
- Second consumer: Darkroom uses `--explorer-manifest` and the `/explorer` route. It is protected because this plan changes neither. `tests/explorer.test.mjs` would disprove that.
- Existing `pass.yaml` files: 21 of the 259 registered passes have one, using only `title` and `items`. Older DFDesigner versions ignore unknown keys.
- `src/watch.mjs` does not reload on `pass.yaml` changes. `dfd show` refreshes the pass.
- Why: in the 2026-12-26 forum-post chat an agent showed copies of finished screenshots, so opening the folder led to the copies. The final set was then given only as paths in chat. `skills/dfdesigner/SKILL.md` never mentions opening folders.
- Design reference: D7, `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/07-folder-header/board.html`. Its `assets/mock.css` and `assets/mock.js` hold the sizes and icon paths.

## Decisions
- Q1 Expanded header: `Open folder` and `Copy folder path` buttons, icon and text, 24 px high, directly after the path (owner: D7-Q1a). They sit next to the folder they act on.
- Q2 Compact header: `Open folder` and `Copy folder path`, both with icon and text, 32 px high (owner: D7-Q2b). No guessing what a button does.
- Q3 Labels: `Files` and `Board`; 文件 and 画板 (owner: D7-Q3b). They apply to every pass, including one with only images.
- Q4 Files folder: a new optional `pass.yaml` key, `files`, holding one folder. It is absolute on a local drive, or relative to the pass folder. Without it, nothing about the pass changes.
- Q5 One target: both buttons act on the files folder when `files` is set, otherwise on the pass folder. They never fall back from one to the other.
- Q6 Lines: with no `files`, or when it resolves to the pass folder, there is one path line without a label. Otherwise the `Files` line comes first with the buttons, and the `Board` line below shows the pass folder. Clicking either path copies that path.
- Q7 Missing: if the files folder does not exist, is a file, or cannot be read, the line shows `Folder not found` (找不到文件夹) in the attention colour and `Open folder` is disabled. Copying still works. In compact mode the disabled button's tooltip starts with `Folder not found`.
- Q8 Invalid: a `files` value that is not a non-empty string, or resolves outside a local drive (such as a network path), makes the file invalid like any other bad key: the existing `Invalid pass.yaml` notice.
- Q9 The server resolves and checks the folder again on each click. The browser never sends a path. Only directories are opened, never files.
- Q10 A failed open flashes `Not opened` for 900 ms on the button, and copying flashes `Copied`. An icon-only button shows ✓ or ✕ and updates its accessible name. Buttons keep their width while flashing.
- Q11 Ctrl+click and all Ctrl tracking are removed (owner, in chat). The buttons replace them.
- Q12 Narrow panes: at 640 px or less the expanded buttons become icons. The compact header drops the project, then the time, then the text of both buttons.
- Q17 Alignment: the label, path, `Folder not found` text and button text in a row share one text baseline (owner's note on D7). Centring them leaves the labels 1 to 1.5 px off, because the interface and mono fonts have different metrics. `assets/mock.css` ends with the working rule, including the empty text that gives icon buttons a baseline.
- Q13 No Open folder button inside board HTML (owner, in chat). Darkroom's existing buttons stay.
- Q14 Paths keep their current forward-slash form.
- Q15 Skill, handoff rule: drafts go in a pass. Finished files go in one folder where they will be used, holding only those files, and the agent runs `dfd show` on that folder instead of copying them into a pass. If a board presents them, set `files` in its `pass.yaml` and run `dfd show` again. Don't set `files` on a draft whose pictures differ from the ones in that folder. Large build folders, such as icon frames, get a board instead.
- Q16 Skill, capability page: `skills/dfdesigner/reference/what-boards-can-do.md`, at most 80 lines, linked from `SKILL.md`. It opens by saying these are ideas, not requirements, and that a board should look like whatever suits the subject. Each entry says when it helps and gives the smallest markup or the starter that shows it. Entries: options and a default; a text answer; options side by side; a preview that follows a choice; preview-only switches and sliders (not saved, so make the choice a question if the agent needs the value); before and after; GIF and video; several items or extra files in one pass; links to websites; the files folder.

## Constraints
- The app still never writes to, moves or deletes files in a pass or files folder.
- No change to `selections.yaml`, the starters' behaviour, `pass.path`, pass IDs, or Darkroom's Explorer actions.
- No new dependency. The compact header stays 57 px high.
- All new interface text goes through `src/ui/i18n.js` and `localized()`.
- No owner paths or names in the skill, guide or tests.

## Steps
- [x] S1 Add `files` to `readManifest` and return it from `inspectPass` without a disk check. Add a resolver that `passDetails` uses to return `files: { path, missing }`, omitted when unset or equal to the pass folder. Point `/open-folder` at the same resolver. Add cases to `tests/pass.test.mjs` for absolute, relative, same-folder, missing, a file instead of a folder, wrong type and network path. Check: `node --test tests/pass.test.mjs tests/explorer.test.mjs`.
- [x] S2 Rebuild the header's path area per Q1–Q3, Q5–Q7, Q10 and Q12 in `viewer.js`, `app.css` and `i18n.js`. Remove the Ctrl code from `viewer.js`, `app.js` and `inject.js`, and the unused strings. Check: `node --test tests/i18n.test.mjs`; `git grep -nE "ctrlHeld|CtrlHeld|dfd-ctrl|openPath" src` → no matches.
- [x] S3 Update `SKILL.md` (Q15 and the `files` key), add the capability page (Q16). Check: every markup example in the page works in a scratch board.
- [x] S4 Update `SPEC.md` (pass.yaml, header, fold and Window sections), `README.md`, `README.zh-CN.md`, both guides, and recapture `assets/readme/viewer.png` and `viewer.zh-CN.png` with the same content and size as now. Check: `node --test tests/guide.test.mjs`; `git grep -nE "Copy path|Ctrl\+click|复制路径" -- README* SPEC.md guide` → no matches.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fixture server with `DFD_EXTERNAL_OPEN_LOG`: Open folder on a plain pass logs the pass folder. With `files` set it logs the files folder. After that folder is renamed, a click logs nothing and shows `Not opened`; after `dfd show`, the line shows `Folder not found` and the button is disabled.
- [x] `POST /open-folder` without the viewer's origin still returns 403, and a path in the request body is ignored.
- [x] Copy buttons put the folder shown in their tooltip on the clipboard, in both modes. Clicking the Board path copies the pass folder.
- [x] Expanded and compact headers match D7 (with Q1a, Q2b and Q3b selected) with no `files`, with `files`, and with it missing, in English and Chinese, at 1160, 620 and 400 px pane widths. The header never scrolls sideways.
- [x] In every expanded state above, the text baselines within a row differ by at most 0.5 px, measured in the page. `.scratch/2026-12-26-030-folder-header/align.mjs` shows the method.
- [x] Folding the header and switching language keep the board loaded, with its scroll position and picks.
- [x] With a badge, a Back link and a `pass.yaml` notice present, the compact header still fits at 620 px.
- [x] A fresh agent given only the skill and three finished PNGs in a folder, asked to "show me the final screenshots", shows that folder without copying it.
- [x] Captures under `.scratch/2026-12-26-030-folder-header/`.

## Out of scope
- A shared widget kit, saved slider values, and checking board markup in `dfd show`.
- DFDesign's `design/passes.md`, which tells agents never to show a `final/` folder. The planner changes it on a DFDesign branch after acceptance, allowing a small finished set and pointing to Q15.
- Version bump and release.

## Execution notes

Baseline: `6597989`, 2026-12-26. Clean `main`, one approval commit after Base `49b6063`. Confirmed the pass-only path and Ctrl handling in the existing header and route. `node --test tests/pass.test.mjs tests/explorer.test.mjs tests/i18n.test.mjs tests/guide.test.mjs` passed 9 of 9 before edits.

- S1: `418e685`. `node --test tests/pass.test.mjs tests/explorer.test.mjs` passed 8 of 8. Covered absolute, relative, same-folder, missing, file, wrong-type and UNC values. Darkroom's separate route retained its coverage.
- S2-A: `45742c8`. `node --test tests/i18n.test.mjs` passed 2 of 2. `git grep -nE "ctrlHeld|CtrlHeld|dfd-ctrl|openPath" src` returned zero matches.
- S3: `340107d`. The scratch board loaded the capability page's HTML examples and manifest. Verified the default, changed choice, saved text, image/GIF loads, video readiness, link destination, item order and Files destination.
- S4: `087f14b`. `node --test tests/guide.test.mjs` passed 1 of 1. The old-label search in both READMEs, the spec and guides returned zero matches. Reused the synthetic recipe fixture for both 1920 × 1200 screenshots.
- S2-B: `7f9f57a`. Visual inspection at 400 px found a visible fit badge could overlap the expanded folder actions. Adjusted the existing badge wrap breakpoint and verified no overlap across the final capture matrix.

### Final checks

All checks below used code commit `7f9f57a`.

- `node --test tests/index.js` passed 69 of 69.
- In the isolated fixture, Open folder logged the plain pass folder and then the configured Files folder. Renaming the Files folder left the log unchanged and flashed **Not opened** at the same button width. A normal `dfd show` refreshed the open native DFShell viewer and displayed **Folder not found** with Open folder disabled.
- `POST /open-folder` with no viewer Origin returned 403. With the viewer Origin and a different path in the body, the log recorded the registered pass folder.
- In expanded and compact mode, the clipboard matched the Copy folder path tooltip. Clicking the Board path copied the pass folder.
- Ego/CDP captured 36 D7 header states across both languages, both header modes, three folder states and widths of 1160, 620 and 400 px. Expanded actions were 24 px, compact actions 32 px and the compact header 57 px. Every header fit horizontally. Badge and folder action bounds did not intersect.
- The in-page baseline probe measured a maximum difference of 0 px across all expanded rows.
- Folding and changing language preserved the same board document, its scroll offset and its saved choice.
- The Chinese compact header fit within 620 px with the width badge, Back link and invalid manifest notice visible together.
- Fresh Orca Codex session `ctx_1c771f81ba79` used the skill and three PNGs to show their original folder. Its fixture shim added `--no-window`. The isolated registry held exactly one pass and the fixture contained exactly the original three PNGs. The earlier CLI session was blocked by its shell sandbox before accessing the fixture.
- Final README recaptures matched the committed PNGs byte for byte. Both are 1920 × 1200.

**Evidence:** `.scratch/2026-12-26-030-folder-header/` contains `tests.log`, `accept.log`, 36 header captures and the crowded header in `qa-VIcLQf/`, the native refresh in `native-icqFxY/after-show.png`, `handoff-result.log`, and `readme-captures/`.

**Follow-ups:** The planner owns the separate DFDesign `design/passes.md` change after acceptance.

**Blocked:** None.

**Summary:** Added a shared server folder resolver and the two localized header actions. The header displays separate Files and Board paths when configured and keeps copying available when the Files folder is missing. Updated the skill, guide, spec and README screenshots. S2 required a second commit to keep the width badge clear of folder actions at narrow widths.

### Response to R1 — 2026-12-26

- R1-A [must] fixed in `1b05e3c`. Folder action tooltips show the localized action and path, or the localized missing-folder message and path for disabled Open folder. The Ego/CDP probe failed before the fix on the path-only Copy tooltip. Against `4f95cbe`, it passed all 36 header states, checked that both icon-only modes relocalize the same buttons on a language switch, and confirmed the clipboard still receives the path. Results and refreshed header captures are in `.scratch/2026-12-26-030-folder-header/r1/tooltips.log` and `r1/qa-hpECmQ/`.
- R1-B [must] fixed in `4f95cbe`. Centered marker 6 under the folder button pair at 81.0% of the English header crop and 81.5% of the Chinese crop. At `4f95cbe`, the pixel probe and Ego/CDP rendering agreed with both positions. Measurements and both guide captures are in `.scratch/2026-12-26-030-folder-header/r1/marker.log` and `r1/guide-captures/`.
- R1-C [note] Follow-up: recheck the open target when an already displayed pass manifest becomes invalid.
- `node --test tests/i18n.test.mjs tests/guide.test.mjs` against `4f95cbe` passed 3 of 3. The review's searches returned zero matches and `git diff --check main..HEAD` was clean.

## Review

### R1 — 2026-12-26
Verdict: fix needed
Reviewed: 49b6063..bf14776
Checks run:
- `node --test tests/index.js` → 69 pass, 0 fail (run by the reviewer; the diff touches tests)
- `git grep -nE "ctrlHeld|CtrlHeld|dfd-ctrl|openPath" src` and `git grep -nE "Copy path|Ctrl\+click|复制路径" -- README* SPEC.md guide` → no matches (reviewer)
- `git diff --check main..HEAD` → clean; no owner paths or names in added lines (reviewer)
- 36 header captures and the crowded header compared with D7 → match in layout, sizes and labels (reviewer; `.scratch/2026-12-26-p30-review/sheet.html`)
- Second consumer: Darkroom's `/explorer` route and `src/explorer.mjs` are unchanged, and `tests/explorer.test.mjs` passes (reviewer)
- Open-folder targets, 403 guard, clipboard, baselines, fold and language, native refresh, capability examples and the fresh-agent handoff, accepted from Execution notes at 7f9f57a
- Not run: opening the real File Explorer. The fixture logs the target instead.
Findings:
- **R1-A** [must] `src/ui/viewer.js` `folderAction`: the tooltip holds only the path. Once the buttons shrink to icons, both tooltips are identical, so nothing visible tells them apart. D7 shows `<action>: <path>`, and `Folder not found: <path>` when disabled. Expected: the same, in both languages, following a language switch.
- **R1-B** [must] `guide/en/guide.html` and `guide/zh-CN/guide.html`: marker 6 is still at `left:90.1%`, under Copy folder path alone, while its legend names both buttons. Expected: centred under the pair in each language's screenshot (about 81% in English; measure the Chinese one).
- **R1-C** [note] If `pass.yaml` becomes invalid while a pass with `files` is open, Open folder uses the pass folder until the next `dfd show`, although the header still names the Files folder. Rare; follow-up idea.

### R2 — 2026-12-26
Verdict: pass
Reviewed: bd3e329..c694a0e
Checks run:
- `node --test tests/index.js` → 69 pass, 0 fail (run by the reviewer)
- Button positions measured in both README screenshots → centres at 81.0% (English) and 81.5% (Chinese), equal to the markers (reviewer)
- 36-state tooltip probe and language switch, accepted from Response to R1 at 4f95cbe
- Not run: opening the real File Explorer; left to the owner
Earlier findings:
- R1-A [must] fixed (1b05e3c), verified in the diff and by the recorded probe
- R1-B [must] fixed (4f95cbe), verified by measurement
- R1-C [note] added to the index as F13
Findings: none

Accepted by the owner, 2026-12-26.
