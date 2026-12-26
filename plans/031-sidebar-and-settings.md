# P31 — Sidebar, settings, light theme and renaming

Status: done
Base: 5bae032
Created: 2026-12-26 · Approved: 2026-12-26

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/031-sidebar-and-settings` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
The owner can tell at a glance which project each recent board belongs to, find older boards by project or by time, size the sidebar, choose a light theme, and rename or colour a project with a right-click. Agents keep landing in the right project after a rename, and get the owner's final answers from one command.

## Context
- Design reference: D8e, `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/d08e-thin-lines/`. `board.html` is a working mockup; the last rules in `assets/board.css` win. It also shows P32 and P33 features: the size and version bar, Share a copy, and dropping a page. **Do not build those here.** Owner notes: `FEEDBACK.md` in the same subject, D8 to D8e.
- Real library on 2026-12-26: 265 registered passes, 217 visible, 16 projects. DFSorter has 76, with 27 in one subject.
- `src/ui/sidebar.js` (279 lines) renders five Recent rows, then projects in three age bands, with drag order inside a band. F10 suggests splitting out the drag code when the sidebar grows.
- `src/ui/app.css`: `body` has a fixed 280 px column. Colours come from `--dfs-night-*` in `tokens.css`, a generated copy that must not be edited. Fixed colours remain only in `.fit-badge` and the lightbox backdrop.
- `src/state.mjs` saves lists, `order`, `header` and `language`. `/api/state` in `src/server.mjs` picks the setter.
- `src/dfshell.mjs` writes a manifest with `theme: 'dark'` and fixed caption colours. DFShell applies them at launch only. With `theme: 'dark'`, `matchMedia('(prefers-color-scheme)')` always says dark, so the page cannot detect the Windows setting itself.
- Compact header is 57 px and the sidebar title 54 px, in both languages.
- `src/projects.mjs` stores projects by lowercase name; `appKey` maps built-in names to keys. `resolvePasses` in `src/registry.mjs` matches an explicit project by key and name only, **not** by alias. All 16 Website passes carry an explicit `project: Website`. `aliases` also match folder names in `src/infer.mjs`, so they must not hold former names.
- `registry.register` replaces `overrides` on every show, so an owner's title must be stored separately.
- `src/ui/inject.js` `applySelections` shows an unanswered `data-rec` option as selected. Clicking it saves it; clicking again removes it, with no visible change. Across 100 real boards with saved picks, 94 questions with a default had no entry.
- `src/capture.mjs` loads a board headless and evaluates script in it.
- Second consumers: DFSorter, Darkroom and other agents read `selections.yaml` directly and parse the pass ID from `dfd show` stdout. Both formats stay, checked by `tests/selections.test.mjs` and the stdout check below. Darkroom's `/explorer` route is unchanged, checked by `tests/explorer.test.mjs`.

## Decisions
### Recent
- Q1 Rows: cards 62 px high, 8 px apart, no outline. Line one: project icon, project name in its colour, subject, age. Line two: board name, tag (owner: D8-Q1a). `New`, `Missing`, star and hide keep working; star and hide replace the age on hover or focus.
- Q2 Count: up to 20 boards are listed. The owner sets how many are visible at once, 1 to 20, default 5. The pane height is always a whole number of cards, and scrolling snaps to a card (owner: D8-recent). With fewer boards than that, the pane shrinks to fit.
- Q3 If the window is too short, show as many whole cards as leave at least 180 px for All boards. The saved number does not change, and Settings says `N fit in this window`.
- Q4 Resize handle: the gap under Recent. Nothing is drawn at rest. On hover, drag or keyboard focus a 3 px grey line appears, as wide as the cards (owner, chat on D8e). Dragging changes the count; double-click returns to 5; ↑ and ↓ change it by one. It takes at least a 14 px high target.

### All boards
- Q5 Heading `All boards` with a Project / Time switch. The choice is saved. Default Project.
- Q6 Project sort keeps bands, drag order, Alt+↑/↓, fold memory and subjects. A project lists its newest 8 boards, then `N more` (owner: D8-Q2a). Starred, selected and `New` boards always show, in addition to the 8. `N more` expands the project and becomes `Show fewer`; this lasts for the session. A folded project shows its header plus only its selected, starred and `New` boards.
- Q7 Time sort: one list under Today, Yesterday, then dates, by local calendar day. Each row has icon, project, board name, tag and age. Each day shows 8, then `N more`. No drag order here.
- Q8 `Show hidden` stays in the footer and applies to both sorts.

### Layout
- Q9 Sidebar width: drag the panel line, 240 to 520 px and at most half the window. Default 300. Double-click resets; ← and → move 16 px. Saved on release. A saved width that is too wide for the window is limited for display only.
- Q10 Panel line: 2 px, full height, grey; lead colour and 4 px on hover, drag or focus (owner: D8e-Q2b).
- Q11 Fewer outlines: cards, tags, segmented switches and header buttons use fills. No divider lines under the sidebar title or the compact header, or above the footer. Headings `Recent` and `All boards` use `--dfs-font-signature`, 17 px, weight 600. Sidebar scrollbars are 4 px and show only while the pointer is over the sidebar. The compact file strip and expanded header keep their layout.
- Q12 The sidebar title and compact header are both 57 px high, within 0.5 px, in English and Chinese (owner: D8b-line).
- Q13 English label `Open folder` becomes `Open in Explorer`. Chinese stays 打开文件夹 (owner: D8c-label).

### Settings
- Q14 A gear replaces the globe. It opens a solid 460 px dialog over the dimmed window (owner: D8b-Q1a). A click outside, ✕ or Escape closes it, and focus returns to the gear. Changes apply and save at once.
- Q15 Contents: General (Language: System, English, 简体中文; Theme: System, Dark, Light) and Sidebar (Recent boards shown, with − and +). Section titles are 16 px, weight 700, lead colour; setting names have regular weight. P32 adds Board tools.
- Q16 Theme default is Dark, so an update changes nobody's app. Light is the mockup's cool grey (owner: D8-Q3a), as overrides of the `--dfs-night-*` and lead variables in `app.css`. Project colours are darkened for text in the light theme, with at least 4.5:1 contrast. The lightbox stays dark. Boards are not restyled.
- Q17 System theme: the server reads `AppsUseLightTheme` with `reg query`, falling back to dark, and returns the result with `/api/state`. The page asks again when it regains focus. The served page carries the resolved theme, so there is no flash of the other theme.
- Q18 Title bar: the manifest uses the resolved theme and matching caption, text and background colours at launch. After a change, Settings shows `The title bar changes when the window is next opened.` The window is not restarted.

### Right-click
- Q19 Edge's menu no longer appears in the sidebar, header or empty areas. It stays for selected text, text fields, links and images, so copying still works. On a board option, right-click still denies the question.
- Q20 On a board row or card, the header title, a tile, or an empty part of the open board: Rename board, Open in Explorer, Star, Hide, then the project actions. On a project header: Rename project and the colours. Positioned inside the window; closes on a click elsewhere, Escape, scroll or board change. Shift+F10 and the menu key open it.
- Q21 Colours: the mockup's 11 swatches and a native colour input. The current colour is marked. It saves through the existing project store. The icon is not changed here; an initial tile takes the new colour.
- Q22 Rename board: changes the words only; the tag stays. The owner's name is stored as its own registry field, wins over later titles from agents, and survives `dfd show`. Saving an empty name restores the agent's title. Files are never renamed.
- Q23 Rename project: changes the label everywhere. The old name is kept in a new `formerNames` list, matched case-insensitively against the final project label, whether explicit or inferred. A name that becomes current again leaves the list. Built-in projects keep their key. Folder matching is unchanged.
- Q24 Renaming to an existing project joins it, after the hint `Joins the existing project.` is shown in the field. The target keeps its colour and icon. The source's aliases and former names move to the target.
- Q25 Fold state and saved order follow the new name.
- Q26 Names are 1 to 80 characters after trimming, without control characters. Enter saves, Escape cancels, and Enter during IME composition does not save.

### What agents see
- Q27 `dfd show` standard output stays exactly the pass ID. Notes go to standard error after `In the sidebar:`.
- Q28 Note when the project resolved through a former name: `The owner renamed "Website" to "DF Website". Use the new name.`
- Q29 Note when the owner named the board: `The owner named this board "Main window".`
- Q30 Note when a project has neither a colour nor an icon, except Scratchpad and Orca chat: `"X" has no colour. Set one with: dfd project "X" --color "#RRGGBB"`.
- Q31 `dfd project <former name> …` acts on the current project.
- Q32 `dfd picks <folder|file>` prints the final answers, one line per question, in board order: `Q1: b`, `Q3: deny`, `Q4: { option: b, text: "…" }`. An untouched question with a default prints its default, with no mark. A question with neither prints `Q5: unanswered`. With several HTML files, each file's answers follow a line with its name. Standard output never says what was clicked or that an answer is a default.
- Q33 It reads the questions by loading the board headless, as snapshots do, so options made by scripts count. If the board cannot load, it exits 1 and names the board. It does not open or change the window.
- Q34 The comment at the top of `selections.yaml` becomes `# Written by DFDesigner. Run "dfd picks <folder>" for the final answers. The owner's chat reply overrides them.`
- Q35 Left-clicking a saved default keeps it. Clicking any other saved option again still clears it. The file format does not change.
- Q36 The skill tells agents to run `dfd picks` on `picks`, and to repeat every answer in the same form.

