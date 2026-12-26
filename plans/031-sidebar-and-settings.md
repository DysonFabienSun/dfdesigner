# P31 — Sidebar, settings, light theme and renaming

Status: ready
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
- [ ] S1 State and themes: `theme`, `sort`, `recentCount`, `sidebarWidth` with validation; system theme lookup; light variables; theme in the served page and the manifest. Check: `node --test tests/state.test.mjs tests/dfshell.test.mjs`.
- [ ] S2 Settings dialog with language, theme and recent count (Q14 to Q18). Check: `node --test tests/i18n.test.mjs`, and each setting survives a reload.
- [ ] S3 Recent pane (Q1 to Q4). Split drag order out of `sidebar.js` first (F10). Check: no partly visible card at counts 1, 5, 9 and 20, before and after scrolling.
- [ ] S4 All boards: both sorts, the limit and folded projects (Q5 to Q8). Put grouping in a pure module with a test. Check: `node --test tests/sidebar.test.mjs`.
- [ ] S5 Panel resize, fills, headings, header heights and the renamed button (Q9 to Q13). Check: the 57 px measurement in both languages.
- [ ] S6 Project rename and join in the store, resolver and state, with `formerNames` (Q23 to Q26, Q31). Check: `node --test tests/projects.test.mjs tests/registry.test.mjs`.
- [ ] S7 Owner's board name and the right-click menu (Q19 to Q22). Check: `node --test tests/registry.test.mjs`, and the menu cases below.
- [ ] S8 `dfd show` notes, `dfd picks`, the file comment and the default click (Q27 to Q35). Check: `node --test tests/selections.test.mjs`, and the picks cases below.
- [ ] S9 Skill, SPEC, both READMEs, both guides and their screenshots, and AGENTS.md terms if new ones are needed. Check: `node --test tests/guide.test.mjs`; `git grep -n "Open folder" -- README.md SPEC.md guide/en skills` → no matches.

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

## Review
