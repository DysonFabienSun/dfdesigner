# P32 — Pages: screen sizes and version history

Status: done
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
- Q32 In-place updates keep the owner's place (owner, chat 2026-12-27). Showing the same board again or editing its files preserves the scroll of the document or its main scrolling element. This applies to pages and ordinary boards. Retry for up to two seconds for late content and stop on the owner's scroll, click or typing. Clamp to the end for shorter content. Preserve screen size, Rotate, header fold and an open Compare session. Keep an open older version at its position and update the history around it. Opening a different board or returning later starts at the top. Restore before showing the new frame when possible.

### Wording (zh-CN)
Fill 铺满 · Phone 手机 · Tablet 平板 · Laptop 笔记本 · 16:9 16:9 · Rotate 旋转 · Older version 旧版本 / Newer version 新版本 (arrow labels: 上一版本, 下一版本) · Compare with latest 与最新版本对比 · Compare 对比 · Latest 最新 · Treat as a page 设为网页 · Board tools 画板工具 · Screen sizes 屏幕尺寸, 查看网页在手机、平板和电脑上的效果 · Version history 版本历史, 切换查看网页的旧版本

English settings lines: `Screen sizes: See a web page at phone, tablet and desktop sizes`; `Version history: Step back through earlier versions of a web page`.

## Constraints
- A board that is not a page looks and behaves exactly as at Base, apart from the theme signal and Q32's in-place scroll restoration.
- The app still writes only `selections.yaml` and snapshots in pass folders. A new explicit tag clears that page's picks in `selections.yaml` after saving them with the older version.
- New `/api` writes use the existing origin check. No new dependency, framework or build step. No change to DFShell.
- Files a page asks for outside its serving root are never read or stored.
- Interface text goes through `i18n.js` and `localized()`. Put the bar, versions and Compare in new modules; do not grow `viewer.js` or `app.js` by more than about 60 lines each.
- Follow DFDesign `standards/test-limits.md`: shared runner, profiles deleted, one heavy check at a time.

## Steps
- [x] S1 Page flag: registry field, `--page`, owner override, menu entry, replies for Q18. Check: `node --test tests/registry.test.mjs`.
- [x] S2 Version store in `src/versions.mjs`: hashing, add, replace, unchanged, tags, limits and pruning, with picks (Q7, Q8, Q10, Q11, Q19, Q22). Check: `node --test tests/versions.test.mjs` on synthetic folders.
- [x] S3 Record requests in `src/capture.mjs`, save on show and on `Treat as a page`, replies and the 390 px check (Q9, Q12, Q20, Q21, Q29). Check: the CLI cases below.
- [x] S4 Serve older versions (Q23 to Q25). Check: a page with relative CSS, a module import and an image from outside the pass folder looks the same from the store after those files change.
- [x] S5 Bar and screen sizes, with settings (Q1, Q6, Q26). Scale menu positions and the drop of the fit hint. Check: right-click inside a page at Phone size opens the menu at the pointer.
- [x] S6 Version control, keys across the app and scroll position (Q2, Q3, Q14, Q28). Check: the key cases below.
- [x] S7 Compare (Q4, Q27). Check: slider by pointer and keys, and both sides at the same scroll position.
- [x] S8 Theme signal and light starters (Q15, Q16, Q30, Q31). Check: switching theme changes an open starter without a reload, and its picks and scroll stay.
- [x] S9 Skill, SPEC, both READMEs, both guides, AGENTS.md terms (page → 网页). Check: `node --test tests/guide.test.mjs`.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] For each visual item, the response records the measured or computed value from the running fixture next to D8e's: control height 28 px, arrow and bracket centres equal within 0.5 px, bracket colour, bar height, chosen segment fill. A claim without a value counts as not done.
- [x] Side-by-side captures with D8e at 1160 × 900 in dark and light, English and Chinese, with a page open; and the bar at 780, 640 and 400 px pane widths with no sideways scrolling.
- [x] An ordinary board with one HTML file shows no bar, no keys and no version. Its header and pane match captures from Base.
- [x] CLI on a fixture page: first show; unchanged show; changed and unopened; changed after being opened; same tag; new tag; older tag; `--tag` on a board; two HTML files; owner set as a board. Each gives the reply and version count from the Decisions. Stdout is only the ID each time.
- [x] `[` and `]` step after clicking, in turn, the page, the sidebar, a card, the header, the size buttons, the Show hidden checkbox and the empty pane. They do nothing in a text field on the page, in the rename field, with settings open, with Ctrl held, or on an ordinary board. A press with `code: BracketLeft` and `key: 【` works.
- [x] Stepping between versions of different length keeps the scroll position where the page is long enough.
- [x] With a page and an ordinary board scrolled to the middle, change the content and run `dfd show`, then edit the file without showing it. Each in-place update keeps the position within 2 px. Repeat with a late-loading image above the position, with shorter content, with an inner scrolling element, and at Phone size. Scrolling during reload is never overridden.
- [x] Picks: a new explicit tag starts empty, the older version shows its own picks, and clicking there changes no file.
- [x] Store: with a test limit, the oldest versions go first, each page keeps two, and unused files are deleted. A missing or damaged index leaves the page usable and is reported in the log.
- [x] Server: raw and encoded escapes retaining the live or version route prefix receive the status given by Base's file checks (403 or 404), with no file content.
- [x] Browser: a page requesting `../../` files receives no out-of-root file after URL normalization, and no such request is stored.
- [x] Data from 1.5.0-era folders and from Base loads unchanged.
- [x] Captures and logs under `.scratch/YYYY-MM-DD-032-board-tools/`.

