# DFDesigner

<img src="assets/icon/dfdesigner-256.svg" alt="DFDesigner icon" width="72">

**English** · [简体中文](README.zh-CN.md)

**DFDesigner, DFD (or `dfd`) for short, is a Windows viewer for the designs your coding agent makes.** Your agent shows you options, you click the ones you like, and it reads your choices.

![DFDesigner showing two design questions, with one option selected in each](assets/readme/viewer.png)

1. Ask your agent for something visual, such as "Show me three card layouts in DFD."
2. If a board is already open, choose the new design in Recent. Click to choose an option, or right-click to reject them all.
3. Reply `picks` in chat. Your agent reads your choices and carries on.

**Clicking doesn't send anything.** Your choices are saved, but your agent only acts when you reply in chat. You can answer in three ways:

- **Click, then reply `picks`.**
- **Just type it:** `Q1b Q2a`, or in your own words.
- **Do both:** `picks, but make Q2 darker`. If the two disagree, what you typed counts.

It also shows images, GIFs and videos, and keeps every round grouped by project so you can go back to it.

## Install with your agent

Send this to a coding agent on your computer, such as Codex or Claude Code:

> Install DFD from https://github.com/DysonFabienSun/dfdesigner and walk me through it.

You can write DFD (or `dfd`) wherever you mean DFDesigner.

Prefer a zip, or don't have Git? Download it from the [latest release](https://github.com/DysonFabienSun/dfdesigner/releases/latest), extract it, open the folder in your agent and say "Install DFD and walk me through it."

Your agent asks a few questions, such as which language you want and where to keep your data, checks your computer and opens the viewer. It finishes with a short guide you can try things out in. It asks before it adds the skill, a shortcut or a global command.

