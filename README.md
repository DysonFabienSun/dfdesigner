# DFDesigner

<img src="assets/icon/dfdesigner-256.svg" alt="DFDesigner icon" width="72" align="right">

**English** · [简体中文](README.zh-CN.md)

DFDesigner (DFD) is a local Windows viewer for designs from your coding agent. Choose a layout on an interactive board, then reply `picks` in chat. Your agent reads your choices and continues. DFD also shows images, GIFs, videos and web pages.

## Install or update

Send this to your coding agent on Windows 11.

> Install DFD from https://github.com/DysonFabienSun/dfdesigner and walk me through it.

Your agent checks for [Node.js 24](https://nodejs.org), PowerShell 7, the WebView2 Runtime and Microsoft Edge. If it finds an existing DFD installation, it offers to update it and keep your boards, choices and settings.

**Without Git**, extract the [latest ZIP](https://github.com/DysonFabienSun/dfdesigner/releases/latest) to a permanent folder. Open that folder in your agent and ask it to install or update DFD.

## Review your first board

1. Ask your agent, “Show me three card layouts in DFD.”
2. Open the board from **Recent** or its link in Orca. Click the layout you like, or right-click any option to reject them all.
3. Reply `picks` when ready. If several boards are waiting, include their numbers, such as `picks D6 D7`.

Clicks save your choices locally. **Your agent waits for your reply.** You can also type `Q1B Q2A` or add a change like `picks, but make Q2 darker`. Your message takes priority.

![Two design questions with one option selected in each](assets/readme/viewer.png)

Ask your agent to **open the DFD guide** for help with search, screen sizes, version comparisons and sharing boards as HTML, PNG or PDF.

On boards with the shared image preview, use the wheel to zoom, drag to pan and hold H to compare. **Copy image** copies the full picture.

## Local files

DFD listens only on `127.0.0.1` (ports 47800 and 47801 by default). The default data folder is `%LOCALAPPDATA%\DFDesigner`. In design folders it writes only `selections.yaml` and previews under `.dfd/snapshots/`. HTML boards can run scripts, so open only boards you trust.

<details>
<summary>PowerShell commands and configuration</summary>

Run commands from the DFDesigner folder. If you enabled the global `dfd` command, use it in place of `node bin/dfd.mjs`.

| Task | Command |
|---|---|
| Open the viewer | `node bin/dfd.mjs open` |
| Open the guide | `node bin/dfd.mjs guide` |
| Show a board | `node bin/dfd.mjs show "C:\Designs\cards"` |
| Save a web page version | `node bin/dfd.mjs show "C:\Designs\website" --page` |
| Get a link using the ID from `show` | `node bin/dfd.mjs link <id>` |
| Read choices | `node bin/dfd.mjs picks "C:\Designs\cards"` |

To change paths or ports, run `node bin/dfd.mjs stop`, edit `config.local.json` using the [example](config.local.example.json), then run `node bin/dfd.mjs open`. Include only the keys you need.

</details>

## For agents

1. Check for an existing installation using the [setup wizard](https://github.com/DysonFabienSun/dfdesigner/blob/main/release/ADAPT.md). If found, ask whether to update it or keep both. Update a clone in place.
2. For a new copy, agree on a permanent folder. Run `git clone --depth 1 https://github.com/DysonFabienSun/dfdesigner.git "<folder>"` or extract the latest ZIP there.
3. Follow `release/ADAPT.md` in a clone or `ADAPT.md` in the ZIP. Run the wizard in the user’s language.

[Agent skill](skills/dfdesigner/SKILL.md) · [Board examples](skills/dfdesigner/reference/what-boards-can-do.md) · [Specification](SPEC.md) · [Optional DFDesign skills](https://github.com/DysonFabienSun/dfdesign)

## Licence

DFDesigner is [MIT](LICENSE). [DFShell](dfshell/) is available under MIT or Apache-2.0.