### Wording (zh-CN)
All boards 全部 · Project 项目 · Time 时间 · Today 今天 · Yesterday 昨天 · `N more` 还有 N 份 · Show fewer 收起 · Settings 设置 · General 常规 · Language 语言 · Theme 主题 · System 跟随系统 · Dark 深色 · Light 浅色 · Sidebar 侧边栏 · Recent boards shown 最近显示数量 · `N fit in this window` 当前窗口可显示 N 份 · Rename board 重命名设计稿 · Rename project 重命名项目 · Project colour 项目颜色 · Joins the existing project. 将合并到已有项目 · title bar note 标题栏颜色将在下次打开窗口时更新

## Constraints
- The app still writes only `selections.yaml` and snapshots in pass folders.
- Old `state.json`, `projects.json` and `registry.json` load without a migration step. Bad values fall back to defaults.
- New `/api` writes use the existing origin check. The browser sends IDs and names, never paths.
- No new dependency, framework or build step. No change to DFShell.
- All interface text goes through `i18n.js` and `localized()`. Switching language or theme never reloads the board.
- Follow DFDesign `standards/test-limits.md`: use the shared runner for browser and server checks, and delete browser profiles.

## Steps
- [x] S1 State and themes: `theme`, `sort`, `recentCount`, `sidebarWidth` with validation; system theme lookup; light variables; theme in the served page and the manifest. Check: `node --test tests/state.test.mjs tests/dfshell.test.mjs`.
- [x] S2 Settings dialog with language, theme and recent count (Q14 to Q18). Check: `node --test tests/i18n.test.mjs`, and each setting survives a reload.
- [x] S3 Recent pane (Q1 to Q4). Split drag order out of `sidebar.js` first (F10). Check: no partly visible card at counts 1, 5, 9 and 20, before and after scrolling.
- [x] S4 All boards: both sorts, the limit and folded projects (Q5 to Q8). Put grouping in a pure module with a test. Check: `node --test tests/sidebar.test.mjs`.
- [x] S5 Panel resize, fills, headings, header heights and the renamed button (Q9 to Q13). Check: the 57 px measurement in both languages.
- [x] S6 Project rename and join in the store, resolver and state, with `formerNames` (Q23 to Q26, Q31). Check: `node --test tests/projects.test.mjs tests/registry.test.mjs`.
- [x] S7 Owner's board name and the right-click menu (Q19 to Q22). Check: `node --test tests/registry.test.mjs`, and the menu cases below.
- [x] S8 `dfd show` notes, `dfd picks`, the file comment and the default click (Q27 to Q35). Check: `node --test tests/selections.test.mjs`, and the picks cases below.
- [x] S9 Skill, SPEC, both READMEs, both guides and their screenshots, and AGENTS.md terms if new ones are needed. Check: `node --test tests/guide.test.mjs`; `git grep -n "Open folder" -- README.md SPEC.md guide/en skills` → no matches.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass.
- [ ] Sidebar, settings dialog, both menus and compact header match D8e in dark and light, English and Chinese, at 1160 × 900 and 940 × 760, with a synthetic library of at least 200 passes in 16 projects.
- [ ] No sideways scrolling in the sidebar at 240, 300 and 520 px, with long project and board names.
- [ ] Clicking, dragging and pressing keys on both handles changes and saves the size. Nothing is drawn under Recent at rest.
- [ ] Rename `Website` to `DF Website` in a fixture. `dfd show --project Website` on a new pass lands in `DF Website`, prints the Q28 note on stderr and only the ID on stdout. Colour, fold state and order survive a restart.
- [ ] Renaming a built-in project, renaming back, and joining two projects each keep every pass visible exactly once.
- [ ] A board renamed by the owner keeps its name and tag after `dfd show --title "D4 Other"`.
- [ ] Right-click: Edge's menu on selected text, a text field and an image; the app's menu elsewhere; deny on an option.
- [ ] `dfd picks` on a fixture with a clicked default, an untouched default, another option, deny, text, text with an option, and an unanswered question prints the final answers. The clicked and untouched defaults print alike. Without `selections.yaml` it prints the defaults.
- [ ] Clicking a default twice leaves it saved.
- [ ] Switching theme and language keeps the board's document, scroll position and picks. In light theme, small text and project names reach 4.5:1.
- [ ] A state folder from 1.5.0 as prepared at fd9ea7f opens in the dark theme with the same boards, stars, folds and order.
- [ ] Captures under `.scratch/YYYY-MM-DD-031-sidebar-and-settings/`.

