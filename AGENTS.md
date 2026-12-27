# DFDesigner agent instructions

Local viewer for design passes (HTML, PNG, GIF, video) that agents send with `dfd show`. It is a Node localhost server with a plain HTML/JS UI, shown in a native DFShell window. v1 only shows things; the owner's chat reply is always the authority. Product behavior: `SPEC.md`.

**Installing DFD (or `dfd`, short for DFDesigner) for someone, not working on its code:** follow "For agents" in `README.md` instead of this file.

## Environment
- Use PowerShell 7 (`pwsh`) for shell commands. Node 24, npm.
- Run: `node src/server.mjs` · Show a pass: `node bin/dfd.mjs show <path>` · Test one file: `node --test tests/<file>`. `dfd open` restarts the server after code changes.
- The visible viewer uses the DFShell executable in `dfshell/` or the path configured in config.local.json or DFD_DFSHELL_PATH. Its native caption uses WebView2 under the DFDesigner data folder. Use `DFD_DFSHELL_PATH` for an alternate pin.
- `dfshell/` is tracked so that a clone runs on its own. Never edit it by hand. Refresh it with `release/update-dfshell.ps1`, and only when DFShell has changed, because every build stays in the history.
- Microsoft Edge runs snapshots headless with a profile under the data folder. `src/external.mjs` hands clicked external board links to the configured browser (P17). Use isolated profiles for other Ego automation.

## Project rules
- Viewer only. The app never moves, renames, deletes or edits files in a pass folder. Its only writes there are `selections.yaml` and the snapshot PNG (SPEC).
- The app never runs git, creates worktrees or touches repositories.
- Starring, hiding and collapsing are app state only, stored in the DFDesigner data folder, never in pass folders.
- Bind the server to 127.0.0.1 only.
- No UI framework and no build step: plain HTML, CSS and JS modules. Add an npm dependency only when a plan names it.
- Out of scope for v1 (record as F-ideas in `plans/README.md`, don't build): annotations or pins, in-place editing, MCP, auto-scanning folders.
- Keep UI text impersonal and short.
- Interface text lives in `src/ui/i18n.js` in every language. Wrap text that stays on screen in `localized()`, so switching never rebuilds the board.

## Plans
- Multi-step work comes as `plans/NNN-topic.md`, indexed in `plans/README.md`. When executing a plan: read it fully, follow its Decisions and step order, make one commit per step where practical, tick each step as it lands, and record baseline, results, deviations and follow-ups under `## Execution notes`. Set Status to `review` when done.
- Stop and ask when a step conflicts with the code or a Decision looks wrong. Do not expand scope; record follow-ups instead.

## Localization
Follow the `dfs-localization` zh-CN rules. Terms here:
- pass → 设计稿 (counted 份) · board → 画板 · page → 网页 · viewer → 查看器 · agent → 智能体 · skill → 技能
- option → 选项 · deny → 都不合适 (not 否决, too heavy) · default → 默认选项 · snapshot → 快照
- header → 标题栏 · sidebar → 侧边栏 · grid → 总览 · star → 星标
- click → 点击 · DFShell is a 小工具, never 小程序 (WeChat mini program)
- Keep `DFDesigner`, DFD, `dfd`, `picks`, DFShell, file names and pass names in English.
- tag → 编号 · guide → 入门指南
- copy board → 复制画板 · copy (the file) → 副本 · Imported (project label) → 导入 · temporary → 临时
- Update `README.zh-CN.md` with `README.md`, and both pages in `guide/` together. A feature the owner can see belongs in the guide.

## Verification
- Run the smallest checks that cover the changed behavior. Do not run the full suite by default; broaden only when a failure or a concrete dependency requires it.
- Promote a check to `tests/` only when it guards behavior likely to regress. Use synthetic fixtures; keep personal data out of tests and git.
- For headless QA screenshots, drive Ego over CDP (`Emulation.setDeviceMetricsOverride`, `Page.captureScreenshot`); `--screenshot` alone wraps edges and does not exit on the viewer page, whose event stream stays open.
- Fixtures use synthetic passes, a scratch `DFD_DATA_DIR`, separate `DFD_PORT` and `DFD_BOARD_PORT`, and `DFD_EXTERNAL_OPEN_LOG`. Confirm the fixture server owns both ports before registering any pass (P11-R1-B). For visible DFShell checks also set a unique `DFD_DFSHELL_APP_ID`.
- When checking animations over CDP, set `prefers-reduced-motion` explicitly with `Emulation.setEmulatedMedia` and check both values. Ego and the viewer inherit this machine's Windows setting, which has animation effects off (P20-R1-C).
- Check anything that depends on window focus in a real DFShell window. Headless Ego and a stubbed `document.hasFocus()` cannot show whether the page gets focus. The owner may be using the computer, so confirm which window is in front and discard interrupted runs.
- Prefer screenshots from an isolated headless Ego/CDP session for UI QA. Scope Windows checks to the fixture's app ID and window handle. Store evidence under `.scratch/YYYY-MM-DD-topic/`.

## Scratch
- Put throwaway scripts, probes, logs, screenshots and fixtures under `.scratch/YYYY-MM-DD-topic/` (git-ignored). The owner prunes `.scratch/`.
- Do not put ad-hoc files in the repo root.

## Git
- Check `git status` before starting and before committing. Do not commit, revert or stash changes you did not make; report them.
- Small single-purpose commits with imperative subjects. No AI attribution trailers.
- Do not push, tag, force-push or rewrite history unless asked.

## Clarification
- Verify a request's premise against the code before non-trivial changes; say so when evidence contradicts it.
- Ask before choosing consequential product behavior the spec or plan does not settle; offer a recommendation.
