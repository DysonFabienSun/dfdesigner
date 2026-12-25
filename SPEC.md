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
- Agents run `dfd show <folder or file>`. It registers the pass, starts the server and viewer if needed, and opens the pass in the viewer. A folder with no viewable files is refused and not registered.
- `dfd open` starts the server if needed and opens or focuses the viewer. A new viewer opens the newest pass in Recent or shows the empty state. The optional Start menu shortcut runs `dfd open`.
- `dfd project` lists built-in and stored sidebar colours. `dfd project <name> --color <hex> [--ground <hex>] [--alias <folder>]...` sets a colour and optional ground and aliases. Omitting ground derives it from the colour. Supplying aliases replaces the alias list; without `--alias` a project keeps its stored or built-in aliases. The listing shows colours as hex values. `dfd project <name> --clear` removes the stored entry and restores any built-in colour. Changes update an open viewer in place.
- Local tooling can register Darkroom Explorer actions for one HTML item using dfd show --explorer-manifest. The viewer resolves registered action IDs to roll folders, step results, summary finals, their numbered TIFFs and legacy cache TIFFs on local drives. It revalidates the target before opening Explorer and leaves selections untouched.
- After code changes, `dfd open` restarts an out-of-date server from the same checkout, and the open viewer reloads itself at its current route; `dfd show` uses the running server and says so.
- The app lists only registered passes. It does not scan folders on its own.
- On show, the app saves a PNG snapshot of each HTML item, so the pass keeps a record of what the owner saw even if shared files (tokens, generators) change later. Copying shared files into a pass to freeze it is optional and done by the agent that writes the board, not by the app.

## Window
- `dfd show` switches an open viewer to the pass without taking focus. If the window is not in front, its taskbar button flashes until it is opened. `dfd open` and the Start menu shortcut bring it to the front.
- The viewer uses DFShell with a dark native Windows caption and loading surface, a WebView2 profile under the DFDesigner data folder, and a caption that follows the displayed pass. DFShell attaches to the Node server. Closing the window releases the viewer's pass watcher. The Node server runs until `dfd stop` or a stale restart through `dfd open`.
- Links to outside websites in a board open as tabs in the owner's main Ego browser.
- The DFDesigner icon and AppUserModelID `DFS.DFDesigner` appear on the native window and the Start menu shortcut. The window's taskbar relaunch command runs `dfd open`, which starts the server if needed.
- The left bar starts with the five most recently shown visible passes. Below Recent, each project appears once under Last 24 hours, This week or Earlier according to the rolling age of its newest listed pass. Empty bands are omitted. Projects without a saved position appear first in each band, newest first, followed by projects in their saved order. Drag a project header or press Alt+↑ or Alt+↓ on a focused header to change its order within the band.
- Projects in the first visible band open by default and later projects fold by default. Click the header to fold or open a project. A right-edge chevron shows its state, and each project remembers its fold setting. A folded project shows its pass count, newest age, the selected pass or newest pass, and any starred passes. An open project lists subjects by their newest pass, with newest passes first in each group. Subject-less passes appear last under Misc when the project has named subjects. A project with only subject-less passes shows its passes directly under the header.
- Project headers use a 16 px Orca project icon and a 13 px semibold name. A project without an icon shows its uppercase initial in a tile with its project colour and ground. Later bands dim the mark. A 3 px band runs down the open project, with the selected row's marker aligned to it in the full project colour. Recent uses colour squares, and projects without an app colour use neutral grey. Passes can be starred or hidden in app state without touching files. Missing or empty passes are treated like hidden passes until files return and are labelled Missing or Empty under "Show hidden".
- Subject headings use 12 px semibold text tinted with the project colour, or the default text colour for projects without a colour. Pass names, tags and ages share a baseline, as do project names and their count and age. Ordinal tags right-align in a column before the age. Row actions appear in place of the age on hover or keyboard focus. Pass and subject labels use readable names such as “Wedge weight” for `02-wedge-weight`. The tooltip shows the original folder name and project. The main header, window title and lightbox use the display names without tags.
- Main pane: a pass with exactly one HTML item shows the board full size and any other items in a thumbnail strip. Passes with multiple HTML items or with only media use a grid. Clicking a tile focuses it; an image opens in a lightbox over the darkened window, with previous/next buttons beside a counter (and ←/→), zoom controls (−/+, actual size/fit, scroll wheel, drag to pan; reset for every image), and the filename, pixel size, time and pass always shown below it; any click outside the buttons, or Escape, closes it. Images inside boards are not affected. Every tile, and the header of the item shown full size, shows when the item was first generated: the earlier of the file's creation and modification time, stored in the data folder the first time the app sees the item and never changed afterwards.
  Media grids scroll while keeping each tile's shape, small raster thumbnails use hard pixels at a whole-number scale up to 4× with a badge for scales above 1×, and the lightbox shows enlarged raster images with hard pixels.