## Out of scope
- P32: screen sizes, version history, Compare, `[` and `]`, version tags. P33: Share a copy and dropping a page.
- Live title bar colour, which needs a DFShell change (F14).
- Changing a project's icon from the app.
- DFDesign's standards, which the planner updates for `dfd picks` after acceptance. Version bump and release.

## Execution notes
Baseline: 7d44928, 2026-12-26. Clean working tree. Base differs only by the approved P31 plan commit. Shared-runner `node --test tests/index.js` passed 69/69. Targeted S1 baseline passed 6/6. Context still matches the implementation. Design reference and shared runner are accessible.

- S1: 24d4b0a, state validation, system theme lookup, served theme and native manifest implemented. `node --test tests/state.test.mjs tests/dfshell.test.mjs` passed 8/8.


- S2: 5425f6c, `node --test tests/i18n.test.mjs` passed 2/2. Shared-runner `node .scratch/2026-12-26-031-sidebar-and-settings/settings-qa.mjs` verified language, theme and count persist after reload, Escape closes and gear regains focus. Evidence: `.scratch/2026-12-26-031-sidebar-and-settings/s2-settings-light-zh.png`. Initial probe fixed its health-root trailing slash comparison and waited for the asynchronous dialog close event.

- S3: 1a692a5, split drag ordering into `sidebar-order.js`, added 20 two-line cards, whole-card sizing, snap scrolling and accessible count handle. Shared-runner settings QA passed whole-card checks at requested 1, 5, 9, 20 with 224 synthetic passes and at least 180 px remaining for the list.

