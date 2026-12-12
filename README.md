# DFDesigner

DFDesigner opens design passes in a dedicated Ego Lite window. A pass is a folder containing an HTML board, images, GIFs, or video. The sidebar lists five recent passes and groups previously shown passes under foldable projects ordered by latest activity.

## Run

Use PowerShell 7 with Node.js 24 and Ego Lite installed at
`C:\Program Files\Citro Labs\ego lite\Application\ego.exe`.

```powershell
npm ci
node bin/dfd.mjs show 'C:/path/to/pass'
node bin/dfd.mjs show 'C:/path/to/pass/board.html'
node bin/dfd.mjs stop
```

For the shorter `dfd show` and `dfd stop` commands, run `npm link` once from this checkout. Showing a folder opens its single HTML board or a grid of items. Showing a file opens its pass and focuses that item. Use `--project`, `--subject`, and `--title` to override inferred labels. Use `--no-window` to register a pass and capture its snapshots without opening a window.

The first window on a new DFDesigner profile opens Ego Lite's one-time setup wizard. Complete it to use that profile. DFDesigner uses its own profile and keeps data at
`D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/`.
Set `DFD_DATA_DIR` to use a different folder. The viewer binds to `127.0.0.1:47800`, and HTML boards load from `127.0.0.1:47801`. The detached CLI launch writes `server.log` in the data folder.

## Agent skill

Link [the DFDesigner skill](skills/dfdesigner) into the agent's skills folder. On Windows, replace `<skills>` and `<repo>` with the absolute paths to the agent's skills folder and this checkout.

```powershell
New-Item -ItemType Junction -Path '<skills>/dfdesigner' -Target '<repo>/skills/dfdesigner'
```

## Prepare a pass

Keep viewable items at the top level. A lone HTML board opens with other items in a thumbnail strip. Boards can load local scripts and other resources within their serving root, which is the project folder, GP topic, DFDesign root, or pass folder's grandparent. Links to outside websites open in the owner's main Ego browser.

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

Give each choice a question and option, and add `data-rec` to the recommended choice:

```html
<button data-q="Q1" data-opt="a">Stack</button>
<button data-q="Q1" data-opt="b" data-rec>Columns</button>
```

The recommendation appears selected until the owner saves a choice. Left-click to save a choice in `selections.yaml`. Left-click the same saved choice again to clear it and show the recommendation again. Right-click any option to deny the whole question, or right-click again to clear the denial.

When the owner replies `picks` in chat, read `selections.yaml` for the saved choices and use the recommendation for questions with no entry. The owner's chat reply overrides the file.

See [the behavior spec](SPEC.md) and [plan status](plans/README.md).