**You need** Windows 11, [Node.js 24](https://nodejs.org), PowerShell 7, the WebView2 Runtime and Microsoft Edge. Windows 11 normally includes the last two, and your agent checks them all.

## Update

Send your agent the same sentence as for installing. It finds the DFD you already have and offers to update it. If you downloaded the new zip yourself, say where it is:

> I downloaded the new DFD zip to `C:\path\to\zip`. Update my DFD with it.

Your designs, choices and settings carry over. If you changed DFD itself, your agent tries to keep those changes, and asks you if they clash with the new version. A cloned copy updates in place. A new zip runs from its own folder, so keep that folder somewhere permanent. You can delete the old one afterwards. If your agent can't find your current DFD, tell it which folder it's in.

## What it does on your computer

- It runs locally and accepts connections only from your own computer (`127.0.0.1`, ports 47800 and 47801).
- It never changes your designs. In a design folder it only writes your choices (`selections.yaml`) and preview images (`.dfd/snapshots/`).
- Its own data stays in `%LOCALAPPDATA%\DFDesigner`, unless you choose another folder.
- HTML boards are web pages and can run scripts, so only open ones you trust.

## What to say in chat

| Say | What happens |
|---|---|
| "Show me three card layouts in DFD" | Your agent makes a board and opens it |
| "Show this folder in DFD" | Opens designs, images or videos you already have |
| `picks` | Your agent reads your choices and carries on |
| `picks, but make Q2 darker` | The same, with a change. What you say in chat comes first |
| `picks D6` | Reads only board D6. When several boards are waiting, name the ones you mean, such as `picks D6 D7`. Plain `picks` isn't accepted then |
| `Q1b Q2a` | Answers by letter, without clicking |
| `wip, make the cards wider` | You're still deciding. Your agent changes the board, keeps your choices and doesn't act on them yet |
| "Open DFD" | Brings the window back |
| "Open the DFD guide" | Opens the short guide |

Click a linked board name in Orca to bring DFDesigner forward on that board or file, even after closing its window. The link works on this computer and opens the current contents. If the browser shows **Open in DFDesigner**, click it. If the browser can’t connect, open DFDesigner from the Start menu and try the link again.

## Commands

Your agent normally runs these. Run them from the DFDesigner folder.

| Command | What it does |
|---|---|
| `node bin/dfd.mjs show "C:\path\to\folder"` | Show a folder, or one file in it |
| `node bin/dfd.mjs show "C:\path\to\folder" --page` | Show a website and save its version |
| `node bin/dfd.mjs link <id>` | Print a registered folder’s link without showing it again |
| `node bin/dfd.mjs open` | Open the viewer, and restart it after an update |
| `node bin/dfd.mjs picks "C:\path\to\folder"` | Print final board answers |
| `node bin/dfd.mjs stop` | Stop the background server |
| `node bin/dfd.mjs project` | List project colours and icons |
| `node bin/dfd.mjs guide` | Open the guide |
| `node bin/dfd.mjs language zh-CN` | Set the language: `en`, `zh-CN` or `system` |

Run `npm link` once if you want to type `dfd` instead of `node bin/dfd.mjs`.

`dfd show` prints just the pass ID on standard output. The sidebar name and link appear on standard error, including with `--no-window`. Show a file to get its exact link. If an older server can’t supply links, run `dfd open` and retry.

## Make a board

A folder of designs is called a **pass**. Put an HTML page, images, GIFs or videos in it, then show it. To ask for choices, copy a starter from `skills/dfdesigner/reference/`:

- `board-questions.html` puts questions down the page.
- `board-preview.html` has one large preview that changes with each option.

Each option is a button with a question and a letter. `data-rec` marks the one that starts selected:

```html
<button data-q="Q1" data-opt="a">Stack</button>
<button data-q="Q1" data-opt="b" data-rec>Columns</button>
```

Choices are saved beside the board in `selections.yaml`. A question you leave alone keeps the option that started selected, and anything you say in chat comes first.

An optional `pass.yaml` sets the title and order, and can point the header at a separate folder of finished files:

```yaml
title: Layout studies
files: ../finished
items:
  - file: board.html
    title: Composition
  - file: palette.png
```

Use **Open in Explorer** or **Copy folder path** in either header mode. Both use the `files` folder when set and the pass folder otherwise. The [skill](skills/dfdesigner/SKILL.md) teaches your agent how to hand over finished files. [SPEC.md](SPEC.md) describes the full behaviour.

**Copy board** puts an HTML board on your clipboard, ready to paste with Ctrl+V in a chat, email or folder. Nothing is uploaded. Choose **HTML file** for one interactive file that opens in any browser, **PNG** for a picture of the whole board, or **PDF** for pages with real text and links, which suits AI chats. All keep the open version, theme, saved picks and choices the board remembers, such as its language. DFDesigner also keeps the file, and **Show in Explorer** finds it.

Drop an HTML file onto the window to put it at the top of **Recent** as a temporary page. Click the card to open it. Right-click it to find the file or remove the entry.

## Review a web page

Show the page from the same folder as it changes. The folder needs one HTML file. Use `--page` on the first show, or right-click the board and select **Treat as a page**.

The bar above the page switches between Fill, Phone, Tablet, Laptop and 16:9. At a fixed size, a thin frame marks the edges of the page. Rotate swaps the width and height. Under **Version**, step through changes with the arrows or `[` and `]`. **To latest** jumps straight to the live page. **Compare with latest** opens a slider between the two versions. Older versions show their saved picks and are read-only.

The gear opens **Board tools**, where you can hide the screen sizes or version controls. New versions still save while the controls are hidden.

Updates to an open board or page keep your scroll position and viewer controls in place.

## Settings

The gear beside the app title opens Settings. Choose System, English or 简体中文 for language, and System, Dark or Light for theme. Dark is the initial theme. The title bar adopts a changed theme when the window is next opened.

A new board appears in Recent without switching away from the board you have open, even when DFD is in the background. Updates to the open board appear in place. Search above Recent by board number, project, subject, title, badge or age. Combine terms such as `D14 header` to narrow the list. Results include dismissed boards and folded projects. Press Escape to clear the search.

Recent holds up to 20 boards. Settings or its bottom handle chooses how many cards fit at once, from 1 to 20. Star a board in All boards or use the pin in Recent to keep it at the top, outside the 20. A soft project tint covers the whole pinned card. A silver pin sits below the project icon. The open board has a bolder title and a silver frame that turns white on a pinned card. Right-click a board and choose **Mark as unread** to come back to it later. An older board returns to Recent. Click **×** on an unpinned card to dismiss it from Recent. **Ctrl+W** does the same for the open board. Dismissing the open card selects the card below it. If the open card was last, the card above opens, even if pinned. If Recent is empty, choose a board from the sidebar. Dismissed boards and their badges stay in All boards and search. **Dismiss read** clears unmarked cards and keeps pins, the open card and all badges. Empty slots stay reserved. Find a dismissed board in All boards or mark it unread to bring it back. The panel line changes the sidebar width. Double-click either handle to reset it, or use the arrow keys while focused.

All boards shows every available board, including previously hidden ones. Feed lists them by date, newest first. In Project, expand a project to see all its boards. Search also finds missing or empty folders. Right-click a board to mark it as unread, star it, open its folder or rename it. Right-click a project to rename it or choose a colour. Renaming to an existing project joins them. Board names and project names stay saved, and files keep their paths.

The defaults work without any settings. To change them, copy `config.local.example.json` to `config.local.json` and keep only what you need:

| Key | Sets |
|---|---|
| `dataDir` | Where DFDesigner keeps its data |
| `dfshell` | Path to the DFShell program |
| `browser` | Path to the Chromium browser used for preview images and outside links |
| `roots` | Your project folders, used for grouping in the sidebar |
| `port` | Port for the viewer, normally 47800. Boards use the next one up |

`DFD_DATA_DIR`, `DFD_DFSHELL_PATH`, `DFD_BROWSER_PATH` and `DFD_PORT` override the file. Run `stop` before a change and `open` after it.

To run a second copy, give it its own `port` and `dataDir`.

## Works well together

DFDesigner works on its own. [DFDesign](https://github.com/DysonFabienSun/dfdesign) is a set of skills that give your agent a steady way to work: it plans before it builds and checks the work afterwards. With both, you choose a design here, and your agent turns that choice into a plan. DFDesign adds its own replies for plans and reviews, such as `ok`, `go` and `accept`.

## For agents

When the user asks you to install or update DFD (or `dfd`), first check whether they already have it. The start of the [setup wizard](https://github.com/DysonFabienSun/dfdesigner/blob/main/release/ADAPT.md) says how. If they do, ask whether to update it or keep both. A clone is updated in its own folder, without steps 1 and 2.

1. Ask where to keep it. Suggest a permanent folder, not Downloads or a temporary one.
2. Run `git clone --depth 1 https://github.com/DysonFabienSun/dfdesigner.git "<folder>"`. Everything it needs is included. Without Git, extract the zip from the [latest release](https://github.com/DysonFabienSun/dfdesigner/releases/latest) there instead.
3. Read `release/ADAPT.md` in the clone, or `ADAPT.md` in the extracted zip, and run its setup wizard with the user, in their language.

## Licence

DFDesigner is [MIT](LICENSE). The bundled DFShell is MIT or Apache-2.0, with its source and licences in `dfshell/`.