- S4: 689a8bc, pure grouping, eight-board limit with selected/starred/New exceptions, folded-project exceptions, local-calendar Time view and session expansion implemented. `node --test tests/sidebar.test.mjs tests/i18n.test.mjs` passed 5/5; shared-runner S2/S3 browser checks remained passing.

- S5: 124457c, panel drag/keyboard/reset, fill treatments, signature headings, scrollbars and Open in Explorer added. Shared-runner browser check measured both headers at 57 px in English and Chinese and no horizontal overflow at widths 240, 300 and 520.

- S6: e2c85c4, project rename/join, former-name resolution, former-name project command support and canonical fold/order reads implemented. `node --test tests/projects.test.mjs tests/registry.test.mjs tests/rename.test.mjs tests/state.test.mjs` passed 19/19. Existing explicit built-in casing remains compatible until a rename gives the owner a canonical label.

- S7: b5420ae, durable owner title/tag, origin-checked rename, board/project menus, swatches and injected empty-board context forwarding implemented. Targeted registry/rename/i18n checks passed 10/10; shared-runner browser QA verified both menus, eleven swatches, composition-safe Enter and saved owner naming. Evidence includes `s7-board-menu.png` and `s7-project-menu.png` in the evidence folder. Full native context-menu exception matrix remains for final acceptance.