## Out of scope
- P33: sharing and dropping a page.
- Restoring an old version into the folder, marking changed parts, and pages from a running development server (F16).
- Changing existing boards. DFDesign's standards, which the planner updates after acceptance. Version bump and release.

## Execution notes

Baseline: `4102757`, 2026-12-27. Registry tests passed 6/6. Changes from Base affected only the plan and its index. Git status showed no pre-existing tracked edits and warned about an unreadable untracked path.

- S1: `a264508`. Registry tests passed 7/7, including page persistence and owner priority.
- S2: `097d4b6`. Version store tests passed 4/4 at this step. The final suite also covers rollback if writing picks fails.
- S3: `4a26247`, `6573288`, `8cea34b` and `9558179`. The ten CLI cases passed, including the clipping note for `.pricing`. The contention fixture returned at 12019 ms and 12032 ms with IDs and timeout notes. A new save succeeded in 1350 ms with one page stored. The isolated focused viewer changed the index from unopened to opened.
- S4: `60d61a1`. Pass tests passed 7/7. The archived page retained the original CSS, module and image after the live files changed. All 14 raw and encoded route requests returned empty 403 responses. Both browser requests normalized outside the prefix and returned 404. The store contained four expected files.
- S5: `b0fb4d4`. State, localization and fit tests passed 11/11. The Phone iframe measured 390 × 844 before scaling. A right-click at (703, 247) opened the menu at (702.91, 246.53).
- S6: `5eda649` and `9cf64b9`. Physical-key stepping worked through the page and viewer, including the Chinese key value and the specified exclusions. Version stepping retained 550 px. Q32 kept 660 px on a page and ordinary board through shows and file edits, kept 720 px in an inner scroller, restored 880 px after a late image at rotated Phone size, and clamped shorter content to 250 px. A wheel action during retry kept the owner at 0 px. Compare stayed open against the new latest and the older frame stayed in place.
- S7: `32190e8`. The slider moved from 50% to 52% by key and to 68% by dragging. Both sides scrolled to 710 px. Escape and stepping to latest each ended Compare.
- S8: `f5757e6`. The starter background changed from rgb(11, 14, 19) to rgb(246, 248, 250). Preview rgb(13, 65, 73), pick b, scroll 430 px and navigation time origin matched before and after.
- S9: `289ddf7`. The guide test passed 1/1 with matching English and Chinese structure.

### Final checks

Final code commit: `9558179`.

- `node --test tests/index.js` via the shared runner passed 83/83, including version tags, pruning, recovery, legacy state, picks and Explorer checks. `suite.log`.
- Visual comparison at 1160 × 900 used the D8e CSS and layout with synthetic sidebar data. D8e has no language switch for this mockup, so the fixture applied the translated captions directly for the Chinese reference captures. `browser-visual-final.log`.
- The visual values below are app / D8e. They matched in both languages. The centre delta measures the arrow and bracket in each control.

| Theme | Control height | Centre delta | Bracket stroke | Bar height | Selected size fill |
| --- | --- | --- | --- | --- | --- |
| Dark | 28 / 28 px | 0 / 0 px | rgb(67, 182, 195) / rgb(67, 182, 195) | 41 / 41 px | color(srgb 0.233529 0.252471 0.277922) / color(srgb 0.233529 0.252471 0.277922) |
| Light | 28 / 28 px | 0 / 0 px | rgb(15, 118, 131) / rgb(15, 118, 131) | 41 / 41 px | color(srgb 0.744353 0.764627 0.788824) / color(srgb 0.744353 0.764627 0.788824) |

