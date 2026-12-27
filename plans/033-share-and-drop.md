# P33 — Share a copy, and open a dropped page

Status: done
Base: a01dd46
Created: 2026-12-26 · Approved: 2026-12-27

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/033-share-and-drop` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
One click saves the open board as a single HTML file that anyone can open in a browser. Dropping an HTML file on DFDesigner opens it as a temporary page in Recent. A shared copy can be dropped straight back in.

## Context
- Design reference: D8e, `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/d08e-thin-lines/`: the `Share a copy` button in the header, and the drop overlay and effect (`#drop`, `.fx`, `.sheet`, `.ring` in `assets/board.css`; `land()` in `assets/board.js`). The app has changed since D8e in small ways (no hand cursor, stamps, softer pink). Where they differ, the app wins.
- `src/page-capture.mjs` (`savePage`) and `src/page-assets.mjs` already load a page headless at every width, scroll it, and list the local files it uses, checked against the serving root. Sharing needs the same list, for ordinary boards too, so split the listing from the saving.
- Older versions are served from `/v/<pass>/<version>/` with stored files (`src/versions.mjs`).
- `src/ui/viewer.js` `header()` builds `Open in Explorer` and `Copy folder path` with `folderAction`, which already handles icon-only widths and short feedback. `fitHeader` drops labels in the compact header.
- `openExplorer` in `src/explorer.mjs` can select a file through a PowerShell script, with an error text about TIFFs. `DFD_EXTERNAL_OPEN_LOG` replaces opening in tests.
- Boards run in a frame with `allow-scripts allow-same-origin` on one shared board origin. A page from someone else must not get that. The app rejects `/api` writes whose Origin is not its own, and a sandboxed page sends `Origin: null`.
- A drag over a board goes to the board's frame, not to the app, so `inject.js` has to report it. Dropping a file on a frame would otherwise navigate it.
- `readBody` in `src/server.mjs` reads small JSON only.
- Recent lists the newest 20 visible passes; `src/registry.mjs` holds passes and their stamps.
- Scan of 191 real boards on 2026-12-26: all under 25 MB, 53 already one file, 25 may load data while running, 21 may load code that way, 13 use the internet.
- Second consumers: `dfd show`, `dfd picks` and page versions use the same capture. Their tests and the P32 fixtures must still pass after the split. `dfd show` stdout stays only the ID.

## Decisions
### Share a copy
- Q1 The button is always in the header of an open HTML board, in both header modes, after `Copy folder path`. It is not a setting (owner: D8-share). Lead-colour edge and tint as in D8e. It becomes an icon at the same widths as the folder buttons. Media, grids and imported pages have no button.
- Q2 The app builds the file itself, without an agent. The same board, picks, theme and version give a byte-identical file: sorted output, no times, no random values (owner: D8-share).
- Q3 It packs what is on screen: the open version, its picks, and the theme (owner, chat 2026-12-26). Picks and typed text are visible, and clicking an option or typing changes nothing. The rest of the page works.
- Q4 Everything local is built in: styles with their `url()` and `@import`, scripts, modules with their imports, images, `srcset`, fonts, audio, video, icons, and local pages in frames, up to three levels. Files the page fetches while loading are answered from the built-in copies. Internet addresses are left as they are. Only files inside the serving root are read.
- Q5 The file never contains `inject.js`, local addresses of the app, or `file:` links made by the packing.
- Q6 Saved as `shared/<Project> - <Board name> - <tag>.html` in the data folder, without the tag part when there is none, with characters Windows forbids replaced by `-`. The same name overwrites. Explorer opens with the file selected. The error text of the select script becomes neutral.
- Q7 Then the app opens the file offline, from disk, headless, and compares it with the board. It reports: files that did not load, script errors the board itself does not have, use of the internet, and folder paths from this computer in the text (`X:\\…`, `X:/…`, `file:///`). The copy is saved either way.
- Q8 The button reads `Saving…`, then `Saved` for 1.5 s. With something to report it reads `Saved, with notes`, and a small solid panel under the button lists the notes in plain words until it is closed or the board changes. A failure reads `Not saved` with the reason in the same panel.
- Q9 Limits: 50 MB for the finished file, 30 seconds in all, one share at a time. Beyond them: `Too large to share as one file (NN MB).` or `Sharing took too long.` Nothing half-written is left behind.
- Q10 Nothing is uploaded.

