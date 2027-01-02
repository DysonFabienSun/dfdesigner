---
name: dfdesigner
description: Show HTML boards, images, GIFs, and videos to the owner in DFDesigner, DFD (or `dfd`) for short. Use when asked to show something in DFD (or `dfd`), for design passes, interpreting a reply of "picks" or "wip", or setting a project's sidebar colour or icon.
---

# DFDesigner

DFDesigner, DFD (or `dfd`) for short, is a local viewer for design passes. Run the `dfd` command if it is on PATH. Otherwise resolve this skill directory through any junction, then run `node "<resolved skill directory>/../../bin/dfd.mjs"`.

## Reuse existing tools before building a board

For new boards and revisions, check the project's existing passes, generators and components first. Use DFDesigner's built-in media viewer, page comparison, saved choices and folder actions wherever they fit. For a custom board, start from the working examples in `reference/`. Reuse the shared interaction code unchanged and keep the board's content and layout separate. When something is missing, extend the smallest suitable shared helper instead of maintaining separate implementations in each board.

## Show a pass

- Name the pass folder with a lowercase, hyphenated slug of two to four words. The folder name supplies the sidebar title, and a leading number or ID becomes a tag: `06-crops` shows as Crops with the tag 06, `d06-crops` as Crops with the tag D6. If you call the pass something in chat, such as D6, P24 or V2, start the folder name with that ID. For an existing folder use `--title "D6 Crops"`.
- Keep viewable files at the top level. A single HTML board opens full size with the other items in a thumbnail strip. Multiple HTML boards or a media-only pass open in a grid. Use `pass.yaml` to set a pass title, item titles or order.
- Add `<meta name="dfd-min-width" content="N">` with the smallest width the board needs in pixels (an integer from 320 to 7680): the widest element that cannot wrap or shrink, plus the page's side padding, with no safety margin. Let rows of images and cards wrap so that number stays small; a board that reflows cleanly at any width can leave the tag out. Without it, the viewer estimates fit from clipped content.
- Before handing over an HTML board, run `dfd show <folder|file> --no-window` and inspect `<pass>/.dfd/snapshots/<file>.png`. The picture is written a few seconds after the command returns, so wait for a new one. It shows the first screen, without the outline on selected options.
- Run `dfd show <folder|file>` to show the pass in DFDesigner. A new viewer opens the requested pass or file. An existing selection stays open even in the background, where the taskbar button glows. The same pass refreshes in place. A different pass appears in the sidebar with a `New` or `Updated` stamp, so name it in your message. Use `--project NAME`, `--subject NAME`, or `--title NAME` to override an inferred label. `--no-window` registers the pass and captures HTML snapshots without opening the window.
- Use `dfd open` to open or focus the viewer and start or restart its server as needed. Use `dfd stop` to stop the server. When the owner needs to restart the viewer after code changes, point them to the DFDesigner Start menu shortcut, which runs `dfd open`.
- Use `dfd guide` when the owner asks for the guide or how DFD works. It opens the guide in their language. Its sample website is only practice, so don't ask for `picks` on it or act on them.

## Show a web page

- Use `dfd show <folder> --page` for the web page itself. Keep updating that one folder and use exactly one HTML file. Use the viewer's screen sizes for phone and tablet. Keep option boards and boards with screenshots under the ordinary `dfd show` command.
- Use `--tag D4b` when a revision needs a particular tag. Showing the same latest tag updates it. A new tag saves a new version with empty picks. Check the show reply for the saved tag and any content cut off at 390 px.
- The owner can mark a board as a page or switch it back. Their choice persists.

## Hand over finished files

Keep drafts in a pass. Put the finished files together in the folder where they will be used, with only those files in it. Run `dfd show <finished-folder>` on that folder directly. Large build folders, such as sets of icon frames, get a board instead.