- Pane width and scroll width matched at 780, 640 and 400 px. Age and dimensions were hidden at those widths. At 400 px the native size menu and short Compare label were visible. The ordinary board had no bar or key action. Its 858 × 140 px header and 858 × 760 px pane matched Base. `browser-visual-final.log` and `browser-compare-final.log`.
- CLI version counts were 1, 1, 1, 2, 2, 3, 3, 3, 3 and 3. Eight successful calls printed a single ID on stdout. Both refusals exited 1 with empty stdout. `cli-final.log`.
- Ego verified physical bracket keys, rejects in the excluded contexts, preserved scroll, Compare and read-only picks. The archived pick a was visible. Clicking it left the live selections file byte-for-byte unchanged, and the new explicit tag started with empty picks. `browser-compare-final.log`.
- Q32 passed the show, watch, inner scroll, late image, rotated Phone, shorter content, owner interruption and open Compare cases. `browser-scroll-final.log`.
- The in-place theme switch preserved the chosen pick, scroll, preview color and document load. `browser-theme-final.log`.
- The archive and traversal fixture confirmed all routes and the four captured resources. `archive-final.log`.
- The version store fixture kept two versions at its test limit, cleaned unused blobs, logged missing and invalid index data, and rolled back the simulated selections write failure. `suite.log`.
- Registry, state and selection data generated by 1.5.0 (`fd9ea7f`) and Base (`c28dd64`) loaded without file changes. `compatibility-final.log`.
- The contention and focused-viewer checks used the real loopback server. `deadline-final.log` and `focus-final.log`.

Evidence: `.scratch/2026-12-27-032-board-tools/` contains the final logs, fixture scripts, `side-by-side-{dark,light}-{en,zh-CN}.png`, `side-by-side-ordinary.png` and `pane-{780,640,400}.png`.

Planner clarification: retain the shared board origin and split traversal acceptance into server and browser checks. Capture only successful requests under this pass's normalized live prefix that resolve within its serving root. Requests that normalize to another registered pass or version are outside P32.

Exceptions: The actual focus-to-open report was verified in an isolated Ego viewer. No separate native DFShell window was launched for that check.

Follow-ups: None.

Proposed AGENTS.md rules: Align configured roots and viewer language before comparing two local revisions (both change observable fixture output).

Blocked: None.

Summary: Added page display sizes, version recording, archived picks, comparison, theme signaling and matching starters. Same-board updates retain the owner's position and viewer controls under Q32. The existing board origin, pass data and CLI stdout format are preserved.

### Response to R1 — 2026-12-27

- R1-A [must] fixed in `552ccb8`. A single load visited 390, 820, 1440 and 1920 px and scrolled for lazy images. The archived desktop and phone assets, wide picture source, default and 2× sources, lazy image and an inactive-media CSS URL all stayed red after the live files turned blue. Expanded-fixture CLI times were 1012 ms before and 1341 ms after for the first show, and 4016 ms before and 4459 ms after for the changed show with the viewer open. A renderer stall saved the available HTML at 10021 ms with the partial-save note. A subsequent page saved in 1024 ms.
- R1-B [must] fixed in `f8480d0`. The bridge uses a load ID passed in the served document. After clicking the in-page link, `[` changed D4b to D4 and kept scroll at 1995 px. After `pushState`, `]` returned to D4b. The separate Q32 fixture passed its show, watch, inner-scroll, late-image, short-content, owner-input and Compare cases.
- R1-C [must] fixed in `f8480d0`. The archived menu opened and its same-document interactions worked. A link click and `location.assign` both left the archived document in place. Picks, text answers, form submission, external links and Explorer stay disabled.
- R1-D [must] fixed in `41ed32a`. In the 300 px sidebar, Recent cards went from x = 12 to x = 288, with and without a scrollbar. The former right edge was x = 303.
- R1-E [should] fixed in `41ed32a`. In the 1160 × 900 probe, Phone had 20 px above and below it, measured scale 0.8033, and label `390 × 844 · 80%`. Before the fix the top gap was 0 px and the label had no scale.
- R1-F [should] fixed in `41ed32a`. The focused 678 px slider had no outline, and its 29 px grip carried a 2 px outline.
- R1-G [should] fixed in `943a4b6`. An attempt to reuse D4 exited with the D4c suggestion and empty stdout. The registry stayed byte-for-byte identical, including its show time. The preflight runs before window delivery.