### Dropping a page
- Q11 Dragging files over any part of the window, boards included, shows the overlay `Drop to open` / `Temporary page in Recent`. Drags without files are ignored.
- Q12 Each dropped `.html` or `.htm` file, up to 50 MB, is copied into `imports/` in the data folder and appears at the top of Recent as project `Imported`, with its file name and a dashed `Temporary` stamp in place of New or Updated. Other files are refused with `Only HTML files open here.` The original is never touched.
- Q13 The effect from D8e plays from the drop point to the card, at most 1.5 s, once per drop, whatever the Windows animation setting is (owner: "special effects come out"). It never blocks clicks.
- Q14 The page is not opened by itself; the open board stays (owner: "It would only do just that").
- Q15 Dropping identical content again moves the existing entry to the top instead of adding one.
- Q16 Imported pages are only in Recent, never in All boards, counts, `dfd project` or colour suggestions. They count towards the 20.
- Q17 An import is deleted, with its file, when 20 newer boards push it out of Recent. If it is open at that moment, it goes when the owner leaves it. Also on `Remove` in its right-click menu, which replaces Hide. Lowering the visible count deletes nothing.
- Q18 Its menu: Open in Explorer (selects the file), Copy file path, Remove. No rename, star, project actions or `Treat as a page`.
- Q19 Isolation: served from its own path with a sandbox that allows scripts but not the shared origin, and a policy that allows `https:`, `data:` and `blob:` but nothing on `http:`, so it cannot reach the app or other boards. No forms, pop-ups, downloads or top navigation. The app accepts from it only Escape, a drag report and a link click, checked by frame and load ID.
- Q20 No picks, snapshot, versions, screen sizes or stamps for imports. A shared copy dropped in shows its picks, because they are in the file.
- Q21 `dfd imports` prints one line per import, newest first: file path, a tab, and the name. An agent asked to use one copies it into a project and shows it as usual. The skill says so, and that an import disappears on its own.

### Share formats and clipboard
- Q22 The share button opens a small solid menu styled like the context menu. It has a down arrow and two choices: **HTML file** (Opens in any browser, stays interactive) and **Image (PNG)** (The whole board as one picture). Enter, arrows, Escape and outside click work. No hand cursor. (owner, chat 2026-12-27)
- Q23 Render the PNG headless from the packed HTML, with the open version, picks and theme. Use the chosen screen width, or the board width on screen at Fill. Capture the whole height, scroll first for lazy images, and hide scrollbars. Use 2×, 1× when 2× would exceed 16,384 px in height, and refuse beyond that with **Too long for one image.** Expand an inner main scroller when possible. Otherwise capture the visible board and report it. Use the same limits and notes as HTML, except internet use is omitted when the picture loaded. (owner, chat 2026-12-27)
- Q24 After saving, copy the HTML file itself or the PNG picture to the clipboard on the server with Windows PowerShell (-Sta). `DFD_EXTERNAL_OPEN_LOG` replaces clipboard access in fixtures. This replaces opening Explorer automatically in Q6. The button reads **Saved and copied** for 2 s and the panel keeps **Show in Explorer** until dismissed or the board changes. If copying fails, keep the file, show **Saved** and report the clipboard failure in the panel. Keep Q8's notes. (owner, chat 2026-12-27)
- Q25 Save both formats in the DFDesigner data folder's `shared/` using the Q6 name with `.html` or `.png`. A second HTML file in the board folder would create a grid and disable page versions. (owner, chat 2026-12-27)

