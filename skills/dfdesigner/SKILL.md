---
name: dfdesigner
description: Show HTML boards, images, GIFs, and videos to the owner in DFDesigner. Use for design passes, interpreting a reply of "picks", or setting a project's sidebar colour or icon.
---

# DFDesigner

DFDesigner is a local viewer for design passes. Use `dfd` if it is on PATH. Otherwise substitute `node "<this skill's folder>/../../bin/dfd.mjs"`, resolving the skill's folder to its location in the repository.

## Show a pass

- Name the pass folder with a lowercase, hyphenated slug of two to four words. The folder name supplies the sidebar title, and a leading number becomes a tag.
- Keep viewable files at the top level. A single HTML board opens full size with the other items in a thumbnail strip. Multiple HTML boards or a media-only pass open in a grid. Use `pass.yaml` to set a pass title, item titles or order.
- Add `<meta name="dfd-min-width" content="N">` with the smallest width the board needs in pixels (an integer from 320 to 7680): the widest element that cannot wrap or shrink, plus the page's side padding, with no safety margin. Let rows of images and cards wrap so that number stays small; a board that reflows cleanly at any width can leave the tag out. Without it, the viewer estimates fit from clipped content.
- Before handing over an HTML board, run `dfd show <folder|file> --no-window` and inspect `<pass>/.dfd/snapshots/<file>.png`.
- Run `dfd show <folder|file>` to open the pass in the native DFShell viewer. If the window is in the background, its taskbar button glows. Use `--project NAME`, `--subject NAME`, or `--title NAME` to override an inferred label. `--no-window` registers the pass and captures HTML snapshots without opening the window.
- Use `dfd open` to open or focus the viewer and start or restart its server as needed. Use `dfd stop` to stop the server. When the owner needs to restart the viewer after code changes, point them to the DFDesigner Start menu shortcut, which runs `dfd open`.

## Read picks

Mark each board option with `data-q="Q1"` and `data-opt="a"`. Add `data-rec` to the recommended option. When the owner replies `picks`, read `selections.yaml` beside the board. An unclicked question uses its recommendation.

Options come first; text fields are rare. Use one only when the answer can't be listed, such as a name, a memory or a wording. Write `<textarea data-q="Q2" data-text></textarea>` (or `<input data-q="Q2" data-text>` for a few words) with a visible label, at most one per question. It needs no script or styling, and saves as the owner types. The viewer adds the look, so snapshots show a plain browser field. Don't add a button or a copy step.

In `selections.yaml` an answer is either an option (`Q1: b`) or, once text is typed, a map: `Q2: { text: … }` or `Q2: { option: b, text: … }`. Text alone is the answer. Text beside an option qualifies it, and beside `deny` says what to do instead. An empty text-only question is unanswered: leave it open and don't guess. The owner's chat reply overrides the file. Ask about a `deny` entry if the chat reply gives no choice for it.

## Set a project colour

Set a sidebar colour for a project's first pass or when the owner asks. Run `dfd project` to list colours, `dfd project <name> --color "#RRGGBB" [--ground <hex>] [--alias <folder>]...` to set one, and `dfd project <name> --clear` to remove the stored entry. A three-digit hex colour also works. Omitting `--ground` uses an automatic ground. Repeat `--alias` to replace the alias list with one or more folder names; without it, existing aliases are kept. The listing shows each project's colour as hex, so a new colour can avoid existing ones. Aliases group matching art folders and stray folders under the project.

Set the app's Orca project icon with `dfd project <Name> --icon "D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/project-icons/<app>.png"`. Use `dfd project <Name> --no-icon` to remove the icon. When no icon is set, the sidebar shows the project's initial in a tile.

The viewer never edits pass files. Its only writes in a pass folder are `selections.yaml` and the HTML snapshots.
