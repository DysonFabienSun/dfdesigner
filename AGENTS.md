# DFDesigner agent instructions

Local viewer for design passes (HTML, PNG, GIF, video) that agents send with `dfd show`. It is a Node localhost server with a plain HTML/JS UI, shown in a dedicated Ego Lite app window. v1 only shows things; the owner's chat reply is always the authority. Product behavior: `SPEC.md`.

## Environment
- Use PowerShell 7 (`pwsh`) for shell commands. Node 24, npm.
- Run: `node src/server.mjs` · Show a pass: `node bin/dfd.mjs show <path>` · Test one file: `node --test tests/<file>`. `dfd open` restarts the server after code changes.
- Ego Lite: `C:\Program Files\Citro Labs\ego lite\Application\ego.exe`, launched with `--app=<url> --user-data-dir=<DFDesigner profile>`. Never use the owner's default Ego profile for windows or automation, and never use Edge. The sole exception is `src/external.mjs`, which hands clicked external links to main Ego as `ego.exe <url>` (P17).
- Visible Ego windows always use the one DFDesigner window profile, `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile`, whatever `DFD_DATA_DIR` is. Never open a visible window with any other `--user-data-dir`: every new profile shows Ego's first-run wizard on the owner's screen. Headless runs may use their own profiles.

## Project rules
- Viewer only. The app never moves, renames, deletes or edits files in a pass folder. Its only writes there are `selections.yaml` and the snapshot PNG (SPEC).
- The app never runs git, creates worktrees or touches repositories.
- Starring, hiding and collapsing are app state only, stored in the DFDesigner data folder, never in pass folders.
- Bind the server to 127.0.0.1 only.
- No UI framework and no build step: plain HTML, CSS and JS modules. Add an npm dependency only when a plan names it.
- Out of scope for v1 (record as F-ideas in `plans/README.md`, don't build): annotations or pins, in-place editing, MCP, auto-scanning folders.
- Keep UI text impersonal and short.

## Plans
- Multi-step work comes as `plans/NNN-topic.md`, indexed in `plans/README.md`. When executing a plan: read it fully, follow its Decisions and step order, make one commit per step where practical, tick each step as it lands, and record baseline, results, deviations and follow-ups under `## Execution notes`. Set Status to `review` when done.
- Stop and ask when a step conflicts with the code or a Decision looks wrong. Do not expand scope; record follow-ups instead.

## Verification
- Run the smallest checks that cover the changed behavior. Do not run the full suite by default; broaden only when a failure or a concrete dependency requires it.
- Promote a check to `tests/` only when it guards behavior likely to regress. Use synthetic fixtures; keep personal data out of tests and git.
- For headless QA screenshots, drive Ego over CDP (`Emulation.setDeviceMetricsOverride`, `Page.captureScreenshot`); `--screenshot` alone wraps edges and does not exit on the viewer page, whose event stream stays open.
- Fixture servers also set `DFD_EGO_PROFILE` to a scratch profile: a connected fixture viewer starts an icon keeper with that profile (P15-R1-D).
- Fixture servers use their own pair of listener ports, never the defaults the owner's viewer runs on; confirm the fixture server owns those ports before registering any pass (P11-R1-B: a port collision registered a test pass in the owner's viewer).
- UI QA: start the server against a fixture data folder under `.scratch/`, capture screenshots with headless Ego over CDP into `.scratch/YYYY-MM-DD-topic/`, and look at them. Prefer headless checks; a visible window check is the reviewer's, on the window profile above.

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