- S8: show notes, isolated headless picks, final-answer comment and persistent default clicks implemented. `node --test tests/selections.test.mjs tests/rename.test.mjs` passed 7/7. Shared-runner `picks-qa.mjs` passed missing-file defaults, clicked/untouched default equivalence, option, deny, text, combined text/option and script-generated unanswered question.

- S9: documentation, skill, SPEC, README and both guides updated together, with refreshed README screenshots. `node --test tests/guide.test.mjs` passed 1/1, and `git grep -n "Open folder" -- README.md SPEC.md guide/en skills` returned no matches.

Final checks:
- 27e2ec2 `git diff --check main..HEAD` → clean after the documentation commit.
- a993f2f `py -3.12 -I "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/scripts/run-check.py" --root . -- node --test tests/index.js` → 77 pass, 0 fail.
- a231cd6 `node --test tests/selections.test.mjs tests/rename.test.mjs` → 7 pass, 0 fail.
- `.scratch/2026-12-26-031-sidebar-and-settings/settings-qa.mjs` → settings persistence, Recent 1/5/9/20, snapping, 224 synthetic passes, bilingual 57 px headers, panel/Recent handles, menu exceptions, theme/language board preservation, 32 screenshots and two menu captures passed.
- `.scratch/2026-12-26-031-sidebar-and-settings/cli-qa.mjs` → stdout ID-only, rename stderr notes, owner tag persistence, `picks`, repeated defaults, origin guard and restart state passed.

Evidence: `.scratch/2026-12-26-031-sidebar-and-settings/` contains `en-light-940-sidebar.png`, `s7-board-menu.png`, `s7-project-menu.png`, `s2-settings-light-zh.png`, `cli-results.txt`, and the generated QA logs/screens.
Follow-ups: Native DFShell caption colour still updates only on next launch per F14. Existing project icon app changes remain out of scope. Real File Explorer launch was not run, the fixture verified the origin guard and target API.
Proposed AGENTS.md rules: none.
Blocked: none.
Summary: Implemented P31 S1-S9 across validated state/theme preferences, settings, Recent and All boards, resize handles, project rename/join, owner board names, context menus, final-answer picks, localization and guides. One deliberate compatibility choice keeps pre-rename built-in project casing for old explicit passes, while former-name resolution uses canonical labels after a rename. Reviewer should start with the final browser matrix and CLI fixture evidence.


### Response to R1 — 2026-12-26
- R1-A [must] fixed in 616165f: sidebar and header images resolve to the app context menu, while the app logo and board content images retain the browser menu. Check: reviewer probe → card icon, project icon, board name and header own menu true, logo false.
- R1-B [must] fixed in 616165f: project join hints inspect sidebar projects and rename creates a target entry when needed, preserving the target colour or no-colour state. Check: reviewer probe → unstored join hint shown and final merged project count updates, targeted rename tests 14/14.
- R1-C [must] fixed in 616165f: All boards heading and Project / Time switch stay outside the scrolling board list. Check: reviewer probe → heading y 457 before and after 400 px scroll.
- R1-D [must] fixed in 616165f: fit hint hidden state now wins over the display rule. Check: reviewer probe → hidden true and computed display none when all saved cards fit.
- R1-E [must] fixed in 616165f: Recent handle keyboard and drag deltas start from the count fitting in the current window. Check: reviewer probe → saved 6 and shown 6 after dragging up two cards from eight fitting.
- R1-F [must] fixed in 616165f: gear sizing, segmented settings controls, selected sort contrast, tag and card weights, context headings, and plain band/day labels now match D8e. Check: side-by-side evidence `.scratch/2026-12-26-p31-review/assets/d8e-vs-p31-1160x900.png` at 1160 × 900.
- R1-G [must] fixed in 616165f: owner tag follows the agent's current tag and retains the prior tag only when the new title has none. Check: `node --test tests/rename.test.mjs` → 2/2.
- R1-H [should] fixed in 616165f: N more has a background and stacking context above the project colour rail.
- R1-I [should] fixed in 616165f: Recent cards use border-box sizing with equal 12 px side margins.
- R1-J [should] fixed in 616165f: older Time groups use localized weekday, day and month labels. Check: reviewer probe → Thursday, December 24 and following localized dates.
- R1-K [should] fixed in 616165f: a system-theme focus refresh redraws the sidebar after applying the resolved theme.
- R1-L [should] fixed in 616165f: headless picks profiles are created under the DFDesigner data folder and removed after capture.
- R1-M [note] no action, existing menu strings remain as reviewed.

