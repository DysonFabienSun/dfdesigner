# P35 — Open a board in DFDesigner from an Orca link

Status: ready
Base: 62df891
Created: 2026-12-29 · Approved: 2026-12-29

> **Executor** — Read `dfs-execute-plan`, `AGENTS.md` and this whole file. Follow the approved Decisions. On the `plan/035-open-board-links` branch set the plan and index to `in progress` at the start. Work the Steps in order, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set the plan and index to `review` when every step is done and checked.

## Goal

Clicking a board name in an Orca reply should bring the native viewer forward on that exact board. Sending a design, rendering a chat preview or merely refreshing a link must leave a selected board alone.

## Context

- Two different projects can both have D5. The title on a card can change. The viewer uses a registry ID and optional item in `src/ui/dom.js` and `src/ui/app.js`. A link to the existing hash route alone opens another browser viewer.
- In this installation of Orca 1.4.326, native chat file links use the editor or configured browser. The shell route depends on the destination and modifier. Windows file associations cannot guarantee a plain click. HTTP links can open a browser tab.
- `bin/dfd.mjs` (313 lines at Base) registers through `POST /api/show`. Its stdout is a machine-readable ID. Folder and single-file calls already distinguish the item. The sidebar description and diagnostics go to stderr. Scripts must keep working with the same stdout.
- `src/server.mjs` (608 lines) checks the exact loopback Host and API Origin. `requestWindow` has two callers. Show sends a passive event. `POST /api/open` requests focus without a target. Neither is an explicit selection request. The server stays up when the window closes.
- `src/window.mjs` (132 lines) coalesces focus and queues passive shows. `src/events.mjs` (42 lines) skips stale versions and distinguishes viewer streams. `src/dfshell.mjs` (84 lines) can start at `#/select`. Reuse the focus route in `src/activate-window.ps1`. It restores a minimised window and falls back to a taskbar flash if Windows declines activation.
- `src/ui/incoming.js` (5 lines) and `src/ui/app.js` (478 lines) keep a selected board when a different pass arrives. See SPEC under viewer behaviour. Preserve all passive arrival tests. At Base there are 16 references in tests to the show event, incoming policy, window manifest and viewer window factory.
- A disposable loopback probe with Ego distinguished a user click from a simple preview fetch, iframe and background fetch. Direct browser navigation also sent the user header. Treat that header as just one signal. See `.scratch/2026-12-29-open-board/intent.log`.

## Decisions

- Q1 Board history was settled separately in `62df891`. Every available registered board belongs in history. Missing or empty folders remain searchable. A link must work after dismissal, renaming and project folding.
- Q2 Use a local web link to select the exact board and bring DFDesigner forward, including when its window is closed and its server is running (owner choice in chat). A stopped server requires reopening DFD from Start before retrying. No Windows registration.
- Address a registered pass by its 12 lowercase hex ID and optional exact, URL-encoded top-level item. Use the configured viewer origin and port. A folder link opens its normal view. A file link opens that item. Show the current contents. Never guess a target from the tag or title. Use a visible, localized error for unknown boards, unavailable folders or missing items. Keep the current selection on failure.
- Generate a dedicated link, separate from both viewer and board origins' content routes. Emit the link on stderr after successful `dfd show`, including `--no-window`, with exactly the original ID on stdout. Provide `dfd link <id>` for an already registered pass without showing it again. The printed address contains no absolute paths. Report unsupported older servers without printing a broken link or changing existing show success.
- A top-level link page may hand off once on a fresh, visible, focused, user-initiated navigation. Only a same-origin activation POST may actually request selection. Plain GET/HEAD, unfurls, prefetch, prerender, embedded loads, reload, history restoration and background tabs must never activate. If intent is unclear, wait for a deliberate **Open in DFDesigner** click. Never queue automatic activation on later focus. A failed handoff offers a retry. Leave a short status in the browser, without closing a pre-existing tab.
- An explicit handoff selects the target even with another board open, resets an obstructing search, and uses the normal board route and its read behaviour. The same target already open keeps its scroll and selections. A click is navigation, never a new show, version or stamp. Preserve pins, dismissals, timestamps, picks and file contents. A later passive arrival cannot take priority. Expire unfulfilled explicit requests on timeout or failure. The latest valid explicit click wins.

## Constraints

- Serve only on the configured 127.0.0.1 viewer port. Retain Host, Origin and viewer-only stream checks. Exclude foreign origins, embedded board requests and arbitrary navigation, files, commands and paths. Validate the target against the registry and actual item list before dispatch. Use non-cacheable, non-frameable handoff responses and keep untrusted labels out of HTML interpolation.
- No Orca changes, new dependency, configuration migration, DFShell binary update, external service or release. Respect the other session's edits to `skills/dfdesigner/SKILL.md`. Inspect the current file before S4. Never undo their option-list rules.
- Use `dfs-localization` for S2 and S4, covering English and Chinese handoff messages and documentation. Use `ego-browser` for isolated CDP checks. Use `dfdesigner` to verify agent instructions and hand the visual evidence to MAIN. Follow AGENTS.md for fixture ports, profiles and native foreground checks.

## Steps

- [ ] S1 Define and test link formatting, parsing and validation. Cover duplicate tags, renamed labels, encoded Unicode, spaces, punctuation, bad IDs and nonmembers with synthetic entries.
- [ ] S2 Add an inert handoff document and explicit activation POST in a small module. Verify trusted click behaviour, errors, retries and denied automatic activations against a fake window. No executable handoff through the board server.
- [ ] S3 Route explicit intent separately from passive shows to the native window and viewer. Check cold launch with the server still running, a different selected pass, the same pass, the same folder with another file, concurrent passive arrivals, reconnection and failed launch. Do not replay old clicks after timeout.
- [ ] S4 Expose the CLI link, document it in SPEC, both READMEs and both guides, and teach the repository DFDesigner skill to use the exact linked sidebar name and tag in owner replies. Preserve options in chat and existing picks handling. Verify stdout and a real clickable handoff.

## Acceptance checks

- [ ] Through the DFDesign test limiter run `node --test tests/incoming.test.mjs tests/events.test.mjs tests/dfshell.test.mjs tests/registry.test.mjs tests/guide.test.mjs tests/i18n.test.mjs tests/board-links.test.mjs`. Existing passive and new explicit cases all pass.
- [ ] In an isolated fixture, verify both port owners before registering two synthetic boards with the same tag. The printed ID remains the only stdout from show. The links differ and still resolve after a rename. Running link alone does not change the registry, create a version or open a window.
- [ ] Exercise Chromium and the native viewer with a unique app ID. A deliberate link opens the right pass and item and restores the viewer to the foreground. Check the actual foreground handle. Discard interrupted trials. Repeating the link to an open target preserves the document and scroll. A normal show during or after the click never changes that selection. With no native window, a click opens the intended target first.
- [ ] Preview requests, reload, stale or foreign input, iframe, invalid item, duplicate parameters, missing folder and a failed launch leave the current selection alone. A failed click cannot wake later and redirect a new session. Preserve the older server and stopped-server behaviour in Decisions.
- [ ] Check the launch page and retry text in both languages and themes against DFDesign's DFDesigner app theme. Capture under `.scratch/YYYY-MM-DD-035-open-board-links/`. Test the Orca path without modifying the owner's settings or sending messages. If real chat activation requires the owner's click, report it separately from simulated checks.

## Out of scope

Windows protocol or file handlers, links to temporary imports, archiving content, public links, editing another project, changing implicit navigation and publishing a release.

## Execution notes

## Review
