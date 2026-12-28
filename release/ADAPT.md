# Start here · DFDesigner

Keep this folder somewhere permanent, open it in your coding agent and say:

> Install DFD and walk me through it.

DFDesigner, DFD (or `dfd`) for short, opens HTML boards, images, GIFs and videos in a native Windows viewer. Choose options on a board and reply `picks` so your agent can read `selections.yaml`. Your chat reply wins. This is an MIT-licensed source release you can edit. The included DFShell host is MIT or Apache-2.0.

## Agent setup wizard

Run this when the user asks to install or set up DFD (or `dfd`). They don't need to know this file exists, so ask the questions in plain words. Run it once and reuse choices already given. This file is `release/ADAPT.md` in a clone and `ADAPT.md` in a zip. Run every command from the DFDesigner folder, the one that holds `package.json`. Before making changes, confirm that folder will stay in place and collect the remaining choices together.

First look for a DFDesigner that is already here, without changing it: `Invoke-RestMethod http://127.0.0.1:47800/api/health` gives the `root` of a running one, and the skill folders in the table below or the Start menu link may point to another. A copy can use a different port, set in the `config.local.json` of its folder, and a repository can have its own skill link, so check there too once the user names a folder or repository. There can be more than one copy: change only the one the user means. If you find one, follow "If DFDesigner is already installed" before the questions.

1. **Which language should DFDesigner use?** Offer English, 简体中文, or the same as Windows, which is the default. Hold this conversation in the user's own language. Once the viewer has started, run `node .\bin\dfd.mjs language en`, `zh-CN` or `system`. If the user has no preference, skip it, because `system` is already set. The gear beside the app title opens Settings, where the user can change it later.
2. **Which agent and where?** Offer Codex or Claude Code, then one or more named repositories, all projects for this Windows user, or viewer only. Recommend one repository for a first try. Ask for missing repository paths. Explain that scope controls skill discovery. The viewer and its history are shared across projects.
3. **Where should DFDesigner keep its data?** This holds its list of designs, saved web page versions, copied boards, settings and browser profile. The default is `%LOCALAPPDATA%\DFDesigner` on the Windows user's drive. If the user wants another folder, write it to `config.local.json` in this folder as `{ "dataDir": "D:/path/to/DFDesigner-data" }` before the first start.
4. **Add DFDesigner to Start → Programs → DFSuite?** Default to no. Create it only on explicit request.
5. **Enable the short `dfd` command globally?** Optional, default no. Neither the skill nor the shortcut needs it.

### If DFDesigner is already installed

Tell the user which folder it runs from, and ask whether to **update it** (recommended) or **keep both**.

- **Update a clone:** If the folder it runs from has a `.git` folder, update it there. Run `git fetch --tags origin`, then `git status --short` and `git log --oneline origin/main..HEAD`. If either prints anything, the user changed this copy: follow "Keep the user's changes" below instead of the rest of this item. Otherwise run `node .\bin\dfd.mjs stop` and ask the user to close the DFDesigner window, because Windows can't replace a program that is open. `Get-Process dfshell -ErrorAction Ignore | Where-Object Path -like "$PWD\*"` must print nothing before you go on. Then run `git pull --ff-only`, `npm ci`, the tests below and `open`. Skills, shortcuts and settings already point to this folder, so leave them alone. If the pull stops at `unable to unlink old 'dfshell/dfshell.exe'`, the window was still open and the update is half done: close it and, only if `git status` was clean before, run `git reset --hard '@{u}'`. If you made a new clone for this, offer to delete it.
- **Update a zip copy:** First compare the old folder with the zip of the version it holds, as "Keep the user's changes" says. If the user changed nothing, copy the old folder's `config.local.json`, if it has one, into this folder. The list of designs and settings are in the data folder, so they carry over. Run `node .\bin\dfd.mjs stop` from the old folder, ask the user to close the DFDesigner window, point at this folder only the skill links and Start menu shortcut that led to the old folder, replace a skill that was copied from it, and keep the language, agent and scope as they were. Tell the user what you kept, that there is no new shortcut or global command unless they ask, and that the language follows Windows if it was never set. Do this after `npm ci` and the tests below pass here, then run `open`. Leave the old folder for the user to delete.
- **Keep both:** Give this copy its own port and data folder in `config.local.json` before the first start, for example `{ "port": 47810, "dataDir": "D:/path/to/second-data" }`. Boards use the next port up. Check that both ports are free, and never share the first copy's data folder. Skip question 5: a global `dfd` from this copy would take over the first copy's skill. If the user already has a `dfdesigner` skill for all projects, it can win over one in a single repository, so install this copy's skill as a renamed copy, for example `dfdesigner-second`. In its `SKILL.md`, change `name`, start the `description` with the name the user will say for this copy, such as "DFD second" (no colon, which would break the header), replace the sentences about how to run `dfd` with: every `dfd` below means `node "<this folder>\bin\dfd.mjs"`, and change any mention of the Start menu shortcut, which opens the first copy. The renamed skill holds a path that only works on this computer, so keep it out of commits. Tell the user to use that name, because "Open DFD" and "Open the DFD guide" can still reach the first copy. Give a second Start menu shortcut its own `-Path`.

