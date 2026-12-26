# P33 — Share a copy, and open a dropped page

Status: ready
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

### Wording (zh-CN)
Share a copy 分享副本 · Saving… 正在保存… · Saved 已保存 · Saved, with notes 已保存，请留意 · Not saved 未保存 · Drop to open 松开即可打开 · Temporary page in Recent 临时显示在“最近”中 · Imported 导入 · Temporary 临时 · Only HTML files open here. 只能打开 HTML 文件 · Remove 移除 · Copy file path 复制文件路径. Notes and limits: plain zh-CN following `dfs-localization`; list them in the Execution notes.

## Constraints
- The app writes nothing new in pass folders. `shared/` and `imports/` are in the data folder.
- New `/api` writes use the origin check. The browser sends content and a display name for an import, never a path. File names on disk are made by the server.
- No new dependency. Parse HTML with the headless browser's own parser, on the original source, not on the page after its scripts ran.
- No hand cursor anywhere. Interface text through `i18n.js` and `localized()`.
- Put sharing, importing and the effect in new modules. Do not grow `app.js`, `viewer.js` or `server.mjs` by more than about 60 lines each.
- Follow DFDesign `standards/test-limits.md`: shared runner, profiles deleted, no long single commands.
- README and guide pictures come only from the recipe sample. `.scratch/2026-12-27-cards/readme.mjs` retakes both and places the guide's markers. Never replace them with a test page.

## Steps
- [ ] S1 Split the file listing out of `savePage` so boards and stored versions can use it. Check: `node --test tests/versions.test.mjs` and the P32 probe `.scratch/2026-12-27-p32-review/probe.mjs`.
- [ ] S2 The packer: one HTML from a page and its files (Q2 to Q5, Q9). Check: a new `tests/share.test.mjs` for the parts that need no browser, and the fixture site below.
- [ ] S3 Save, name, offline check and notes (Q6, Q7, Q9). Check: each kind of note from a fixture that causes it.
- [ ] S4 Header button, states and notes panel (Q1, Q8). Check: both modes, both languages, 1160, 640 and 400 px.
- [ ] S5 Import store, serving and isolation (Q12, Q15 to Q17, Q19, Q20) and `dfd imports` (Q21). Check: `node --test tests/imports.test.mjs` and the isolation cases below.
- [ ] S6 Overlay, drop, effect and menu (Q11 to Q14, Q18). Check: a real drag through DevTools `Input.dispatchDragEvent` over the sidebar, the header and a board.
- [ ] S7 Skill, SPEC, both READMEs, both guides with retaken pictures, AGENTS.md terms if new. Check: `node --test tests/guide.test.mjs`.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass.
- [ ] Fixture site: relative styles with `@import` and fonts, a classic script, a module with two levels of imports and a dynamic import, `srcset`, a desktop-only background, an inline SVG `<use>` of a local file, a local page in a frame, a `fetch` of local JSON, and in-page links. Its shared copy, opened from disk with the network off, looks the same at 390 and 1440 px (compare captures), works the same, and requests nothing.
- [ ] Sharing twice gives the same SHA-256. Changing one pick changes it.
- [ ] A copy of an older page version holds that version's files. A copy in light theme opens in light.
- [ ] Picks show in the copy, and clicking an option or typing does nothing. A menu button still works.
- [ ] Copies of 12 real boards of different kinds from the owner's library, made in an isolated data folder, are compared with their boards. List each result, with any note, in the Execution notes. Read the boards only; write nothing in their folders.
- [ ] Notes: a missing file, an internet image, a script error that only the copy has, and a folder path each give their note. A clean board gives none.
- [ ] The finished file contains no `127.0.0.1`, `inject.js` or data folder path.
- [ ] Too large and too slow give their message and leave no file.
- [ ] Drop one HTML, three HTML at once, a PNG, a folder, and text. Each behaves as in Q11 to Q15, in both themes. The open board, its scroll position and picks stay.
- [ ] Isolation, from inside an imported page: reading `/p/…`, `/api/passes` and another import fails; posting to `/api/show` fails; `parent` and `top` are not readable; it cannot navigate the window, open a pop-up or submit a form. Escape works, and a link opens in the configured browser only on a real click.
- [ ] 20 newer boards delete the import and its file; an open one goes on leaving; `Remove` works; restart keeps imports; a missing file or damaged entry is dropped with a log line.
- [ ] A shared copy with picks, dropped in, shows the board with its picks.
- [ ] The effect ends within 1.5 s, leaves no elements behind, and plays with `prefers-reduced-motion` set both ways.
- [ ] For each visual item, the measured or computed value next to D8e's. Side-by-side captures in dark and light, English and Chinese, with a normal board open.
- [ ] P31 and P32 probes in `.scratch/2026-12-26-p31-review/` and `.scratch/2026-12-27-p32-review/` still give their expected values.

## Out of scope
- Uploading or public links. Importing folders, images or zip files. `dfd share` for agents (F18). Editing an import. Version bump and release.

## Execution notes

## Review