### Wording (zh-CN)
Share a copy 分享副本 · Saving… 正在保存… · Saved 已保存 · Saved, with notes 已保存，请留意 · Not saved 未保存 · Drop to open 松开即可打开 · Temporary page in Recent 临时显示在“最近”中 · Imported 导入 · Temporary 临时 · Only HTML files open here. 只能打开 HTML 文件 · Remove 移除 · Copy file path 复制文件路径. Notes and limits: plain zh-CN following `dfs-localization`; list them in the Execution notes.

HTML file HTML 文件 · Opens in any browser, stays interactive 可在任何浏览器中打开，保留交互 · Image (PNG) 图片 (PNG) · The whole board as one picture 整个画板保存为一张图片 · Saved and copied 已保存并复制 · Show in Explorer 在资源管理器中显示 · Too long for one image. 内容过长，无法保存为一张图片.

## Constraints
- The app writes nothing new in pass folders. `shared/` and `imports/` are in the data folder.
- New `/api` writes use the origin check. The browser sends content and a display name for an import, never a path. File names on disk are made by the server.
- No new dependency. Parse HTML with the headless browser's own parser, on the original source, not on the page after its scripts ran.
- No hand cursor anywhere. Interface text through `i18n.js` and `localized()`.
- Put sharing, importing and the effect in new modules. Do not grow `app.js`, `viewer.js` or `server.mjs` by more than about 60 lines each.
- Follow DFDesign `standards/test-limits.md`: shared runner, profiles deleted, no long single commands.
- README and guide pictures come only from the recipe sample. `.scratch/2026-12-27-cards/readme.mjs` retakes both and places the guide's markers. Never replace them with a test page.

## Steps
- [x] S1 Split the file listing out of `savePage` so boards and stored versions can use it. Check: `node --test tests/versions.test.mjs` and the P32 probe `.scratch/2026-12-27-p32-review/probe.mjs`.
- [x] S2 The packer: one HTML from a page and its files (Q2 to Q5, Q9). Check: a new `tests/share.test.mjs` for the parts that need no browser, and the fixture site below.
- [x] S3 Save, name, offline check and notes (Q6, Q7, Q9). Check: each kind of note from a fixture that causes it.
- [x] S4 Header button, states and notes panel (Q1, Q8). Check: both modes, both languages, 1160, 640 and 400 px.
- [x] S5 Import store, serving and isolation (Q12, Q15 to Q17, Q19, Q20) and `dfd imports` (Q21). Check: `node --test tests/imports.test.mjs` and the isolation cases below.
- [x] S6 Overlay, drop, effect and menu (Q11 to Q14, Q18). Check: a real drag through DevTools `Input.dispatchDragEvent` over the sidebar, the header and a board.
- [x] S7 Skill, SPEC, both READMEs, both guides with retaken pictures, AGENTS.md terms if new. Check: `node --test tests/guide.test.mjs`.

- [x] S8 Save full-board PNG from the packed HTML (Q23, Q25). Verify dimensions, scale limits, lazy and inner scroll and repeatability.
- [x] S9 Add the format menu, clipboard and explicit Explorer action (Q22, Q24). Verify mouse and keyboard, copied file/picture and saved-file behavior on clipboard failure.
- [x] S10 Update SPEC, both READMEs and guides and retake recipe-sample pictures.