If a board presents the finished files, set `files` in its `pass.yaml` to their folder (an absolute local path or a path relative to the pass) and run `dfd show` again. Use this only when the board presents those same files. **Open in Explorer** and **Copy folder path** in the header then point to the finished files.

An owner can use **Copy board** on an open HTML board to put a standalone HTML file or a full-board PNG on the clipboard, with that version, theme and its saved picks. Nothing is uploaded. Dropping an HTML file in DFDesigner adds it to Recent as a temporary page. When asked to work from a dropped page, run `dfd imports` to find its stored path and display name, copy it into the project, and show the copy as usual. The import disappears on its own when it falls out of Recent.

## Tell the owner where it is

`dfd show` prints a line such as `In the sidebar: Recipes › Card layout · D6`. Whenever you mention a pass in chat, use its name and tag exactly as that line gives them, for example **Card layout · D6**. Don't call it only "the board", "the results page" or a name the sidebar doesn't show. Give every pass you mention in the same reply its own name and tag, and keep a tag unique within its subject: a revision of D6 is D6b.

Across all projects, start every DFDesigner chat link with `DFD · ` inside the clickable label. For passes and individual items, follow it with the exact sidebar name and tag, as in `[DFD · Card layout · D6](URL)`. Use the prefix once and only for DFDesigner links. Keep sidebar titles, tags, URLs and ordinary file or web links unchanged. Replace `URL` with the complete address printed after `Open in DFDesigner:` by that pass’s successful `dfd show`, including with `--no-window`. Use the file’s own show link to open that item. For an already registered folder, `dfd link <id>` prints its link and current sidebar location without showing it again. Use the ID from show, never a tag, project name or local path. If no link is available, give the sidebar name and tag alone. If the server has stopped, open DFDesigner from Start before retrying the link.

### Give every choice in chat too

Whenever you present or revise a choice board, show it in DFDesigner **and** include the same choices in the chat message that hands it over. This includes purely visual choices, motion, and choices generated by scripts. A link, screenshot or question count alone leaves the owner guessing what they can type.

- Under the sidebar name and tag, repeat each question in board order. Give each option its own line with a directly usable ID (`Q1A`, `Q1B`), its label and the distinguishing detail. Keep any meaningful values and trade-offs. For image-only options describe the visible difference. Include free-text prompts under their question IDs.
- Check the list against the displayed choices, including added or changed options. Preserve the board's numbering and letters. For multiple boards qualify the IDs, e.g. `D6-Q1A`. Leave out nonselectable references. A results sheet with no questions needs no choices or picks.
- Accept typed IDs with upper- or lowercase letters. `Q1B` and `Q1b` answer the same question. A direct ID answers just that question without reading saved picks. Ask which board only when the target is ambiguous. End with how to use the board or answer in chat and what the reply does.

### When more than one board needs an answer

Plain `picks` is not accepted while more than one board is waiting: every reply names its board, as in `picks D6`. Say so before the owner starts choosing, in the message that hands the boards over. Count every board from this chat that still waits for an answer, including one from an earlier message and each HTML board in a pass that has several. A revision replaces the board it revises. End the message with:

- How many boards are waiting. Give each a heading with its name, tag and question count. Include the question and option lines underneath.
- Which to do first, if one affects the other. If the first answer could change the second board, show only the first and hold the second back.
- How to reply: `picks D6` for one board, or `picks D6 D7` for both. Say that plain `picks` won't work here. To change an answer in chat, name its board: `picks D7, Q2 warmer`, or `picks D6 D7, D7-Q2 warmer`.

For example:

> Two boards need your choices.
>
> [DFD · Card layout · D6](URL1) has one question. How should the cards fit?
> - `D6-Q1A` Grid — two cards per row for comparison.
> - `D6-Q1B` List — one wide card per row for reading.
>
> [DFD · Card colours · D7](URL2) has one question. Which accent should mark the selected card?
> - `D7-Q1A` Cyan — a cool blue-green outline.
> - `D7-Q1B` Amber — a warm gold outline.
>
> Either order works. Type the IDs directly or reply `picks D6`, `picks D7` or `picks D6 D7` to record the corresponding selections. Plain `picks` is ambiguous while both are open.