#### Keep the user's changes

Tell the user in a sentence or two what they changed, and that you'll try to keep it. Work beside their copy, which stays usable until the new one is ready. `<new>` is the newest release. If Git has no name and email set, put `-c user.name=local -c user.email=local@localhost` after `git` in every `commit` and `merge`.

1. **Combine a clone.** Look at the list from `git status` first and leave out secrets and large files. Skip the first line if this copy is already on `my-changes`, and the next two if nothing is uncommitted.

   ```powershell
   git switch -c my-changes
   git add -A
   git commit -m "My changes"
   git worktree add -b update-<new> "../DFDesigner update" my-changes
   git -C "../DFDesigner update" merge v<new> -m "Update to <new>"
   ```

   **Combine a zip copy.** `RELEASE.txt` names its version. Download that version's zip from the [releases](https://github.com/DysonFabienSun/dfdesigner/releases) and compare: `git diff --no-index --stat "<that release>" "<old folder>"`, ignoring `node_modules` and `config.local.json`. If there are changes, make a temporary repository (`git init`, `git config core.autocrlf input`). Commit the old release and create the branch `new`. On a second branch `mine`, replace the files with the user's folder and commit. On `new`, replace them with the new release and commit. Then merge `new` into `mine`. Leave out `node_modules` and `config.local.json`.
2. **Resolve conflicts one by one.** Find out what the user wanted, start from the new version's code and put their change back in. If the new version already does it, drop the change and say so. Never settle a conflict by taking one side of a whole file without looking.
3. **Check the combined folder** with `npm ci` and `node --test tests/index.js`. Don't run `open` there: it would use the same port as the user's copy.
4. **Switch over.** Say what stays, what the new version replaced and what you rewrote. After a yes, stop DFDesigner and close its window as described above. For a clone, run `git merge --ff-only update-<new>` in the user's folder, `npm ci` and `open`, then `git worktree remove --force "../DFDesigner update"` and `git branch -d update-<new>`. If it doesn't work, `git reset --keep ORIG_HEAD` and `npm ci` bring the old version back. For a zip copy, put the combined files in a new permanent folder and continue with "Update a zip copy".

**If it doesn't work out,** because the new version rebuilt the part they changed or the tests still fail after one focused fix, don't keep patching. Remove the combined folder (for a clone, `git worktree remove --force "../DFDesigner update"` and `git branch -D update-<new>`). Say plainly what clashes and offer:

- **Use the GitHub version** (recommended, less work). Their changes stay on the branch `my-changes` or in the old folder. For a clone, close DFDesigner, then run `git switch -C main --track origin/main`, `npm ci` and `open`.
- **Keep their version and stop updating.** Nothing changes, and fixes don't arrive either. If DFCourier is installed, run `dfc updates off DFDesigner --folder "<folder>"` so it stops offering them.

With either choice, a `dfdesigner` skill for all projects can win over one in a single repository. If they lead to different copies, tell the user which one "show this in DFD" is likely to reach.

If another program uses 47800 or 47801, set `port` the same way.

### Check the viewer

Work from the DFDesigner folder in PowerShell 7 on Windows 11. Check Node.js 24, npm, Microsoft Edge and the WebView2 Runtime. This prints the WebView2 version, or nothing if it is missing:

```powershell
"HKLM:\SOFTWARE\WOW6432Node", "HKCU:\Software" | ForEach-Object { Get-ItemPropertyValue "$_\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" -Name pv -ErrorAction Ignore }
```

If Edge is missing or elsewhere, set `browser` in `config.local.json` to a Chromium browser. Without one, HTML snapshots and external links fail. Check for overrides (`DFD_*` environment variables) before opening anything.

The window comes from DFShell, a small program in `dfshell/`. The tests below compare it with `dfshell/SHA256.txt`. Stop on a mismatch. Its source is included in `dfshell/source` for rebuilding with `cargo build --release --locked`.

Run each command separately and resolve failures before proceeding.

```powershell
npm ci
node --test tests/index.js
node .\bin\dfd.mjs open
```

Check that the window opens and that `/api/health` on this copy's port (47800 unless changed) reports this folder's `src` as its `root`. The guide at the end checks snapshots: a few seconds after it opens, look at `guide/<language>/.dfd/snapshots/guide.html.png`, which shows its first screen.