## Acceptance checks
- [x] `node --test tests/index.js` → all pass.
- [x] Fixture site: relative styles with `@import` and fonts, a classic script, a module with two levels of imports and a dynamic import, `srcset`, a desktop-only background, an inline SVG `<use>` of a local file, a local page in a frame, a `fetch` of local JSON, and in-page links. Its shared copy, opened from disk with the network off, looks the same at 390 and 1440 px (compare captures), works the same, and requests nothing.
- [x] Sharing twice gives the same SHA-256. Changing one pick changes it.
- [x] A copy of an older page version holds that version's files. A copy in light theme opens in light.
- [x] Picks show in the copy, and clicking an option or typing does nothing. A menu button still works.
- [x] Copies of 12 real boards of different kinds from the owner's library, made in an isolated data folder, are compared with their boards. List each result, with any note, in the Execution notes. Read the boards only; write nothing in their folders.
- [x] Notes: a missing file, an internet image, a script error that only the copy has, and a folder path each give their note. A clean board gives none.
- [x] The finished file contains no `127.0.0.1`, `inject.js` or data folder path.
- [x] Too large and too slow give their message and leave no file.
- [x] Drop one HTML, three HTML at once, a PNG, a folder, and text. Each behaves as in Q11 to Q15, in both themes. The open board, its scroll position and picks stay.
- [x] Isolation, from inside an imported page: reading `/p/…`, `/api/passes` and another import fails; posting to `/api/show` fails; `parent` and `top` are not readable; it cannot navigate the window, open a pop-up or submit a form. Escape works, and a link opens in the configured browser only on a real click.
- [x] 20 newer boards delete the import and its file; an open one goes on leaving; `Remove` works; restart keeps imports; a missing file or damaged entry is dropped with a log line.
- [x] A shared copy with picks, dropped in, shows the board with its picks.
- [x] The effect ends within 1.5 s, leaves no elements behind, and plays with `prefers-reduced-motion` set both ways.
- [x] For each visual item, the measured or computed value next to D8e's. Side-by-side captures in dark and light, English and Chinese, with a normal board open.
- [x] P31 and P32 probes in `.scratch/2026-12-26-p31-review/` and `.scratch/2026-12-27-p32-review/` still give their expected values.

- [x] PNG of the fixture site at Fill, Phone and Laptop gives width × full height × scale. Compare with shared HTML at the same width, including a lazy image, dark and light, and both a pick and typed text.
- [x] A board taller than 8,192 px saves at 1×, one beyond 16,384 px is refused without leaving a file, and an inner scroller behaves as specified.
- [x] Repeated exports of the same board give the same PNG pixels.
- [x] The clipboard receives the correct file or image, as logged. A forced failure preserves the saved copy and shows an explanation.
- [x] The menu works by mouse and keyboard in both themes and languages at 1160, 640 and 400 px.
- [x] SPEC, both READMEs, both guides and the recipe-sample pictures describe the updated workflow.

## Out of scope
- Uploading or public links. Importing folders, images or zip files. `dfd share` for agents (F18). Editing an import. Version bump and release.

## Execution notes

Baseline: `e11f490`, 2026-12-27. `node --test tests/versions.test.mjs` passed 5/5. The P32 probe passed, including seven archived images, preserved scroll at 1995 px, the archived menu and tag refusal. Only plan and index revisions followed the declared base. Logs: `.scratch/2026-12-27-033-share-and-drop/baseline-*.log`.

- S1: `ecc750c`. Version tests passed 5/5. P32 probe passed with the same archived assets, scroll position, menu behavior and tag refusal. Logs: `.scratch/2026-12-27-033-share-and-drop/s1-*.log`.

- S2: `6f2e175`, `374bb23`. The packer probe passed with classic and module scripts, a dynamic import, local JSON, SVG, srcset and read-only picks.
- S3: `c55f1f2`. The notes probe passed for clean, missing, internet, script error and local path. Limit fixtures left no file at 52 MB and at 30 seconds.
- S4: `d19a3c1`. The button and notes fit in both header modes and languages at 1160, 640 and 400 px.
- S5 and S6: `0346544` and fixes through `360a409`. Isolation, real file drags, duplicate ordering, menu, removal and persistence passed. Scroll and picks stayed at 850 px and selected. The effect ran with both motion settings and left no elements.
- S7: `ab97a4b`, `23ea46a`. Both recipe-sample images and guide callouts refreshed. Guide test passed.

Original checks: 92/92 tests, P31 and P32 probes, limit and note fixtures, and D8e comparisons. Every server fixture set an isolated `DFD_DATA_DIR`. The real library was read to select the 12 boards and serve the selected source files. These checks did not create or write to the owner's `shared/` folder.

