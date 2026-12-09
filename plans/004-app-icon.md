# P4 — App icon
<!-- File plans/004-app-icon.md; ID P4. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 720e37a
Created: 2026-12-09 · Approved: 2026-12-09

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
DFDesigner shows its own DFS icon (coral, rotated pen nib) as the favicon of its window, and wherever else the UI names the app, built from the DFDesign generator rather than drawn by hand.

## Context
- Icon decided in the art library: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/icon-themes/dfdesigner/` (D0–D1b). Merged into DFDesign main at `4f47a05`: `design/tokens.json` `color.app.dfdesigner` (main #F08A5D, dark #24130D, tuft #FFAA80, motif `pen`) and the `pen` motif in `design/generate/mascot.mjs`.
- Build tool: `python "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/design/generate/build-icons.py" <outDir> dfdesigner` writes `dfdesigner-<px>.svg` and `.png` for 16, 20, 24, 32, 48, 256 and a multi-frame `dfdesigner.ico`, then checks frame centring and writes `check-sheet.png`. It renders with headless Edge (render tooling only; nothing is shown to the owner). Pillow 12.1.0 is installed.
- The UI shell is `src/ui/index.html` (title `DFDesigner`, no icon link); static UI files are served from the `uiFiles` map in `src/server.mjs:29-37`. The sidebar header shows the text "DFDesigner".
- Pattern: icons for DFS apps are rolled out per `dfs-icons` (DFDesign `skills/dfs-icons/SKILL.md`); this plan covers only DFDesigner's own use.

## Decisions
- Q1 Assets in the repo: `assets/icon/` holds the build output for `dfdesigner` (six SVGs, six PNGs, the ICO) copied as built, plus a one-line `assets/icon/SOURCE.md` naming the DFDesign commit and command. `check-sheet.png` stays in `.scratch/`.
- Q2 Favicon: `index.html` links `/favicon.svg` (the 256 SVG master, `image/svg+xml`) and `/favicon.ico` (the ICO) as fallback; both served through `uiFiles` from `assets/icon/`.
- Q3 Sidebar header: a 20 px icon (the 20 px SVG) before the "DFDesigner" text, aligned to the text's centre line, 8 px gap.
- Q4 Taskbar: Ego `--app` windows may keep Ego's own taskbar icon regardless of the favicon. Record what the taskbar and window title bar show after a fresh `dfd show`; do not add shortcuts, AppUserModelIDs or registry changes in this plan (follow-up only).

## Constraints
- Generated files are copied, not edited. No change to DFDesign.
- No new runtime dependency.

## Steps
- [x] S1 Build into `.scratch/2026-12-09-004/icon/` with the command in Context, check `check-sheet.png`, copy the outputs per Q1. — check: build exits 0 (centring check passed); `assets/icon/` has 13 files plus `SOURCE.md`.
- [x] S2 Favicon (Q2) and sidebar header icon (Q3). — check: `Invoke-WebRequest http://127.0.0.1:47800/favicon.svg` → 200 `image/svg+xml`, `/favicon.ico` → 200; CDP screenshot of the sidebar header.

## Acceptance checks
- [x] `node --test tests/` → all pass.
- [x] Sidebar header screenshot `.scratch/2026-12-09-004/header.png`, dark theme: 20 px coral pen-nib icon before "DFDesigner", vertically centred on the text.
- [ ] After `dfd stop` and a fresh `dfd show`, the window's favicon is the DFDesigner icon (title bar or app-window icon, whichever Ego shows); the taskbar result is recorded per Q4.

## Out of scope
- Start menu shortcut, custom taskbar identity (AppUserModelID), installer.

## Execution notes

Baseline: `99b1d3e` (2026-12-09), clean `main`. `720e37a..99b1d3e` only adds P4 and indexes it. `node --test tests/` returned 15 passes. The running viewer served `/` with no icon links or sidebar image, and both favicon routes returned 404. `assets/icon/` was absent. DFDesign was clean at `4f47a05`.