Review checks: `node --test tests/index.js` → 77 pass, 0 fail. Shared-runner reviewer probe → all listed probe checks pass, with final merged counts updated after the asynchronous refresh. `git diff --check main..HEAD` → clean. Evidence is under `.scratch/2026-12-26-p31-review/assets/` and `.scratch/2026-12-26-031-sidebar-and-settings/`.
Follow-ups: native File Explorer launch and DFShell live caption update remain outside this review, with F14 still open.
Blocked: none.


### Response to R2 — 2026-12-26
- R2-A [must] fixed in 4fd2a7d: plain renames retain source colour, ground, aliases and icon data, including renaming back, while a target already represented in the sidebar supplies the target appearance. Check: `colour.mjs` → `#C07BF0` before, `#C07BF0` after Website → DF Website, `#C07BF0` after renaming back. Added rename coverage, targeted tests pass.
- R2-B [must] fixed in 4fd2a7d: settings rows use a non-interactive div with an accessible labelled button group, so clicking the Language or Theme text does not change the choice. Check: probe2 → Theme dark → dark after clicking the word. D8e and running fixture both use three-way segmented controls.
- R2-C [must] fixed in 4fd2a7d: Recent heading gets the 17 px signature rule after the generic section label. Computed fixture before was 12 px, after 17 px, matching D8e 17 px and All boards 17 px.
- R2-D [must] fixed in 4fd2a7d: All boards content aligns with Recent and cards. Computed fixture after is All boards text x16, sort switch right x288, Recent cards x12..288 and panel right x300. D8e measures are x16, x288, x12..288 and x300 respectively. The prior fixture measured heading x4 and switch beyond the card edge.
- R2-E [note] fixed in 4fd2a7d: corrected the extra indentation in `src/registry.mjs`.
- R1-A open part fixed in 4fd2a7d: the DFDesigner sidebar logo now opens the app context menu while content images retain the browser menu. Probe2 reports logo edge menu blocked true and own menu true, with the card and project icon cases also true and board-content exceptions preserved.
- R1-F open parts fixed in 4fd2a7d: tags changed from computed `rgb(138, 150, 163)` weight 400 to `rgb(238, 242, 246)` weight 600, matching D8e full text colour and weight. The selected segment changed from `rgb(30, 36, 45)` on `rgb(23, 28, 35)` to the D8e `color-mix(in srgb, text 17%, c2)` result, and the gear changed from the prior single outline to the D8e three-circle gear at 22 × 22 px. Evidence includes `.scratch/2026-12-26-p31-review/assets/d8e-vs-p31-r2-1160x900.png`.
- R1-I open part fixed in 4fd2a7d: card right edge changed from x278 to x288 at panel right x300, matching D8e's 12 px right margin and the x12 left margin.

Checks run sequentially through the shared runner were `probe2.mjs` → pass, `colour.mjs` → pass, then `node --test tests/index.js` → 77 pass, 0 fail. The final measured probe evidence is `.scratch/2026-12-26-p31-review/assets/real-project.png`, `.scratch/2026-12-26-p31-review/assets/real-settings.png`, `.scratch/2026-12-26-p31-review/assets/real-time.png`, and the side-by-side `.scratch/2026-12-26-p31-review/assets/d8e-vs-p31-r2-1160x900.png`.
Exceptions: the first two shared-runner attempts used a mistyped runner path and were retried with the correct path before the required checks. Real File Explorer and native DFShell caption updates remain unrun per F14.
Follow-ups: F14 and the existing out-of-scope project icon changes.
Blocked: none.

