# Adapting DFDesigner

This file is for you and your coding agent (Codex, Claude Code or similar). Hand the agent this folder and this file first.

DFDesigner was built by one person for their own machine and workflow. This zip is a fixed snapshot, not a maintained product: there is no repository to pull updates from and no settings layer. Instead of configuring it, have your agent edit the code to suit you. The code is small, plain JavaScript with no framework and no build step, so that is quick. DFDesigner is MIT-licensed (`LICENSE`), and DFShell is MIT or Apache-2.0, so you may change and pass on both.

## What it is

A local viewer for design passes. Agents write an HTML board, images, GIFs or video into a folder and run `dfd show <folder>`. The folder opens in a native window with a sidebar of recent passes grouped by project. HTML boards can offer choices (`data-q`, `data-opt`, `data-rec`). Clicking one saves it to `selections.yaml` next to the board, and the agent reads that file when you reply `picks`. Everything is a command-line interface, so an agent can drive the whole thing. The behaviour is specified in `SPEC.md`, and `README.md` describes the original setup.

- Windows 11 only: PowerShell 7, Node.js 24, the WebView2 Evergreen Runtime (preinstalled on Windows 11).
- The window comes from DFShell, a small native host included in `dfshell/` (the exe and its Rust source).
- The server binds to `127.0.0.1:47800`, and boards are served from `127.0.0.1:47801`.

## Personal places to change

These are the places where the original author's machine is built in. Everything else is generic.

| Where | What it holds | Suggested change |
|---|---|---|
| `src/config.mjs` `DATA_DIR` | App data folder on the author's D: drive | A folder of your choice (overridable with `DFD_DATA_DIR`) |
| `src/config.mjs` `defaultRoots` | The author's projects folder, research folder (`gp`) and art library (`art`) | Your projects folder. Remove `gp` and `art` along with their branches in `src/infer.mjs` unless you want something similar |
| `src/infer.mjs` | Grouping rules: project folders named `YYYY-M-D, Project, <name> mk1`, the `GP` and art-library branches, Claude scratchpad and Orca chat folders | Match your own folder naming. Outside known roots, the folder's grandparent names the project, which is a good default |
| `src/ui/names.js` `APPS` | The author's app names, used for spelling and colours | Empty it or list your own projects. `dfd project <name> --color <hex>` also sets colours without code changes |
| `src/ui/tokens.css` | Built-in app colours, keyed by those app names | Leave as is or trim along with `APPS` |
| `src/dfshell.mjs` `defaultHost` | The author's pinned DFShell path | Point it at `../dfshell/dfshell.exe` in this folder, or set `DFD_DFSHELL_PATH` |
| `src/ego.mjs` `EGO` | Ego Lite, a Chromium browser used for headless snapshots and for opening external links from boards | Any Chromium browser works. Edge is on every Windows 11 machine: `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`. To open links in your default browser instead, change `src/external.mjs` |
| `src/activate-window.ps1` (notification sound) | Uses Orca's sound if installed, otherwise a system sound | Fine as is |
| `src/shell-identity.ps1`, `scripts/install-shortcut.ps1` | Windows app ID `DFS.DFDesigner` and Start menu folder `DFSuite` | Keep, or rename both to your own |
| `skills/dfdesigner/SKILL.md` | The agent skill, with one example path into the author's art library | Replace the path with your own icon PNGs |
| `tests/` | Synthetic fixtures for the author's grouping rules | Update them when you change `src/infer.mjs` or `APPS` |

If Ego (or your replacement browser) is missing, `dfd show` still works. Only the PNG snapshots of HTML boards fail, and the failure is logged in `server.log` in the data folder.

## Set it up

Ask your agent to do these steps and adjust them as needed.

1. Install dependencies: `npm ci` (one package, `yaml`).
2. Make the changes above, at least `DATA_DIR`, the DFShell path and the browser path.
3. DFShell: check `dfshell/dfshell.exe` against `dfshell/SHA256.txt`, or build it yourself from `dfshell/source/` (`cargo build --release --locked`) and point `src/dfshell.mjs` at your build. If you already have the same or a newer DFShell from another DFS zip (compare the SHA-256 in `RELEASE.txt`), you can point this app at that one instead.
4. Run the tests: `node --test tests/index.js`.
5. Put `dfd` on your PATH: run `npm link` in this folder.
6. Try it: `dfd show <some folder with a PNG or an HTML file>`. A window should open.
7. Recommended: add a Start menu shortcut so DFDesigner opens like any other app, with its icon and its own taskbar button. Run `pwsh scripts/install-shortcut.ps1`. It creates `Start Menu/Programs/DFSuite/DFDesigner.lnk`, which runs `dfd open` with the icon from `assets/icon/dfdesigner.ico` and the app ID the window uses, so the taskbar groups them. Pass `-Path` to choose another location. Rename the folder and ID first if you changed them.
8. Install the agent skill: link `skills/dfdesigner` into your agent's skills folder, for example `New-Item -ItemType Junction -Path "$HOME/.claude/skills/dfdesigner" -Target "<this folder>/skills/dfdesigner"`.

## Icons

The app icon in `assets/icon/` (ICO plus PNG and SVG sizes) is included, and both the window and the shortcut use it. Projects in the sidebar have no icons until you add them. Each one shows its initial in a coloured tile. To give a project an icon, run `dfd project <name> --icon <absolute path to a PNG up to 1 MB>`. The viewer copies the PNG into its data folder.

## Rules the code keeps

Keep these if you extend it:

- The viewer only reads pass folders. Its only writes there are `selections.yaml` and `.dfd/snapshots/*.png`.
- Starred, hidden and folded state lives in the data folder, never in pass folders.
- It never runs git.
- It binds to `127.0.0.1` only.
- No UI framework and no build step.
