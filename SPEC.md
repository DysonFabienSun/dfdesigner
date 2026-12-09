# DFDesigner spec

What the app does, as decided by the owner (2026-12-09). Plans implement it; change this file when a decision changes.

## Purpose
One place to see what agents make for review: HTML boards, images, GIFs and video. Seeing is the main feature. Selecting options is optional, and the owner's chat reply always overrides anything the app records.

## Unit: the pass
- A pass is one folder of things shown together (for example `passes/03-slug/`, a GP `output/` folder, or a project `.scratch/YYYY-MM-DD-topic/`).
- Only top-level viewable files in the pass folder are listed. Boards can load resources within their serving root, which is the project folder, GP topic, DFDesign root, or pass folder’s grandparent.
- An optional `pass.yaml` in the folder sets the order and titles of items.
- Old passes are kept as folders. The app never stores history in git and never creates worktrees.

## Showing
- Agents run `dfd show <folder or file>`. It registers the pass, starts the server and window if needed, and brings the window forward with that pass open.
- The app lists only registered passes. It does not scan folders on its own.
- On show, the app saves a PNG snapshot of each HTML item, so the pass keeps a record of what the owner saw even if shared files (tokens, generators) change later. Copying shared files into a pass to freeze it is optional and done by the agent that writes the board, not by the app.

## Window
- A dedicated Ego Lite app window (`--app`) with its own profile, separate from the owner's browsing.
- Left bar: Recent at the top, then a tree of Project → Subject → Pass, newest first. Old passes collapse by default. Passes can be starred or hidden; this is app state only and never touches files.
- Main pane: a pass with exactly one HTML item shows the board full size and any other items in a thumbnail strip. Passes with multiple HTML items or with only media use a grid. Clicking a tile focuses it.

## Selections (optional)
- Boards may mark options with `data-q="Q1" data-opt="b"`. Clicking one records it in `selections.yaml` next to the board.
- Agents read `selections.yaml` only when the owner points to it. The chat reply is the authority when the two differ.

## Not in v1
Annotations or pins, in-place editing, MCP, automatic folder scanning, running git.