Evidence: `.scratch/2026-12-27-033-share-and-drop/`, including `final-*.log` and `assets/`. The real board names are in the untracked library log. Cases 01 theme, 02 picks, 03 text, 05 classic, 07 SVG, 08 raster, 09 responsive, 11 navigation and 12 single-file saved with no notes. Case 04 stylesheet reported a copy-only invalid URL and jsDelivr use. Cases 06 module and 10 canvas reported a copy-only invalid URL. All 12 have board and copy comparisons.


- S8: `ee8c030`, `f94994a`. Full PNG rendering uses the packed document. The tall and inner-scrolling fixtures passed, including crop-and-note fallback for two independent scrollers.
- S9: `37264c9`, `9e84978`. The format menu passed mouse, Enter, arrows, Escape and outside click in both header modes, both themes and languages at all three widths. The mock clipboard received the HTML file and PNG image separately. Forced failure left the file and showed the saved status and clipboard explanation. Explorer selection happened only through the action.
- S10: `034ee24`. SPEC, both READMEs, the skill and both guides updated. Recipe-sample images retaken using the existing capture recipe. The guide test passed.

**Final checks at code commit `f94994a`**

| Check | Observed | Evidence in `.scratch/2026-12-27-033-share-and-drop/` |
|---|---|---|
| `node --test tests/index.js` | 92 passed, 0 failed. | `final-tests.log` |
| Fixture HTML at 390 and 1440 px | Both offline copies made zero HTTP requests. CSS, font, SVG, srcset, classic and nested modules, dynamic import, frame, local JSON, menu and internal anchor worked. The board-to-copy comparisons differed by 0.34% and 0.07% of pixels with saved picks shown in both captures. | `final-fixture.log`, `final-comparisons.log`, `assets/fixture-*-comparison.png` |
| Repeat, pick, archive and theme | Repeat HTML hashes matched, changing a pick changed the hash, and archive JavaScript stayed at the old version. Light theme, read-only option and typed text persisted on disk and after import. Source contained no app loopback address, injector name or data folder path. | `final-fixture.log`, `assets/fixture-import.png` |
| Library and notes | Twelve read-only sources compared in an isolated server. Results by case are above. Clean, missing file, internet image, copy-only script error and local path notes verified. | `final-library.log`, `final-notes.log`, `assets/library-*-comparison.png` |
| Export limits | 52 MB was refused and the unresponsive board timed out after about 30 s. Neither left a copy. | `final-limits.log` |
| Drop and effect | One HTML, three HTML files, a PNG, a folder, text and a duplicate exercised with DevTools over the header, sidebar and board. Open route, 850 px scroll and the selected option stayed. The animation appeared in both motion settings and its elements were removed before the 1.5 s limit. | `final-drop.log`, `assets/s6-*.png` |
| Import security and lifetime | Reads and writes to the app, board and other import were blocked. Parent and top were unreadable. Popup, form and top navigation were blocked. Escape exited the import, and only the real click delegated the link. Restart and visible count 1 retained the import. An open import expired after leaving with 20 newer entries. Remove deleted the file. Invalid and missing entries logged and dropped. | `final-import.log`, `final-eviction.log`, `final-tests.log` |
| D8e visual comparison | D8e share button 136 × 32 px. App compact button measured 123 × 32 px in English and 100 × 32 px in Chinese before the caret, folding with the adjacent actions to 28 px expanded or 32 px compact. Border and tint use the app lead, with 16% fill, 30% on hover and 1.5 px icon stroke. Dark edge matched D8e at #43B6C3. Light used the app’s #0B6873 versus D8e #0F7683. Both overlays measured 72% cover, 3 px inset edge, 90 px glow, 22 × 34 px caption padding and 20 px caption heading. Both used 40 px ring, 150 × 190 px sheet, 34 particles, 700 ms ring, 900 ms sheet and a 1500 ms card flash. | `final-d8e.log`, `final-ui.log`, `assets/*-comparison-*.png` |
| P31 and P32 | P31 checked sidebar menu, counts and resize. P32 checked seven archived images, version navigation, in-page anchor and archived menu, resize and compare. One earlier P32 click was transient and final reruns passed. | `final-p31.log`, `final-p32.log` |
| PNG at Fill, Phone and Laptop | 1716 × 3634, 780 × 3682 and 2880 × 3634 respectively. All six light and dark exports matched the same-width HTML capture pixel for pixel. Lazy image, selected pick and typed text present. | `final-png-fixture.log`, `final-png-comparisons.log`, `assets/png-fixture-*.png` |
| PNG tall, fallback and repeat | 8,500 CSS px exported at 1×. 17,100 px was refused. An inner scroller exported all 2,950 CSS px. Ambiguous inner scrolling saved the 844 px visible height at 2× and reported the crop. Repeated PNG bytes matched. | `final-png-limits-clipboard.log` |
| Clipboard and format menu | HTML file and PNG picture logged separately. Simulated clipboard failure kept the copy and reported the failure. A separate Explorer action selected it. Mouse and keyboard passed across the width, theme and language matrix, with no hand cursor. | `final-png-limits-clipboard.log`, `final-format-menu.log`, `assets/format-*.png` |
| Docs and recipe | README and guide screenshots retaken in both languages. Guide test included in the full suite. | `s10-readme.log`, `assets/readme/` in the repository |