### Apply only the selected integrations

| Agent | Inside each selected repository | Current user, all projects |
|---|---|---|
| Codex | `.agents/skills/dfdesigner` | `$HOME/.agents/skills/dfdesigner` |
| Claude Code | `.claude/skills/dfdesigner` | `$HOME/.claude/skills/dfdesigner` |

Respect custom skill directories. Check for existing skills or links first. Reuse matching installations and ask before replacing anything. For each chosen destination set `$destination` to its absolute path. Skip this block for viewer only.

```powershell
$source = (Resolve-Path .\skills\dfdesigner).Path
New-Item -ItemType Directory -Force (Split-Path $destination) | Out-Null
New-Item -ItemType Junction -Path $destination -Target $source
Get-Content (Join-Path $destination SKILL.md) -Head 4
```

Keep machine-specific junctions out of commits. Resolve the junction target before following the skill’s relative CLI path. Reload the agent and check discovery in the selected scope. If a client cannot follow junctions, copy the skill and replace its relative CLI reference with the absolute path to this installation.

- **Start menu, if requested** — Run `pwsh -File scripts/install-shortcut.ps1` after checking for a conflicting link. Inspect `$env:APPDATA\Microsoft\Windows\Start Menu\Programs\DFSuite\DFDesigner.lnk` and test that it opens or focuses the viewer. It runs the equivalent of `dfd open` with the bundled icon and window ID `DFS.DFDesigner`. Use `-Path` for a custom location. A copy on another port gets its own window ID.
- **Global command, if requested** — Check `Get-Command dfd -All -ErrorAction SilentlyContinue` for conflicts. Run `npm link` and confirm the command points here. Otherwise use Node with the absolute path to `bin/dfd.mjs`.

### Finish with the guide

Report what worked, paths created, skipped options and any checks still pending. Then always open the guide, which explains the features and lets the user try them:

```powershell
node .\bin\dfd.mjs guide
```

It opens in the language chosen in question 1. Add `en` or `zh-CN` if the user has been talking to you in the other one. If the viewer was already showing something, the guide doesn't replace it: it appears in the sidebar marked New, so ask the user to click **Getting started** (入门指南). Otherwise tell them it is open. Its sample website is there to click on. Say plainly that clicking on a board only saves a choice: nothing reaches you until they reply in chat, with `picks`, a typed answer such as `Q1b`, or both. The sample is only practice, so don't ask them to reply `picks` or act on its `selections.yaml`. They can say "Open the DFD guide" at any time, with this copy's own name if there are two.

If the user plans larger changes with their agent, mention [DFDesign](https://github.com/DysonFabienSun/dfdesign) once: a separate set of skills for planning and checking work, which can use the choices made here. DFDesigner works without it. Don't install it unless they ask. Setup ends here.

`node .\bin\dfd.mjs stop` from this folder stops the server. To undo the setup, remove only the junctions created here (leave their targets intact), delete the created shortcut and run `npm unlink -g dfdesigner` only if linked here. Keep user data.

## Optional adaptations

| File | What to customize |
|---|---|
| `config.local.json` | Copy `config.local.example.json` and keep only the keys you need: `dataDir`, `dfshell`, `browser`, `port` and grouping `roots`. Data defaults to LocalAppData under DFDesigner. `DFD_*` environment variables take precedence. Run `dfd stop` before a change and `dfd open` after it. |
| `src/infer.mjs` | Project naming, GP research, art library, Claude scratchpad and Orca chat rules. Update synthetic tests if changing these. |
| `src/ui/i18n.js` | All interface text, one table per language. Add a language to every table and to `languageSettings` in `src/state.mjs`. |
| `src/ui/names.js`, `src/ui/tokens.css` | Built-in app spelling and colours. Add your own with `dfd project`. |
| `src/activate-window.ps1` | Optional Orca sound with a system fallback. |
| `src/external.mjs` | Opens website links with the browser used for snapshots. |

## Icons

The app icon in `assets/icon/` (ICO plus PNG and SVG sizes) is included, and both the window and the shortcut use it. Projects in the sidebar have no icons until you add them. Each one shows its initial in a coloured tile. To give a project an icon, run `dfd project <name> --icon <absolute path to a PNG up to 1 MB>`. The viewer copies the PNG into its data folder.

## Rules the code keeps

Keep these if you extend it:

- The viewer only reads pass folders. Its only writes there are `selections.yaml` and `.dfd/snapshots/*.png`.
- Starred, hidden and folded state lives in the data folder, never in pass folders.
- It never runs git.
- It binds to `127.0.0.1` only.
- No UI framework and no build step.
