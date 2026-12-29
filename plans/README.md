# Plans

Status board for this repository. One plan is `in progress` at a time. Statuses: draft, ready, in progress, review, done, dropped. Standard: DFDesign `standards/plans.md`; IDs `standards/ids.md` (P7 = plan 007, F3 = idea 3).

| ID | Plan | Status | Updated | Note |
|---|---|---|---|---|
| P1 | [Viewer core](001-viewer-core.md) | done | 2026-12-09 | Accepted after R2 |
| P2 | [Sidebar rows stay on one line](002-sidebar-row-fit.md) | done | 2026-12-09 | Accepted after R1 |
| P3 | [Recommended default, right-click deny, clearer selection](003-recommend-and-deny.md) | done | 2026-12-09 | Accepted after R1 |
| P4 | [App icon](004-app-icon.md) | done | 2026-12-09 | Accepted after R1 |
| P5 | [One window profile](005-shared-window-profile.md) | done | 2026-12-09 | Accepted after R1 |
| P6 | [Open command, Start shortcut, crisp icon, scratch grouping](006-open-icon-scratch.md) | done | 2026-12-09 | Accepted after R3 |
| P7 | [Hide empty passes, item first-generated times](007-empty-passes-and-item-times.md) | done | 2026-12-09 | Accepted |
| P8 | [Sidebar time sections](008-sidebar-time-sections.md) | done | 2026-12-09 | Accepted |
| P9 | [Image lightbox](009-image-lightbox.md) | done | 2026-12-12 | Planner-implemented; accepted after owner review |
| P10 | [Consistent sidebar names](010-sidebar-names.md) | done | 2026-12-11 | Accepted after R1 |
| P11 | [Media grid keeps its tiles; small images stay crisp](011-media-grid-fit.md) | done | 2026-12-12 | Accepted after R1 |
| P12 | [An updated DFDesigner never runs on a stale server](012-stale-server.md) | done | 2026-12-12 | Accepted after R1; R1-B → P13 |
| P13 | [Only `dfd open` restarts an out-of-date server](013-restart-on-open-only.md) | done | 2026-12-12 | Accepted after R1 |
| P14 | [Sidebar hierarchy: projects first, app colours, readable names](014-sidebar-hierarchy.md) | done | 2026-12-12 | Accepted on function after R1; type and colour follow-ups → P15 |
| P15 | [Sidebar type, project colours by command, packaged skill](015-sidebar-type-and-project-colours.md) | done | 2026-12-12 | Accepted after R2; R1-B..E fixed by planner |
| P16 | [Own taskbar group; icon keeper exits with its window](016-taskbar-identity.md) | done | 2026-12-12 | Accepted; R1-A fix sent; from DFtawave P5 R1-A/R1-C; written as 015 |
| P17 | [External links open in the owner's main Ego](017-external-links-main-ego.md) | done | 2026-12-12 | Accepted after R1 |
| P18 | [Sidebar: project icons, drag order, band rail](018-sidebar-icons-order-rail.md) | done | 2026-12-12 | Accepted after R2; hover fix by planner |
| P19 | [`dfd show` glows on the taskbar instead of taking focus](019-show-glows-in-background.md) | done | 2026-12-12 | Accepted after R1; visible cases confirmed by owner |
| P20 | [Narrow pane hint](020-narrow-pane-hint.md) | done | 2026-12-16 | Accepted after R4; Q10–Q11 owner revisions to the edge |
| P21 | [Text answers on boards](021-text-answers.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P22 | [Local configuration for a public repository](022-public-configuration.md) | done | 2026-12-25 | Accepted after R4 |
| P23 | [Board starter](023-board-starter.md) | done | 2026-12-25 | Accepted after R4 |
| P24 | [Foldable header and viewer cleanup](024-viewer-cleanup.md) | done | 2026-12-25 | Accepted after R1 |
| P25 | [Keep the open page while the viewer is in front](025-keep-the-open-page.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P26 | [English and Simplified Chinese](026-localization.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P27 | [Tags that match what agents say](027-matching-tags.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P28 | [Getting started guide](028-startup-guide.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P29 | [Install gaps](029-install-gaps.md) | done | 2026-12-25 | Planner-implemented at the owner's request |
| P30 | [Folder buttons in the header, handoff rule](030-folder-header.md) | done | 2026-12-26 | Accepted after R2; R1-C → F13 |
| P31 | [Sidebar, settings, light theme and renaming](031-sidebar-and-settings.md) | done | 2026-12-26 | Accepted after R3; joins 1.5.0; R3-A → F15 |
| P32 | [Pages: screen sizes and version history](032-board-tools.md) | done | 2026-12-27 | Accepted after R2; joins 1.5.0; R2-A → F17 |
| P33 | [Share a copy, and open a dropped page](033-share-and-drop.md) | done | 2026-12-27 | Accepted after R2; joins 1.5.0; R2-A → F19 |
| P34 | [Build and verify the installer ZIP for a GitHub draft](034-agent-installer-ci.md) | done | 2026-12-29 | Accepted after R2 for v1.7.1. R1-B and R1-C → F20 and F21. |
| P35 | [Open a board in DFDesigner from an Orca link](035-open-board-links.md) | done | 2026-12-29 | Accepted after R1. Explicit links select and focus the exact board. Ordinary arrivals preserve the current selection. |

## Ideas
<!-- One line each, numbered F1, F2, … and never renumbered. When promoted, mark it "→ P<N>". -->
- F1 Annotations: click-to-pick notes on HTML elements and x,y pins on images/GIFs, saved next to the pass.
- F2 Point `dfs-design` and the owner's HTML-output rule at `dfd show` instead of `Start-Process`. → done outside the repo 2026-12-09: DFDesign branch `std/dfdesigner-viewer` (34669de, merged) and the owner's CLAUDE.md
- F3 Cosmetics from P1-R1-D: uneven spacing in the mono path line; "Missing" badge wraps in Recent. → P2 (fonts fixed by system install 2026-12-09)
- F4 Show the branch as a muted tag on worktree pass rows (P10-R1-A).
- F5 Cache inferred grouping per registry read if the registry grows large (P10-R1-B).
- F6 Media grid with many items (2026-12-12, 37 files from DFDesign `art/icon-themes/admin/final/`, evidence `.scratch/2026-12-12-tile-grid-squash/`): tiles render about 4:1 instead of 16:10, filename titles disappear, and 16–48 px frames are stretched to fill the tile and blur. Expected: tiles keep their aspect and titles and the grid scrolls; small images show at an integer scale with hard pixels on a neutral ground. Owner: "looks more like a vault in a casino than something I can click on". Agents now show results as a `sheet.html` instead of a build folder (DFDesign `design/passes.md` → Sheets). → P11
- F7 Lightbox fit enlarges small raster images to a whole-number scale with hard pixels, as tiles do (P11-R1-A).
- F8 A server started before an update keeps its startup route table (`uiFiles` in `src/server.mjs`) but serves the new UI files from disk, so a plan that adds a UI module breaks the running viewer: 2026-12-12 after P11 the window showed only the header, because `/pixel-scale.js` returned 404 to the new `viewer.js` (fixed by `dfd stop` + `dfd open`). Options: serve any file under `src/ui/` by name, and/or have `dfd open`/`show` restart a server whose source changed since it started. Until then, a plan that adds a served file says "restart the server" in its acceptance. → P12
- F9 Art inside a DFDesign worktree (`DFDesign-wt/<branch>/art/...`) takes the worktree rule, not the art rule, so it groups as DFDesign / "Art / Icon themes / … / Passes" (P14-R1-B).
- F10 Split drag ordering (`wireProjectOrder`, `wireBandOrder`, `projectInsertion`) out of `src/ui/sidebar.js` if the sidebar grows again (P18-R1-B; 290 lines at acceptance).
- F11 `dfd project` lists a stored non-built-in project without a colour (GP) as `(built-in)` with blank colours; should read `(set)` with `none` (P18-R2-A).
- F12 Board fit scan runs on every attribute or text mutation; throttle or skip when a board mutates every frame (P20-R1-B).
- F13 If `pass.yaml` becomes invalid while a pass with `files` is open, Open folder uses the pass folder until the next `dfd show`, although the header still names the Files folder (P30-R1-C).
- F14 The title bar follows a theme change while the window is open. Needs a DFShell way to update caption colours after launch (P31-Q18).
- F15 Rows in All boards end 15 px left of the Recent cards above them (P31-R3-A).
- F16 Show a page from a running development server (a localhost address) with versions and screen sizes (P32).
- F17 Picks and keys on a second HTML file reached through a link inside a board are ignored until the board is opened again (P32-R2-A).
- F18 `dfd share <folder>` so an agent can hand over a single-file copy (P33).
- F19 A shared copy dropped into DFDesigner cannot script its own frames, because dropped pages have no origin (P33-R2-A).
- F20 Clarify the fixture app ID format in AGENTS.md if approved (P34-R1-B).
- F21 After hosted verification, consider DFDesigner as a source installer example in DFDesign’s release patterns (P34-R1-C).