**Wording**
Notes and limits use 无法加载文件, 副本中的脚本出错, 需要联网, 包含本机路径, 无法在资源管理器中选中文件, 文件过大，无法合成一个文件分享, 分享超时, 正在保存另一份副本, 找不到画板, 无法保存副本, 内容过长，无法保存为一张图片, 可滚动区域只保存了当前显示的部分, 副本已保存，无法复制到剪贴板, HTML 文件不能超过 50 MB and 无法导入网页.

**Exceptions and follow-ups**
Three real HTML library copies reported copy-only invalid URL script errors. The stylesheet case also reported internet use. The copies were saved and the notes and comparison captures are available for those cases. Trace the runtime URL constructors in those three boards in a follow-up. Native Windows clipboard access was replaced by the specified test log. No fixture opened Explorer or wrote to the owner's real data folder.

**Blocked**
None.

**Summary**
P33 adds offline HTML sharing, full-board PNG sharing, an explicit Explorer action and Windows clipboard delivery. Dropped HTML enters Recent without replacing the open board and runs in an opaque sandbox. The plan combines S5 and S6 in one commit because the import flow and frame relay share the same entry points. Later S8–S10 implement the owner’s approved format and clipboard addition.

**R1 fixes** (`40e312d`, `94c29c1`, `4fe3f4d`; written by the reviewer, because Codex reached its usage limit after committing the code)

- R1-A, R1-B: `src/share-resolver.mjs` maps addresses set while the copy runs. `src/share-assets.mjs` also packs files named in the page's markup, scripts and JSON. A local address the copy cannot resolve gives a missing-file note.
- R1-C, R1-D: `import.meta.url` gives a stable address inside the copy. Frames use `srcdoc`, including frames whose address is set later with a query.
- R1-E: saved picks are written only when they differ, so a board that redraws on `data-dfd` no longer loops.
- R1-F: files already placed in the page are left out of the runtime list, unless a script may ask for them.
- R1-G: both bundled PowerShell scripts run with `-ExecutionPolicy Bypass`.
- Executor's sweep of real boards: 12 with copy-only script errors and 3 timeouts before, none after in 39. Fixture and board comparisons: `.scratch/2026-12-27-033-r1/`.
- This settles the three invalid URL cases listed under Exceptions and follow-ups.

## Review

