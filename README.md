# DFDesigner

DFDesigner opens design passes in a native DFShell window. A pass is a folder containing an HTML board, images, GIFs, or video. The sidebar lists five recent passes and groups previously shown passes under foldable projects ordered by latest activity.

## Run

For first-time setup, give `ADAPT.md` to your coding agent. It is in `release/` in the repository and at the root of the release zip.

Use PowerShell 7, Node.js 24, Windows 11 with the WebView2 Evergreen Runtime, and the bundled DFShell 0.1.0. Microsoft Edge supplies headless snapshots and opens external board links by default. Configure local paths in `config.local.json` or with `DFD_DFSHELL_PATH` and `DFD_BROWSER_PATH`.

```powershell
npm ci
node bin/dfd.mjs show 'C:/path/to/pass'
node bin/dfd.mjs show 'C:/path/to/pass/board.html'
node bin/dfd.mjs stop
```

For the shorter `dfd show` and `dfd stop` commands, run `npm link` once from this checkout. Showing a folder opens its single HTML board or a grid of items. Showing a file opens its pass and focuses that item. Use `--project`, `--subject`, and `--title` to override inferred labels. Use `--no-window` to register a pass and capture its snapshots without opening a window.

The visible viewer uses `dfshell/dfshell.exe` from the extraction by default. Set `DFD_DFSHELL_PATH` to an absolute path when using another executable. The pinned release SHA-256 is `55E7D30045C432B108E550FFADA0101719BA85B63F336E70928DF6B1E9FBBBB3`.

DFDesigner stores data under `%LOCALAPPDATA%/DFDesigner/` by default. Set `DFD_DATA_DIR` to use a different folder. Optional `config.local.json` configures dataDir, dfshell, browser and grouping roots. Environment variables take precedence, and restart with `dfd stop` then `dfd open` after edits. DFShell uses the dark Windows caption and loading surface. It attaches to Node and keeps its generated manifest, WebView2 storage and launch log under `dfshell/` in that folder. The Node server writes `server.log` there at the data root and stays up until `dfd stop` or a stale-server restart through `dfd open`.

The viewer binds to `127.0.0.1:47800`, and HTML boards load from `127.0.0.1:47801`. For an isolated fixture, set `DFD_PORT`, `DFD_BOARD_PORT`, `DFD_DATA_DIR` and a unique dot-separated `DFD_DFSHELL_APP_ID` together. Verify both listeners belong to the fixture before registering a pass.

## Agent skill

Link [the DFDesigner skill](skills/dfdesigner) into the agent's skills folder. On Windows, replace `<skills>` and `<repo>` with the absolute paths to the agent's skills folder and this checkout.

```powershell
New-Item -ItemType Junction -Path '<skills>/dfdesigner' -Target '<repo>/skills/dfdesigner'
```

## Prepare a pass

Keep viewable items at the top level. A lone HTML board opens with other items in a thumbnail strip. Boards can load local scripts and other resources within their serving root, which is the project folder, GP topic, DFDesign root, or pass folder's grandparent. Links to outside websites open in the configured browser.

An optional `pass.yaml` can provide a title and order items:

```yaml
title: Layout studies
items:
  - file: board.html
    title: Composition
  - file: palette.png
    title: Palette
```

Each `dfd show` refreshes the PNG for every HTML item under `.dfd/snapshots/`. Copy board resources into the pass to preserve the live board as well.

Copy one of the self-contained starters in `skills/dfdesigner/reference/`. Use `board-questions.html` for questions down the page and `board-preview.html` for a large preview with a side panel. Replace the neutral sample content, keep the interaction hint, and give each native button a question and option. Add `data-rec` to the default option. New boards do not label or badge the default:

```html
<button data-q="Q1" data-opt="a">Stack</button>
<button data-q="Q1" data-opt="b" data-rec>Columns</button>
```

The default appears selected until the owner saves a choice, and other options fade to 75% until hovered. Left-click to save a choice in `selections.yaml`. Left-click the same saved choice again to clear it and show the default again. Right-click any option to deny the whole question, or right-click again to clear the denial.

When no set of options fits, add a text field. It can stand alone or sit beside a question's options:

```html
<label for="q2">Q2 What should the empty state say?</label>
<textarea id="q2" data-q="Q2" data-text placeholder="Type an answer"></textarea>
```

It saves as the owner types and needs no styling. The answer is stored as `Q2: { text: … }`, or as `Q2: { option: a, text: … }` when an option is picked too.

When the owner replies `picks` in chat, read `selections.yaml` for the saved choices and use the default for questions with no entry. The owner's chat reply overrides the file.

See [the behavior spec](SPEC.md) and [plan status](plans/README.md).
