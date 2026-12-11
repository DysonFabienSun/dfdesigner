# DFDesigner spec

What the app does, as decided by the owner (2026-12-09). Plans implement it; change this file when a decision changes.

## Purpose
One place to see what agents make for review: HTML boards, images, GIFs and video. Seeing is the main feature. Selecting options is optional, and the owner's chat reply always overrides anything the app records.

## Unit: the pass
- A pass is one folder of things shown together (for example `passes/03-slug/`, a GP `output/` folder, or a project `.scratch/YYYY-MM-DD-topic/`).
- Only top-level viewable files in the pass folder are listed. Boards can load resources within their serving root, which is the project folder, GP topic, DFDesign root, agent scratch root, or pass folder’s grandparent.
- Claude session scratchpad passes are grouped under `Scratchpad` and served from their `scratchpad` folder. Orca chat scratch passes are grouped under `Orca chat` and served from their chat ID folder. The scratch root itself can also be shown as a pass.
- An optional `pass.yaml` in the folder sets the order and titles of items.
- Old passes are kept as folders. The app never stores history in git and never creates worktrees.

## Showing
- Agents run `dfd show <folder or file>`. It registers the pass, starts the server and window if needed, and brings the window forward with that pass open. A folder with no viewable files is refused and not registered.
- `dfd open` starts the server if needed and opens or focuses the viewer. A new viewer opens the newest pass in Recent or shows the empty state. The optional Start menu shortcut runs `dfd open`.
- After code changes, `dfd open` restarts an out-of-date server from the same checkout, and the open viewer reloads itself at its current route; `dfd show` uses the running server and says so.
- The app lists only registered passes. It does not scan folders on its own.
- On show, the app saves a PNG snapshot of each HTML item, so the pass keeps a record of what the owner saw even if shared files (tokens, generators) change later. Copying shared files into a pass to freeze it is optional and done by the agent that writes the board, not by the app.

## Window
- A dedicated Ego Lite app window (`--app`) with its own profile, separate from the owner's browsing.
- Every DFDesigner window uses the same dedicated profile regardless of the server's data folder.
- A background helper keeps the window's large and small ICO icons loaded at the window's DPI and restores them if Ego resets them. The helper never takes focus. Windows groups the window under Ego Lite.
- Left bar: Recent at the top, then foldable time sections (Within 24 hours, Within 3 days, Within a week, This month, This year, Earlier, by when a pass was last shown; empty sections are not shown), each holding a tree of Project → Subject → Pass, newest first. Old passes collapse by default. Passes can be starred or hidden; this is app state only and never touches files. Passes whose folder is missing or has no viewable files are left out like hidden ones (labelled Missing or Empty under "Show hidden") and come back once they have files.
- Names use folder slugs as written, including numeric prefixes such as `01b-`. Inferred names omit a leading date in subjects and pass titles when a name remains. A project or worktree’s top-level `.scratch` folder is omitted from the subject, and a worktree is grouped under its main repository. Names are inferred whenever passes are read, including for previously registered passes. Explicit names take precedence, with project casing matched to another pass’s inferred project when the names differ only in case.
- Main pane: a pass with exactly one HTML item shows the board full size and any other items in a thumbnail strip. Passes with multiple HTML items or with only media use a grid. Clicking a tile focuses it; an image opens in a lightbox over the darkened window, with previous/next buttons beside a counter (and ←/→), zoom controls (−/+, actual size/fit, scroll wheel, drag to pan; reset for every image), and the filename, pixel size, time and pass always shown below it; any click outside the buttons, or Escape, closes it. Images inside boards are not affected. Every tile, and the header of the item shown full size, shows when the item was first generated: the earlier of the file's creation and modification time, stored in the data folder the first time the app sees the item and never changed afterwards.
  Media grids scroll while keeping each tile's shape, small raster thumbnails use hard pixels at a whole-number scale up to 4× with a badge for scales above 1×, and the lightbox shows enlarged raster images with hard pixels.

## Selections (optional)
- Boards may mark options with `data-q="Q1" data-opt="b"`, and the recommended option with `data-rec`. The recommendation shows as selected until the owner records a choice; it is never written to the file.
- Left-click records an option in `selections.yaml` next to the board (clicking it again clears it). Right-click on any option denies the whole question (`Q1: deny`); right-click again clears it, and a left-click picks an option instead.
- Selected, dimmed (the other options of an answered question) and denied options are styled clearly apart.
- Agents read `selections.yaml` only when the owner points to it, normally by replying `picks` (DFDesign `standards/ids.md`). The chat reply is the authority when the two differ; a denied question with no instruction in chat is asked about, never guessed.

## Not in v1
Annotations or pins, in-place editing, MCP, automatic folder scanning, running git.