- S1 `daba8b7`: `python "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/design/generate/build-icons.py" .scratch/2026-12-09-004/icon dfdesigner` exited 0 with `OK`. All six frames had equal top, bottom, left and right margins. Inspected `icon/check-sheet.png` on light and dark. `assets/icon/` contains 13 byte-identical generated files and `SOURCE.md`.
- S2 `6dcdad4`: `Invoke-WebRequest` against `http://127.0.0.1:47800` returned 200 for `/favicon.svg` (`image/svg+xml`, 1,498 bytes), `/favicon.ico` (`image/vnd.microsoft.icon`, 18,631 bytes), and `/dfdesigner-20.svg` (`image/svg+xml`, 1,410 bytes). `node --check src/server.mjs` and `git diff --check` exited 0.
- Acceptance at `6dcdad4`: `node --test tests/` returned 15 passes, zero failures or skips. `node .scratch/2026-12-09-004/header.mjs` captured the dark header in headless Ego over CDP and measured a 20 × 20 px icon with an 8 px gap and a 0 px vertical centre offset. Visual inspection confirmed the coral pen motif.

Evidence: `.scratch/2026-12-09-004/icon/check-sheet.png`, `.scratch/2026-12-09-004/header.png`. Preliminary isolated-window evidence is in `.scratch/2026-12-09-004/title-bar.png` and `.scratch/2026-12-09-004/taskbar-icon-2.png`.

Follow-ups: The reviewer will run Q4 on the existing DFDesigner Ego profile. Before that handoff, an isolated `dfd stop` and fresh `dfd show` on ports 47940/47941 showed the DFDesigner icon in the title bar and Ego's icon in the Windows taskbar. A custom taskbar identity remains outside P4.

Proposed AGENTS.md rules: Use headless Ego with disposable profiles for UI evidence. Use the existing DFDesigner profile for an approved visible-window check because a new visible profile opens Ego's first-run wizard on the owner's desktop.

Blocked: None for implementation. Q4 acceptance is pending reviewer verification at the coordinator's direction.

Summary: Built and wired the generated DFDesigner icon in the sidebar and as the SVG favicon with ICO fallback. The existing viewer server was restarted on its normal ports. DFDesign and its art library were left untouched. The isolated visible Ego profile opened its first-run wizard, so further visible verification was handed to the reviewer.

## Review

### R1 — 2026-12-09
Verdict: pass
Reviewed: 99b1d3e..95c32a3
Checks run:
- `node --test --test-reporter=tap tests/` at 95c32a3 → 15 passed, 0 failed (run by the reviewer).
- Diff read by the reviewer: `assets/icon/` holds the 13 built files and `SOURCE.md` (DFDesign `4f47a05`, exact command); `src/server.mjs` `uiFiles` now maps module-relative paths and serves `/favicon.ico`, `/favicon.svg` and `/dfdesigner-20.svg`; `index.html` links both icons and shows the 20 px icon in the header (Q1–Q3). Files copied as built; DFDesign untouched.
- Screenshots inspected by the reviewer: `.scratch/2026-12-09-004/header.png` (coral pen-nib icon before "DFDesigner", centred), `title-bar.png` (DFDesigner icon in the Ego app window title bar), `taskbar-icon-1.png` (Ego's own icon in the taskbar).
- Q4 on the owner's existing profile (run by the reviewer): `dfd stop`, then `dfd show` of `art/icon-themes/dfdesigner/passes/01b-pen-coral` → the existing DFDesigner Ego instance (profile `DFS/DFDesigner/ego-profile`) reconnected, no first-run wizard; registry intact (3 passes). Taskbar: Ego icon, as Q4 anticipated.
- ICO centring check (6 frames) and favicon route responses → accepted from Execution notes at daba8b7/6dcdad4.
Findings:
- **R1-A** [note] The taskbar keeps Ego's icon for the DFDesigner window. A custom taskbar identity (shortcut with its own AppUserModelID) is a follow-up idea, not P4 scope.
- **R1-B** [note] The executor's isolated visible run created a new Ego profile and showed the first-run wizard on the owner's screen (as did P1's window checks). Fix proposed as P5 (one shared window profile regardless of `DFD_DATA_DIR`), pending the owner's decision.