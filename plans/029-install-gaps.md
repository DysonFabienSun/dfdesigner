# P29 — Install gaps (1.3.1)

Status: done
Base: 75f57b9
Created: 2026-12-25 · Approved: 2026-12-25

> The owner approved fixing the four gaps found by a fresh agent installing 1.3.0 from the public link. Implemented by the planner.

## Decisions
- D1 The wizard asks where to keep data and writes `dataDir` before the first start.
- D2 `package.json` carries the release version. A test compares it with `release/release.json`.
- D3 One `port` key in `config.local.json`. Boards use the next port up, and the window ID follows the port, so a second copy needs no environment variables.
- D4 The wizard looks for an existing copy first and offers to update it or keep both. The CLI still warns and uses a running copy from another folder, which worktrees rely on. The warning now names the setting.
- D5 The guide replaces the separate sample as the last viewer check.

## Execution notes
- `node --test tests/index.js` → 67 of 67 pass, in the repository, in the extracted zip, and in a copy with its own `port` and `dataDir`.
- Extracted zip beside the owner's running viewer, with only `config.local.json` set: opened its own window on 47850 and 47851, kept its data in the chosen folder, opened the guide, and wrote a shortcut with the ID `DFS.DFDesigner.Port47850`. The owner's server was unchanged.
- The first try hit a port used by another program, so that error now names the `port` setting too.
- Not tested: an agent following the new update and keep-both steps, and which skill wins when two share a name.

Accepted by the owner, 2026-12-25.
