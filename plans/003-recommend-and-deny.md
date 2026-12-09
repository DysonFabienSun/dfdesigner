# P3 — Recommended default, right-click deny, clearer selection
<!-- File plans/003-recommend-and-deny.md; ID P3. IDs: DFDesign standards/ids.md. -->

Status: review
Base: 8849b83
Created: 2026-12-09 · Approved: 2026-12-09

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order, one commit per step where practical, and tick each box as it lands. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
On a board with `data-q` / `data-opt` options, the owner sees the agent's recommendation already selected, can pick another option with a left click, or reject a whole question with a right click, and can tell at a glance which option is selected. The owner then replies `picks` in chat (DFDesign `standards/ids.md` → `picks`), and the agent reads `selections.yaml`.

## Context
- `src/ui/inject.js` (38 lines) finds `[data-q][data-opt]`, adds one style rule (`[data-dfd-selected]`: 2 px `#43B6C3` outline, 2 px offset, `:17`), sends `dfd-select` on click (`:27-32`) and applies `dfd-selections` messages from the viewer (`:19-26`). It sets attributes only on elements present when a message arrives.
- `src/ui/app.js:66-77` relays board messages to `POST /api/pass/<id>/selections` and posts the result back.
- `src/selections.mjs:41-60` `toggleSelection`: same option again clears the question, another option replaces it; file written atomically with the header comment. `server.mjs:146-149` validates `question`/`option` as strings.
- Owner (2026-12-09): "slightly increase the contrast of a selected thing vs not selected. Right now it's a tad TOO subtle"; "the recommended should be by default selected"; "i can right click … so that all options are denied and I will elaborate … I don't want a new option that is just 'deny all' as it takes soo much space."
- Real board using this: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/icon-themes/dfdesigner/passes/01-motifs/board.html` re-renders its option cards on click (replaces the elements).

## Decisions
- Q1 Recommendation markup: the recommended option carries a `data-rec` attribute (no value). Boards without it behave as now.
- Q2 Default state: a question with no recorded entry in `selections.yaml` shows its `data-rec` option as selected. The default is display only and is never written to the file (`picks` already treats unclicked as the recommendation).
- Q3 Left click: unchanged `toggleSelection` behaviour. Clicking the selected option clears the entry, so the question shows the recommendation again; clicking the recommendation while it is only the default records it explicitly.
- Q4 Right click (`contextmenu`) on any option of a question toggles deny for that question: it calls the existing selection endpoint with option `deny` (so a second right-click clears it), and prevents the browser menu only on option elements. A left click on any option of a denied question picks that option (replaces `deny`). Option letters are lowercase letters, so `deny` cannot collide.
- Q5 States and styles, injected as one stylesheet keyed on a single attribute `data-dfd` (`selected`, `dim`, `denied`); the board's own classes are untouched:
  - `selected`: 3 px `#43B6C3` outline, offset 3 px, plus `box-shadow: 0 0 0 7px rgba(67,182,195,.22)`.
  - `dim`: the other options of a question that has a selected option (default or explicit): `opacity: .5`; on hover `.85`.
  - `denied`: every option of a denied question: `opacity: .4`, 2 px dashed `#EF6A70` outline, offset 3 px.
  - All with `!important`, so board CSS doesn't hide them.
- Q6 Re-render safety: `inject.js` keeps the last selections it received and re-applies `data-dfd` after each message and whenever option elements are added (a `MutationObserver` on `document.body`, `childList`/`subtree`, coalesced to one pass per animation frame).
- Q7 File format: `Q1: deny` alongside normal entries, same header and atomic write. No schema change.

## Constraints
- No change to how `selections.yaml` is located, written or validated beyond allowing `deny`; no new endpoints.
- `inject.js` stays dependency-free and must not stop board click handlers from running (no `stopPropagation`).

## Steps
- [x] S1 Q1–Q3, Q5, Q6 in `src/ui/inject.js`: default recommendation, `data-dfd` states and styles, re-apply on mutation. — check: CDP on a fixture board (2 questions, `data-rec` on Q1b and Q2a, plus a board that re-renders its cards on click): before any click Q1b and Q2a are `selected`, siblings `dim`; after clicking Q1a and a re-render, Q1a is `selected`.
- [x] S2 Q4, Q7: right-click deny through the existing relay and endpoint; tests in `tests/selections.test.mjs` for deny set, deny cleared by a second deny, deny replaced by an option. — check: `node --test tests/selections.test.mjs` passes; CDP `contextmenu` on Q2 → all Q2 options `denied`, `selections.yaml` has `Q2: deny`, the browser menu does not open; right-click again → entry removed.
- [x] S3 README: board authors mark the recommendation `data-rec`; right-click denies; mention `picks`. — check: README covers these three.

