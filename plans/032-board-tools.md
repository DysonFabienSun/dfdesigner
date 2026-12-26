# P32 — Pages: screen sizes and version history

Status: ready
Base: c28dd64
Created: 2026-12-26 · Approved: 2026-12-27

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/032-board-tools` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
A web page being built has one lasting place in DFDesigner: the owner can view it at common screen sizes, step through its earlier versions, and compare one with the latest. Ordinary boards look and work as before, and can follow the light or dark theme.

## Context
- Design reference: D8e, `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/d08e-thin-lines/`. `board.html` is a working mockup of the bar, the version control, Compare, sizes and Rotate; the last rules in `assets/board.css` win. It shows the bar on a sample page. Its `Share a copy` button and page drop belong to P33. **Do not build those.**
- 177 of 184 HTML passes hold one HTML file, but nearly all are boards. Three Website passes carry a `phone.html` that only frames the page at 390 and 820 px.
- All HTML in the library totals 8.5 MB; 35 passes load files from outside their folder; one pass folder in ten is above 70 MB. A version stores what the page loads, not the folder.
- `src/snapshots.mjs` loads each HTML item headless after a show, through `capture` in `src/capture.mjs`. `connect` there ignores DevTools events, so recording requests needs an event hook. The capture runs after `show()` in `src/server.mjs` has already answered, so it cannot report anything to the agent today.
- Boards are served by the board server at `/p/<pass id>/<path from the serving root>` (`passFile`, `servePassFile`). The page's CSP allows frames from `BOARD_URL/p/` only. `injectScript` adds `inject.js` before `</body>`.
- `src/ui/viewer.js` `displayPass` builds the header, the file strip and `.full-pane` with one `.board-frame`; `activeFrame` holds the current one. `src/ui/app.js` accepts messages only from that frame and maps `dfd-context` coordinates to the window without scaling.
- `boardName` in `src/ui/names.js` gives the words and tag. `ownerTag` in `src/registry.mjs` follows the title's tag.
- `registry.register` keeps fields it does not know, such as `ownerTitle`, through later shows.
- Both starters in `skills/dfdesigner/reference/` define dark colours on `:root` and nothing for light.
- Second consumers: `selections.yaml` is read by agents and by `dfd picks`, and `dfd show` stdout by other tools. Both keep their format, checked by `tests/selections.test.mjs` and the stdout check. Darkroom's `/explorer` route is unchanged, checked by `tests/explorer.test.mjs`.

## Decisions
- Q1 Sizes: Fill, Phone 390 × 844, Tablet 820 × 1180, Laptop 1440 × 900, 16:9 1920 × 1080, and Rotate. Scaled down to fit, never up. Each board opens at Fill. The width badge and amber edge are off at a fixed size.
- Q2 Version control: one joined control, `‹ [  D4c · 3h  ] ›`. Arrows and brackets are 12 px drawings on one centre line; brackets in the lead colour (owner: D8b-Q2a, D8c-Q1a).
- Q3 Keys `[` and `]` work across the whole app by physical key, so a Chinese input method does not matter. They are ignored in text fields, with modifiers, and while settings or a menu is open (owner, chat on D8d).
- Q4 `Compare with latest` puts a slider between the open version and the latest. Disabled on the latest (owner: D8b-compare).
- Q5 Two kinds. A board is the default. A page is a web page being built, shown as it looks now. Screen sizes, versions, Compare and the keys appear only for a page, which must have exactly one HTML file (owner, chat 2026-12-26: comparing boards "makes no sense because they aren't the same page").
- Q6 Settings gains Board tools: Screen sizes and Version history, both on. They only show or hide controls; versions are saved either way.
- Q7 `dfd show <folder> --page` marks a page. DFDesigner remembers it for that pass and writes nothing into the page's files. Right-click has `Treat as a page` to switch it on or off; versions start from then on. For a page, `--tag D4b`: the same tag as the latest version replaces it; a new tag adds a version; an older version's tag is refused with the next free tag suggested (owner's idea, chat on D8b).
- Q8 A board is never versioned: showing it again from the same folder replaces it, and a real revision is a new board with its own tag. For a page without a tag: unchanged content saves nothing. Changed content replaces the latest version if the owner has not opened it, and otherwise adds one.
- Q9 For a page, the `dfd show` reply says which happened: `Updated D4b.` or `Saved D4c as a new version of this page.` With several HTML files it says that versions are off and that one HTML file is better.
- Q10 A new tag starts with no saved picks; the earlier picks stay with their version. A fix, or a version without a tag, keeps them. Older versions are read-only.
- Q11 Storage: the DFDesigner data folder, by content hash, holding the files the board loaded. Files above 5 MB are left out and come from the current folder. At most 500 MB in total; the oldest versions go first, and each board keeps its latest two.
- Q12 For a page, `dfd show` also checks it at 390 px and reports content that is cut off. Boards get no such note.
- Q13 The skill tells agents to use `--page` only for the real page being built and to keep updating that one, never for a board of options or a board with pictures of the page. Agents use one HTML file and make no phone or tablet copies.
- Q14 Stepping with `[` and `]` keeps the scroll position, so a redesign can be judged by flipping. Compare stays for pages that keep their layout.
- Q15 Both board starters get a light version. The board's page follows DFDesigner's theme; its preview area keeps the colours the agent chose (owner, chat 2026-12-26).
- Q16 DFDesigner tells the open board which theme is on, at load and on a change, without reloading. Existing boards and boards with a fixed look are unchanged.
- Q17 Skill rule: the board's page may follow the theme, the design on it never does. A design with light and dark versions shows both or has a switch on the board. Agents are not told which theme the owner uses.
- Q18 Storage of the flag: the registry entry. The owner's right-click choice wins over `--page`; then `dfd show --page` adds the note `The owner set this as a board, so no version was saved.` Without `--page`, a pass already marked stays a page. Turning a page off keeps its versions, hidden; turning it on again shows them. Turning it on saves the first version at once.
- Q19 Tags: `--tag` takes one optional letter, digits, and an optional small letter (`4`, `D4`, `D4b`). `--tag` on a pass that is not a page exits 1 with `--tag needs a page. Add --page.` The first version without `--tag` takes the title's tag, or `v1`. An automatic new version takes the next free revision: D4 → D4b → D4c, or v1 → v2. After `z`, `--tag` is required. The latest version's tag is the page's tag in the sidebar, header and `In the sidebar:` line.
- Q20 Opened means the page was on screen while the viewer window had focus, after that version was shown. The viewer reports it; showing in the background does not count.
- Q21 Order for a page: show the window as now, then save the version, then answer. The whole save has 12 seconds. If it fails, `dfd show` still exits 0 and prints the ID, with the note `This version could not be saved: <reason>.` Boards answer as fast as now.
- Q22 A version holds the HTML and every local file the page requested through its serving root while loading, stored once per content hash. Same HTML and same files means unchanged. Files over 5 MB are listed as left out. If a stored file is missing, the current one is served.
- Q23 Older versions are served from their own path with the same relative layout, so relative links work. The viewer page's CSP allows that path. Paths are checked like pass files. Unknown versions return 404.
- Q24 The latest version on screen is the live folder, so edits still reload it. If a reload happens while an older version is open, the older version stays.
- Q25 While an older version is open: its saved picks show, clicks and typing change nothing, and `dfd picks` still reads the current ones. A small `Older version` label sits in the bar.
- Q26 Bar: one row directly above the page, below the file strip, 28 px controls, in both header modes. Sizes left, versions right. At 780 px pane width and below, the age and pixel size are hidden. It never scrolls sideways at a 400 px pane; there `Compare with latest` becomes `Compare`, and sizes become a native menu.
- Q27 Compare: older version left, latest right, labelled `D4b` and `Latest · D4d`. The slider starts at 50% and moves by dragging or ← →. The wheel scrolls both sides together. Clicks do not reach the pages. Escape leaves Compare before it leaves the page. Stepping to the latest ends Compare.
- Q28 One version only: the version control shows its tag with both arrows off.
- Q29 The 390 px check names up to three elements: `At 390 px wide, content is cut off: .pricing, nav.` It uses the same rules as the clipped-content hint and runs in the same load as the version.
- Q30 Theme signal: `data-dfd-theme="light"` or `"dark"` on the board's root element, set before its styles apply and updated on a change. It is documented in the skill with a five-line example. The `prefers-color-scheme` value is left alone.
- Q31 Starters in light use the app's cool grey values. Opened outside DFDesigner they stay dark. The large preview keeps its own ground in both.

### Wording (zh-CN)
Fill 铺满 · Phone 手机 · Tablet 平板 · Laptop 笔记本 · 16:9 16:9 · Rotate 旋转 · Older version 旧版本 / Newer version 新版本 (arrow labels: 上一版本, 下一版本) · Compare with latest 与最新版本对比 · Compare 对比 · Latest 最新 · Treat as a page 设为网页 · Board tools 画板工具 · Screen sizes 屏幕尺寸, 查看网页在手机、平板和电脑上的效果 · Version history 版本历史, 切换查看网页的旧版本

English settings lines: `Screen sizes: See a web page at phone, tablet and desktop sizes`; `Version history: Step back through earlier versions of a web page`.

## Constraints
- A board that is not a page looks and behaves exactly as at Base, apart from the theme signal.
- The app still writes only `selections.yaml` and snapshots in pass folders. A new explicit tag clears that page's picks in `selections.yaml` after saving them with the older version.
- New `/api` writes use the existing origin check. No new dependency, framework or build step. No change to DFShell.
- Files a page asks for outside its serving root are never read or stored.
- Interface text goes through `i18n.js` and `localized()`. Put the bar, versions and Compare in new modules; do not grow `viewer.js` or `app.js` by more than about 60 lines each.
- Follow DFDesign `standards/test-limits.md`: shared runner, profiles deleted, one heavy check at a time.

## Steps
- [ ] S1 Page flag: registry field, `--page`, owner override, menu entry, replies for Q18. Check: `node --test tests/registry.test.mjs`.
- [ ] S2 Version store in `src/versions.mjs`: hashing, add, replace, unchanged, tags, limits and pruning, with picks (Q7, Q8, Q10, Q11, Q19, Q22). Check: `node --test tests/versions.test.mjs` on synthetic folders.
- [ ] S3 Record requests in `src/capture.mjs`, save on show and on `Treat as a page`, replies and the 390 px check (Q9, Q12, Q20, Q21, Q29). Check: the CLI cases below.
- [ ] S4 Serve older versions (Q23 to Q25). Check: a page with relative CSS, a module import and an image from outside the pass folder looks the same from the store after those files change.
- [ ] S5 Bar and screen sizes, with settings (Q1, Q6, Q26). Scale menu positions and the drop of the fit hint. Check: right-click inside a page at Phone size opens the menu at the pointer.
- [ ] S6 Version control, keys across the app and scroll position (Q2, Q3, Q14, Q28). Check: the key cases below.
- [ ] S7 Compare (Q4, Q27). Check: slider by pointer and keys, and both sides at the same scroll position.
- [ ] S8 Theme signal and light starters (Q15, Q16, Q30, Q31). Check: switching theme changes an open starter without a reload, and its picks and scroll stay.
- [ ] S9 Skill, SPEC, both READMEs, both guides, AGENTS.md terms (page → 网页). Check: `node --test tests/guide.test.mjs`.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass.
- [ ] For each visual item, the response records the measured or computed value from the running fixture next to D8e's: control height 28 px, arrow and bracket centres equal within 0.5 px, bracket colour, bar height, chosen segment fill. A claim without a value counts as not done.
- [ ] Side-by-side captures with D8e at 1160 × 900 in dark and light, English and Chinese, with a page open; and the bar at 780, 640 and 400 px pane widths with no sideways scrolling.
- [ ] An ordinary board with one HTML file shows no bar, no keys and no version. Its header and pane match captures from Base.
- [ ] CLI on a fixture page: first show; unchanged show; changed and unopened; changed after being opened; same tag; new tag; older tag; `--tag` on a board; two HTML files; owner set as a board. Each gives the reply and version count from the Decisions. Stdout is only the ID each time.
- [ ] `[` and `]` step after clicking, in turn, the page, the sidebar, a card, the header, the size buttons, the Show hidden checkbox and the empty pane. They do nothing in a text field on the page, in the rename field, with settings open, with Ctrl held, or on an ordinary board. A press with `code: BracketLeft` and `key: 【` works.
- [ ] Stepping between versions of different length keeps the scroll position where the page is long enough.
- [ ] Picks: a new explicit tag starts empty, the older version shows its own picks, and clicking there changes no file.
- [ ] Store: with a test limit, the oldest versions go first, each page keeps two, and unused files are deleted. A missing or damaged index leaves the page usable and is reported in the log.
- [ ] A page asking for `../../` paths outside its serving root, on the live and the version path, gets 403 and nothing is stored.
- [ ] Data from 1.5.0-era folders and from Base loads unchanged.
- [ ] Captures and logs under `.scratch/YYYY-MM-DD-032-board-tools/`.

## Out of scope
- P33: sharing and dropping a page.
- Restoring an old version into the folder, marking changed parts, and pages from a running development server (F16).
- Changing existing boards. DFDesign's standards, which the planner updates after acceptance. Version bump and release.

## Execution notes

## Review