- Full-size HTML boards show an amber right edge and a header badge when the pane is narrower than the board's declared `dfd-min-width`. Without a valid declaration, the hint uses sideways scrolling or clipped content and skips intentional ellipses. The edge pulses continuously while the hint is visible, including when reduced motion is enabled. Widening the pane clears the hint once the board fits, and the hint leaves board layout untouched. Snapshots omit the hint and use 1440 × 900 unless a valid declared width exceeds 1440, in which case they use that width at the same height. Valid declarations are integers from 320 to 7680 px.

## Grouping

- Inference strips leading dates from subjects and titles when a name remains. It omits a top-level `.scratch` from the subject and groups worktrees under their repository. Recognized project names use the app’s spelling. App and icon theme art groups under its app in UI or Icon, respectively, and other art groups under DFDesign. Outside known roots and worktrees, the nearest recognized app folder owns the pass. Without one, the grandparent supplies the project.
- Stored projects take part in the same grouping rules as built-ins. Folder matching considers project keys, names and aliases case-insensitively. Names are inferred whenever passes are read, including for previously registered passes. Explicit names take precedence, with project casing matched to another pass’s inferred project when the names differ only in case.

## Data folder

The DFDesigner data folder holds `registry.json` for registered passes, `state.json` for sidebar state including the saved order of project display names, and `items.json` for item timestamps. Optional `config.json` sets the grouping roots, and optional `projects.json` holds stored project colours, grounds, aliases and icon filenames. The viewer copies project icons into `project-icons/` under names based on their contents and removes copies once no project references them.

## Selections (optional)
- Boards may mark options with `data-q="Q1" data-opt="b"`, and the recommended option with `data-rec`. The recommendation shows as selected until the owner records a choice; it is never written to the file.
- Left-click records an option in `selections.yaml` next to the board (clicking it again clears it). Right-click on any option denies the whole question (`Q1: deny`); right-click again clears it, and a left-click picks an option instead.
- A question can take typed text: `<textarea data-q="Q1" data-text></textarea>` or a one-line `<input>` with the same attributes, one per question. It saves shortly after the owner stops typing and when they leave the field, shows `Saved` below it, and says so if saving fails. Clearing it removes the answer. Escape leaves the field before it leaves the board.
- Text is an answer like a click. Alone it is saved as `Q1: { text: … }`. On a question that also has options it sits beside the choice as `Q1: { option: b, text: … }`, and neither change discards the other. Without a clicked option the text is the answer and the recommendation no longer applies. A question without text keeps the plain `Q1: b` form.
- The board script gives the field a default look that takes the board's own colours and font. Any style in the board overrides it.
- Selected, dimmed (the other options of an answered question) and denied options are styled clearly apart.
- Agents read `selections.yaml` only when the owner points to it, normally by replying `picks` (DFDesign `standards/ids.md`). The chat reply is the authority when the two differ; a denied question with no instruction in chat is asked about, never guessed.

## Not in v1
Annotations or pins, in-place editing, MCP, automatic folder scanning, running git.