## Acceptance checks
- [x] `node --test tests/` → all pass, zero failures.
- [x] Fixture board in DFDesigner, dark theme, screenshot `.scratch/2026-12-09-003/states.png`: one question showing the default recommendation, one with an explicit pick, one denied; selected vs dimmed vs denied are clearly distinguishable (Q5 values readable via `getComputedStyle`).
- [x] After clicking Q1a, right-clicking Q2 and reloading the board, the same states come back from `selections.yaml` (`Q1: a`, `Q2: deny`).
- [x] The D1 icon board (path in Context) still switches its own previews on click, and its option cards keep the DFDesigner state after re-rendering (it has no `data-rec`, so no default).

## Out of scope
- Keyboard equivalents for deny; a visible legend or toolbar; agents' handling of `picks` (DFDesign standard).

## Execution notes

Baseline: `e01e37c`, 2026-12-09, clean `main`. The diff from `8849b83` only adds P3 and its index entry. `node --test tests/` → 14 passed, 0 failed. Headless Ego CDP on the fixture → no default selection markers. Q1a persisted and gained an outline after a click, then its marker disappeared when the board rendered again without a new selection message.

- S1: `c707d4d`. `node .scratch/2026-12-09-003/qa.mjs s1` → Q1b and Q2a selected by default with dim siblings and no YAML. Q1a stayed selected after the click replaced the cards and after another render without a selection message. Clearing restored the recommendation and clicking the default saved it explicitly.
- S2: `1a08cc4`. `node --test tests/selections.test.mjs` → 3 passed, 0 failed. `node .scratch/2026-12-09-003/qa.mjs s2` → a trusted right-click on a Q2 option child canceled the browser menu, marked both Q2 options denied, and wrote `Q2: deny`. A second right-click removed the entry. A left click replaced denial with `Q2: a`. Right-click outside the options left the browser menu enabled.
- S3: `c9b4913`. `rg -n 'data-rec|Right-click|replies `picks`' README.md` → lines 38, 42, 45 and 47 cover recommendation markup, denial and the chat reply.

Acceptance at `c9b4913`:

- `node --test tests/` → 15 passed, 0 failed, 0 skipped.
- `node .scratch/2026-12-09-003/qa.mjs final` → dark fixture screenshot inspected. CDP `getComputedStyle` reported a solid cyan 3 px outline with 3 px offset and a 7 px cyan shadow at .22 alpha, dim opacity .5 and .85 on hover, and a dashed red 2 px outline with 3 px offset and .4 opacity for denied options.
- The same CDP run reloaded the board and restored the explicit Q1a pick and denial of both Q2 options from `Q1: a` and `Q2: deny`. Q3 showed its default with no YAML entry.
- The same CDP run registered the original D1 board with `DFD_DATA_DIR` under scratch and loaded all seven options with no DFDesigner defaults. Clicking Q1a on the byte-identical scratch copy replaced its cards, switched both preview regions, and kept Q1a selected with Q1b–d dimmed. Original pass file hashes matched before and after.

Evidence: `.scratch/2026-12-09-003/states.png`, `.scratch/2026-12-09-003/d1-rerender.png`, `.scratch/2026-12-09-003/final.log`, and `.scratch/2026-12-09-003/tests.log`.

Follow-ups: Bring the Selections section of `SPEC.md` up to date with default recommendations and denial. P3 specifies the README update.

Blocked: None.

Summary: The injected stylesheet and mutation observer apply the current selection state to replaced option cards. Denial uses the existing relay and YAML toggle. The app's usual ports hosted the owner's viewer, so browser QA used the current source in a scratch copy with alternate loopback ports. The D1 click test used a scratch copy to keep its YAML write outside the art library.

## Review

### R1 — 2026-12-09
Verdict: pass
Reviewed: e01e37c..26b6f45
Checks run:
- `node --test --test-reporter=tap tests/` at 26b6f45 → 15 passed, 0 failed (run by the reviewer; includes the new deny set/clear/replace test).
- Diff read by the reviewer: `src/ui/inject.js` keeps the last selections, derives `data-dfd` = `selected` / `dim` / `denied` (Q2, Q5), default from `data-rec` only when the question has no entry; `contextmenu` on an option sends option `deny` through the existing relay and endpoint and prevents the menu only there (Q4, Q7); a `MutationObserver` on `childList`/`subtree`, coalesced per animation frame, re-applies state (Q6). Attribute writes are not observed, so no feedback loop. No `stopPropagation`.
- Screenshot `.scratch/2026-12-09-003/states.png` inspected by the reviewer: Q1 explicit pick with the recommendation dimmed, Q2 denied (dashed red, faded), Q3 default recommendation; the three states are clearly apart.
- Reload persistence, computed styles, D1 board redraw on a byte-identical scratch copy with art hashes unchanged → accepted from Execution notes at 1a08cc4/c9b4913.
Findings:
- **R1-A** [note] `inject.js` now installs its stylesheet, observer and `dfd-restore` request on every served HTML board, including boards without options (the early return was removed). Harmless at current scale; revisit if boards get heavy DOM churn.
- **R1-B** [note] Executor follow-up (SPEC Selections section) done by the reviewer in this commit.