Give each board its own tag, or use its name in the reply if it has none. A pass's tag covers every board in it. When boards go out together, write the tag into each board's hint too: "reply **picks D6** in chat". If a board is only there to look at, say that it needs no answer. When a reply settles one board, name the ones still waiting. Once only one is left, plain `picks` works again. If a second board appears while the first is still open, send the whole list again.

## Image previews inside HTML boards

Use the native viewer for standalone images. For images inside an HTML board, copy `reference/image-preview.js` unchanged alongside the HTML and use [the preview example](reference/what-boards-can-do.md#image-previews). Have the generator refresh that file from this skill when rebuilding. Keep each pass self-contained. Use the helper's Copy image action for full-resolution images. The embedded viewer blocks download links.

Click a thumbnail to open the preview. A click on the enlarged image does nothing. Never add click-to-zoom or double-click-to-zoom. Use the wheel at the pointer, drag to pan, use Fit or actual pixels, browse with the arrows, and hold H to compare. Keep the current image visible until the next one decodes. Preserve framing across related images. Before handoff, test clicks at fit and while zoomed, rapid arrows, dragging and releasing, Escape, an outside click, and copying an original from a cropped preview. A drag or control click must leave the preview open.

## Board starters

DFDesigner sets `data-dfd-theme` on the HTML root before styles apply and updates it while the board is open. Keep the board dark by default for opening it outside DFDesigner. Apply the theme to the board's surroundings. The design preview keeps its own palette, and a light and dark design can show both versions or offer a switch.

```css
:root { --board-bg: #0b0e13; }
:root[data-dfd-theme="light"] {
  --board-bg: #f6f8fa;
}
body { background: var(--board-bg); }
```

Copy `reference/board-questions.html` when choices should run down the page. Copy `reference/board-preview.html` when a large preview should stay beside a side panel. Replace the neutral sample content, keep native buttons, and retain the short interaction hint. Write the board, the hint included, in the language you use with the owner, and set `lang` on the page to match. New boards do not label or badge the default option as recommended.

See [what boards can do](reference/what-boards-can-do.md) for examples.

**When motion is what the owner is judging,** such as an animation, a transition or a GIF, it has to play:

- Play it even when `prefers-reduced-motion` is set. Windows may have animation effects off, and the board would then sit still. Decoration around the design still follows the setting.
- Replay it from the start when its option is clicked. Clicking a chosen option again keeps it chosen, and the board receives every click. A loop with a short pause also works.
- Check that it really moves before showing it. A snapshot is one still picture, so open the board headless with reduced motion on and compare a few moments, including the last state.

## Read picks

Mark each board option with `data-q="Q1"` and `data-opt="a"`. Add `data-rec` to the default option. When the owner replies `picks`, run `dfd picks <folder|file>` and repeat every answer in the same form. The command loads the board headless and includes script-generated options. It prints final answers in board order, including `Q1: b`, `Q2: deny`, `Q3: { text: "…" }`, and `Q4: unanswered`. Ask about unanswered questions and denied questions that chat has left unresolved.

- **Chat comes first.** Text after `picks` overrides only the questions it names, e.g. `picks, Q2 warmer`. Direct IDs such as `Q1B Q2a` need no board interaction and answer only those questions. Match the original option letters case-insensitively.
- **With several boards waiting, plain `picks` is not an answer,** even with an override after it. Don't run `dfd picks`, take any choice, guess from the latest or open board, or start work. List the waiting boards and the exact replies (`picks D6`, `picks D7`, `picks D6 D7`), then stop. An override in that message still counts once the owner names the board. `picks D6` answers only D6: take nothing from the others, defaults included, and hold work that depends on them. For `picks D6 D7`, run `dfd picks` for each pass and repeat the answers under each board's name and tag. If an answer such as `Q2b` fits more than one board, ask which. Boards from other chats are never included.
- **The default counts as an answer.** A question the owner left alone takes the `data-rec` option, which the board shows selected. That is usually a conscious choice, so don't ask again. Never say that something was not clicked, that no clicks were found, or that an answer is a default, even when nothing was clicked. A question without a default or a choice is unanswered: ask.
- **`deny` leaves a question open** (the owner right-clicked it: none of the options). If neither chat nor typed text says what to do instead, ask before doing work that depends on it.
- **`picks` with extensive editing advice is not a go-ahead.** When the message also asks for changes the owner hasn't seen (something added, restyled or resized, or several comments), record the answers, make the changes in a revised pass, show it and stop, even if an earlier message said what `picks` would start. A short override of one answer still proceeds. If unsure which it is, revise and show.

Use the project name reported after `In the sidebar:`. A rename note supplies the current project name for later `dfd show --project` calls. An owner-named board keeps that name after later shows.

Options come first; text fields are rare. Use one only when the answer can't be listed, such as a name, a memory or a wording. Write `<textarea data-q="Q2" data-text></textarea>` (or `<input data-q="Q2" data-text>` for a few words) with a visible label, at most one per question. It needs no script or styling, and saves as the owner types. The viewer adds the look, so snapshots show a plain browser field. Don't add a button or a copy step.

In `selections.yaml` an answer is either an option (`Q1: b`) or, once text is typed, a map: `Q2: { text: … }` or `Q2: { option: b, text: … }`. Text alone is the answer. Text beside an option qualifies it, and beside `deny` says what to do instead. An empty text-only question is unanswered: leave it open and don't guess. The owner's chat reply overrides the file.

## `wip`: still deciding

`wip` anywhere in a message means the owner is still working on the board and has not decided. The rest of the message is suggestions along the way.

- Don't run `dfd picks`, take any choice or default as an answer, or start work that waits on the board. `wip` wins over `picks`, `Q1b` and any go-ahead for that board in the same message.
- If a suggestion changes the board, edit the same file in place, with no new pass or revision. For a web page, show it again with its current tag (`--tag D4b`), because leaving the tag out can save a new version. Keep every question, option, letter and default, and leave `selections.yaml` alone, so the owner's choices survive. Add, remove or re-letter an option only when the message asks for it. Check the snapshot and show it again.
- If nothing affects the board, leave it alone. Do any other work in the message as usual.
- The questions stay open until `picks` or an explicit answer.
- Never suggest `wip` or remind the owner that it exists, in chat or on a board.

## Set a project colour

Set a sidebar colour for a project's first pass or when the owner asks. Run `dfd project` to list colours, `dfd project <name> --color "#RRGGBB" [--ground <hex>] [--alias <folder>]...` to set one, and `dfd project <name> --clear` to remove the stored entry. A three-digit hex colour also works. Omitting `--ground` uses an automatic ground. Repeat `--alias` to replace the alias list with one or more folder names; without it, existing aliases are kept. Unless the owner names a colour, choose one of these or make up your own: `#FF7A59`, `#F2B544`, `#B8D94C`, `#4FC98A`, `#43B6C3`, `#4C9BFF`, `#8B8CFF`, `#C07BF0`, `#E3A1B8`, `#E05561`, `#B99A7A`. Compare it with the listing first: it must be easy to tell apart from every colour already in use. `dfd show` lists the ones still free for a project without a colour, and `dfd project` warns when a colour is nearly the same as another project's; then choose again. Aliases group matching art folders and stray folders under the project.

Set a project icon with `dfd project <Name> --icon "C:/path/to/icon.png"`. Use `dfd project <Name> --no-icon` to remove the icon. When no icon is set, the sidebar shows the project's initial in a tile.

The viewer never edits pass files. Its only writes in a pass folder are `selections.yaml` and the HTML snapshots.
