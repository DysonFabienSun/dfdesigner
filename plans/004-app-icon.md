# P4 — App icon
<!-- File plans/004-app-icon.md; ID P4. IDs: DFDesign standards/ids.md. -->

Status: ready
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
- [ ] S1 Build into `.scratch/2026-12-09-004/icon/` with the command in Context, check `check-sheet.png`, copy the outputs per Q1. — check: build exits 0 (centring check passed); `assets/icon/` has 13 files plus `SOURCE.md`.
- [ ] S2 Favicon (Q2) and sidebar header icon (Q3). — check: `Invoke-WebRequest http://127.0.0.1:47800/favicon.svg` → 200 `image/svg+xml`, `/favicon.ico` → 200; CDP screenshot of the sidebar header.

## Acceptance checks
- [ ] `node --test tests/` → all pass.
- [ ] Sidebar header screenshot `.scratch/2026-12-09-004/header.png`, dark theme: 20 px coral pen-nib icon before "DFDesigner", vertically centred on the text.
- [ ] After `dfd stop` and a fresh `dfd show`, the window's favicon is the DFDesigner icon (title bar or app-window icon, whichever Ego shows); the taskbar result is recorded per Q4.

## Out of scope
- Start menu shortcut, custom taskbar identity (AppUserModelID), installer.

## Execution notes

## Review