Checks at `41ed32a`: The shared runner ran `node --test tests/index.js` (83/83), the review probe, the partial-capture fixture, and the original Q32 and CLI fixtures. See `.scratch/2026-12-27-p32-review/` for `before-r1-expanded.log`, `after-r1.log`, `partial.log`, `scroll.log`, `cli.log`, `suite.log` and the refreshed PNGs under `assets/`.

Exceptions: The native DFShell window was outside the fixture run. Timing includes CLI startup and is measured on the synthetic site.

Follow-ups: R1-H notes that the original D8e comparison paired expanded and compact headers. The review fix covers R1-A through R1-G.

Blocked: None.


## Review

### R1 — 2026-12-27
Verdict: fix needed
Reviewed: 4102757..42328ec
Checks run:
- `node --test tests/index.js` → 83 pass, 0 fail (reviewer; the diff touches tests)
- `node .scratch/2026-12-27-p32-review/probe.mjs` through the shared runner: a small responsive site with an in-page link, a menu button and different desktop and phone images → results below (reviewer)
- `git diff --check main..HEAD` → clean (reviewer)
- Second consumers: stdout is only the ID, `selections.yaml` keeps its format, `/explorer` is untouched (reviewer, from the diff and the probe)
- CLI cases, archive routes, deadline, scroll, theme, keys and pane widths, accepted from Execution notes at 9558179
- Not run: the native window
Findings:
- **R1-A** [must] `src/page-capture.mjs`, `src/capture.mjs`: a version records only what loads at 390 px wide. A desktop-only background image is missing, so the old version and Compare show the current file (probe: `desktop.svg` in v1 is blue, should be red). Expected: record at every width the app offers (390, 820, 1440, 1920) in the same load, scroll through the page once so lazy images load, and keep the 390 px check. Also store files named in the page's own `srcset`, `picture` and local stylesheets' `url()` when they lie inside the serving root. Stay inside the 12 seconds: when time runs short, save what loaded and say in the reply that some files may be missing.
- **R1-B** [must] `src/ui/app.js`: frame messages must match `board.frame.src`, but clicking an in-page link changes the address (`#prices`). After that `[` and `]` do nothing from inside the page, and the scroll position is no longer tracked, so Q3, Q14 and Q32 fail on most real sites (probe: tag stays D4b). `history.pushState` breaks it the same way. Expected: tie messages to the loaded document, for example with a load number, not to its address.
- **R1-C** [must] `src/ui/inject.js`: an older version blocks every click, so its menus, tabs and in-page links are dead and cannot be judged. Expected: the page works; only picks, text answers, form submits, external links and Explorer actions are off (Q25 is about picks). Navigation away from the version's own page stays blocked.
- **R1-D** [must] `src/ui/app.css`, from P31: when Recent has no scrollbar, its cards run 3 px over the panel line (303 of 300). It affects anyone with few boards. Expected: 12 px on both sides with and without a scrollbar, for example through `scrollbar-gutter: stable`.
- **R1-E** [should] `src/ui/page-tools.js`: at a fixed size the page touches the bar and the bottom edge, and the scale is not shown. D8e leaves 20 px around it and reads `390 × 844 · 85%`.
- **R1-F** [should] `src/ui/page-tools.css`: when the Compare handle has keyboard focus, the outline draws two full-height amber lines beside the slider. Put the focus style on the small grip.
- **R1-G** [should] `src/server.mjs`: an older `--tag` is refused only after the pass was registered and its window shown. Refuse before changing anything.
- **R1-H** [note] The side-by-side captures used the expanded header against D8e's compact one. The bar itself matches.

### R2 — 2026-12-27
Verdict: pass
Reviewed: 47d421e..0a92c7e
Checks run:
- `node --test tests/index.js` → 83 pass, 0 fail (reviewer)
- `probe.mjs` in `.scratch/2026-12-27-p32-review/` → all expected values; first show 1.4 s, changed show 4.2 s (reviewer)
- P31's `probe2.mjs` on a copy of the real library → unchanged results (reviewer)
- 214 real boards: three read their address other than through `URLSearchParams`, and only look for `zh`, which the load ID cannot contain (reviewer)
- Compare and Phone captures inspected; `git diff --check main..HEAD` → clean (reviewer)
- Q32, CLI and partial-capture fixtures, accepted from the response at 41ed32a
- Not run: the native window. Left to the owner.
Earlier findings:
- R1-A to R1-G fixed (552ccb8, f8480d0, 41ed32a, 943a4b6), verified by the probe and captures
Findings:
- **R2-A** [note] If a board links to another HTML file and the owner follows the link, picks and keys on that second file are ignored until the board is opened again. Follow-up → F17.

Accepted by the owner in advance: "you can review or merge it as needed".