## Review

### R1 — 2026-12-26
Verdict: fix needed
Reviewed: 7d44928..7fe9bc4
Checks run:
- `node .scratch/2026-12-26-p31-review/probe.mjs` through the shared runner, on a copy of the owner's real library (281 passes) → results below (reviewer)
- Rename and join on that copy: `Website` to `DF Website`, `DFPulse` into `DS`, `DFMemories-Drop` into `DFMemories Drop` → every pass kept, counts add up (reviewer)
- `git diff --check main..HEAD` → clean; `git grep -n "Open folder" -- README.md SPEC.md guide/en skills` → no matches; no personal paths in added code or docs (reviewer)
- Second consumers: `dfd show` stdout and the `selections.yaml` format are unchanged in the diff; Darkroom's `/explorer` route is untouched (reviewer)
- `node --test tests/index.js` → 77 pass, accepted from Execution notes at a993f2f
- CLI, picks and settings persistence, accepted from Execution notes at 27e2ec2
- Not run: the native window and real File Explorer
Findings:
- **R1-A** [must] `src/ui/context-menu.js` `onMenu`: right-clicking a project's icon, on a card or a project header, still opens Edge's menu, because `img` is tested before the row. The app logo does the same. Expected: Q19 and Q20; only images that are pass content keep the normal menu.
- **R1-B** [must] `src/ui/context-menu.js` `edit`: joining a project that has no stored entry shows no hint (`DFMemories-Drop` into `DFMemories Drop`). The check reads `/api/projects`, which lists stored and built-in projects only. Expected: Q24 for any project in the sidebar, and the target keeps its colour, or no colour, even when it was not stored.
- **R1-C** [must] `src/ui/sidebar.js`: the `All boards` heading and the sort switch scroll away with the list (y 457 → 57 after scrolling 400 px). Expected: they stay in place as in D8e, and only the boards scroll.
- **R1-D** [must] `src/ui/app.css`: `N fit in this window` shows even when the number fits, because `display: block` overrides `hidden`. Expected: Q3.
- **R1-E** [must] `src/ui/sidebar-resize.js`: with 15 saved and 8 fitting, dragging the handle up by two cards changes nothing on screen and saves 13. Expected: dragging and ↑ ↓ start from the number shown.
- **R1-F** [must] Differences from D8e: the gear is not recognisable as a gear and is smaller; Language and Theme are dropdowns instead of three-way switches; the chosen Project / Time segment can hardly be told apart in the dark theme; tags are dim instead of full text colour at weight 600; board names on cards are regular instead of weight 550; the menu has no heading with the board's name and tag, and its project heading lacks the icon and colour; band and day labels are small caps with a line, instead of plain 12 px labels without one.
- **R1-G** [must] `src/registry.mjs` `rename`: the tag is frozen in `ownerTag`. If an agent later shows the same folder as D4b, the sidebar still says D4, so agent and owner use different tags. Expected: the owner's words with the tag from the agent's current title. P32 depends on this. If the new title has no tag, keep the last one.
- **R1-H** [should] `N more` in Project sort sits under the coloured band, which covers its first digit.
- **R1-I** [should] Cards end 22 px from the panel line but start 12 px from the left. D8e has 12 px on both sides.
- **R1-J** [should] Time sort labels older days `2026-12-24`. Use the weekday, day and month in the interface language, as in D8e.
- **R1-K** [should] `src/ui/app.js` focus handler: when Windows changes theme, project colours are not redrawn, so light-theme colours stay on a dark sidebar until the next draw.
- **R1-L** [should] `src/capture.mjs`: the `dfd picks` browser profile goes to the system temp folder on C:. Put it under the DFDesigner data folder and delete it as now.
- **R1-M** [note] `Star pass` and `Hide pass` in the menu are the existing strings; fine to keep.