### R1 — 2026-12-27
Verdict: fix needed
Reviewed: e11f490..f864736
Checks run:
- `node --test tests/index.js` → 92 pass, 0 fail (reviewer; the diff touches tests)
- `sweep.mjs` in `.scratch/2026-12-27-p33-review/`: 36 real boards shared as HTML from three isolated copies → 13 with a script error only the copy has, 3 timed out, the rest without a wrong note (reviewer)
- `one.mjs` there: D8e and `website/passes/06-my-story` as HTML and PNG, inspected → below (reviewer)
- `git diff --check main..HEAD` → clean (reviewer)
- Import isolation, drop, eviction, limits, menu and PNG sizes, accepted from Execution notes at f94994a after reading the code
- Not run: the real clipboard and File Explorer. Left to the owner.
Findings:
- **R1-A** [must] `src/share-pack.mjs`: files a script names while running are not mapped. In the D8e copy all project icons set with `img.src = 'assets/icons/…'` are broken. 49 of 188 real boards work this way. Expected: one resolver in the copy, used for `src`, `href`, `srcset`, `poster`, `setAttribute`, markup added later, inline styles, `Image`, `Audio`, `fetch` and `XMLHttpRequest`. Also pack files that exist inside the serving root and are named in a string of the page's HTML, scripts or JSON, so pictures behind a switch are present.
- **R1-B** [must] `src/share.mjs` `inspectEvents`: those failures are silent. The offline check only looks for addresses starting with the copy's own file name, so `file:///…/shared/assets/…` is ignored and D8e reports no missing file. Expected: every failed or attempted load of a local address gives a note with its name. A wrong copy without a note is the worst outcome of this feature.
- **R1-C** [must] `src/share-pack.mjs`: modules run from `data:` addresses, so `new URL('x', import.meta.url)` throws `Invalid URL`. 11 of the 36 boards fail this way, and their later script never runs. This was listed as a follow-up, but it is the main case for the website boards. Expected: `import.meta.url` gives a stable made-up address inside the copy, and the resolver of R1-A turns the result into the packed file.
- **R1-D** [must] `src/share-pack.mjs`: frames become `data:` documents with their own origin. The page can no longer reach them: D8e's inner page fails with a SecurityError, and both guides fail on `createElement` of null. Expected: `srcdoc`, which keeps the page's origin. A frame whose address a script sets later, with a query, works too (D8e: `sample.html?v=4`).
- **R1-E** [must] `src/share-pack.mjs` `sharedRuntime`: `apply` runs on every added element and writes `data-dfd` again even when nothing changed. A board that redraws when `data-dfd` changes then loops for ever; D8, D8c and D8d time out. Expected: write only on a difference, as few times as needed. Add D8 as a fixture shape.
- **R1-F** [should] Every file is packed twice, in place and again in the runtime list, so copies are about 2.7 times the files and the 50 MB limit comes early. Keep one copy of each file, for example in the runtime list only when a page has scripts.
- **R1-G** [should] `src/share-clipboard.mjs`, `src/explorer.mjs`: `powershell.exe -File` fails where Windows blocks scripts, which is the default on a new PC. Add `-ExecutionPolicy Bypass` for these two bundled scripts.

### R2 — 2026-12-27
Verdict: pass
Reviewed: aa62106..4fe3f4d
Checks run (all by the reviewer, evidence in `.scratch/2026-12-27-p33-review/`):
- `node --test` on `tests/` → 93 pass, 0 fail
- `sweep.mjs`: 39 real boards shared as HTML from isolated copies → no copy-only script errors, timeouts or missing files
- `one.mjs`: D8e and My story as HTML and PNG. The D8e PNG shows all project icons
- Board and copy captures of website 08 and 10 → same picture. The high pixel differences in the executor's log come from animation
- Fixture, limits, PNG, import, drop, eviction and notes probes of this plan → pass
- P31 and P32 probes → expected values
- `dropin.mjs`: the D8e and My story copies dropped into DFDesigner → both look right, see R2-A
- Not run: the real clipboard, File Explorer and a drop into the DFShell window. Left to the owner.
Findings:
- R1-A to R1-G: fixed.
- **R2-A** [later] A shared copy whose script reaches into its own frame (D8e) logs a SecurityError once dropped into DFDesigner, because dropped pages have no origin. The page looks right, but that script stops. Opened from disk the same copy works. → F19