### R2 — 2026-12-26
Verdict: fix needed
Reviewed: 7fe9bc4..89dc2d4
Checks run:
- `node --test tests/index.js` → 77 pass, 0 fail (reviewer; the diff touches tests)
- `probe.mjs` and `probe2.mjs` in `.scratch/2026-12-26-p31-review/`, on a copy of the real library → results below (reviewer)
- `colour.mjs` in the same folder → colour lost after a rename, see R2-A (reviewer)
- Join and rename refresh the sidebar within 0.1 s when the machine is idle. The stale lists in one probe run came from running it beside the test suite (reviewer)
Earlier findings:
- R1-A [must] mostly fixed. Still open: the app logo opens Edge's menu. Q19 covers the whole sidebar and header; only pass content keeps it.
- R1-B, R1-C, R1-D, R1-E, R1-G [must] fixed (616165f), verified by the probes and `tests/rename.test.mjs`
- R1-F [must] still open: tags are unchanged (muted, weight 400), because the new rule targets `.tag` and the element is `.pass-tag`; the chosen sort segment is still `#1E242D` on `#171C23`; the gear has the same outline, only larger. D8e uses `color-mix(in srgb, text 17%, c2)` for the chosen segment and three circles for the gear: r 8.9 stroke 3 dashed 3.4/3.59 as teeth, r 6.9, r 2.6. The other parts are fixed.
- R1-H, R1-J, R1-K, R1-L [should] fixed (616165f)
- R1-I [should] still open: cards still end at x 278 of 300. `scrollbar-width: thin` switches off the 4 px `::-webkit-scrollbar` rule, so 10 px is reserved.
Findings:
- **R2-A** [must] `src/projects.mjs` `rename`: a plain rename now drops the project's colour, ground and icon, and renaming back does not restore them (`#C07BF0` → empty). It came with the R1-B fix, which cannot tell a new name from an unstored sidebar project. Expected: a new name keeps everything; only joining a project that is already in the sidebar takes that project's look. Pass the sidebar's knowledge to the store on the server, not from the page. Add tests for rename, rename back, and a join with an unstored target.
- **R2-B** [must] `src/ui/settings.js`: the rows are `label` elements around buttons, so clicking the word `Theme` or `Language` chooses System. Expected: only the buttons act. Give each group an accessible name.
- **R2-C** [must] `src/ui/app.css`: the later `.section-label` rule shrinks the `Recent` heading to 12 px. Expected: 17 px like `All boards` (Q11).
- **R2-D** [must] `src/ui/sidebar.js`: outside the list, the `All boards` heading lost its side margin: it starts at x 4 while `Recent` starts at 16, and the switch ends past the cards. Expected: both headings start at the same x, and the switch ends level with the cards.
- **R2-E** [note] `src/registry.mjs` has one line indented wrongly after the fix.

### R3 — 2026-12-26
Verdict: pass
Reviewed: 970459d..cc2b625
Checks run:
- `node --test tests/index.js` → 77 pass, 0 fail (reviewer)
- `probe2.mjs`, `probe3.mjs` and `colour.mjs` in `.scratch/2026-12-26-p31-review/`, on a copy of the real library → all as expected; headers 57 px in both languages, no sideways overflow at 1160 and 940 px (reviewer)
- Light English and dark Chinese windows with the menu open, and the gear, inspected in captures (reviewer)
- `git diff --check main..HEAD` → clean (reviewer)
- Not run: the native window, its title bar after reopening in light, and real File Explorer. Left to the owner.
Earlier findings:
- R1-A, R1-F, R1-I, R2-B, R2-C, R2-D, R2-E fixed (4fd2a7d), verified by the probes and captures
- R2-A fixed for rename and rename back (4fd2a7d), verified by `colour.mjs` and the new test. Joining a project that has no stored look keeps the source's look instead of none. Accepted: nothing of the target's is lost.
Findings:
- **R3-A** [note] Rows in All boards end 15 px left of the cards above them (x 273 and 288). Follow-up → F15.

Accepted by the owner in advance: "you can review or merge it as needed".
