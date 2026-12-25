# P23 — Board starter

Status: ready
Base: 97aea4c; rebase on P22 before starting
Created: 2026-12-25 · Approved: 2026-12-25

> **Executor:** start only when Status is `ready` and P22 is accepted. Read this whole file and `AGENTS.md` first. Work the Steps in order on a `plan/023-board-starter` branch and tick each step after its checks pass. Record baseline, results, deviations and follow-ups under Execution notes. Stop and ask if a step conflicts with the code. Set Status to `review` when done.

## Goal
Any agent can copy a starter and produce a clear DFDesigner board, with a default already selected and nothing labelled as recommended.

## Context
- `src/ui/inject.js` treats a `data-rec` option as selected until a choice is saved, and fades the others to 50 %. Without `data-rec`, nothing is outlined or faded until a click.
- DFDarkroom's `src/darkroom/stepboards.py` and `ui/step.js` depend on that preselection. Some DFSorter theme boards react to `data-dfd="selected"`.
- 57 boards in the art library mark options, with no shared starter. `release/release.json` already includes `skills/`.
- The live skill is a junction into this repo, so skill edits reach the owner's agents immediately.
- Design reference: `D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art/app-themes/dfdesigner/passes/05-board-starter/board.html` (D5). It shows alternatives; the Decisions below say which to build.

## Decisions
- Q1 Option states: keep the current outline and glow. Unpicked options fade to 75 %, and return to 100 % on hover (owner: D5-Q1c with a softer fade; the values are the planner's).
- Q2 Layouts: both, questions down the page and a large preview with a side panel (owner: D5-Q2c, kept the default).
- Q4 Defaults: starters use the existing `data-rec` behaviour, so the default appears already selected and the others are dimmed. No "Recommended" label, badge or wording on the board, and nothing comments on choosing another option (owner, 2026-12-25: Q4b, "it doesn't otherwise show as recommended").
- Q3 Unclicked questions: the recommendation is a default, and leaving it is usually a conscious pick (owner, 2026-12-25). On `picks`, an unclicked question takes its default and counts as the person's answer, with no follow-up question.
- Recaps list an unclicked answer as `Q2c (default)`. A question with no `data-rec` option and no default given in chat is unanswered, and the agent asks. `deny` and empty text-only questions behave as before.
- Location: `skills/dfdesigner/reference/board-questions.html` and `board-preview.html`, self-contained with no external files.
- Options are native buttons, so they work from the keyboard. One line on the board explains click to choose, right-click to reject all, and that the selected option is kept if nothing is clicked.

## Constraints
- No change to `selections.yaml`, its format, or how `data-rec` selects.
- No owner paths, names or private project content in the starters.
- Do not edit existing boards.

## Steps
- [ ] S1 Set the dim state to 75 % and its hover to 100 % in `src/ui/inject.js`. Leave the denied state alone. Check: tests; a `data-rec` fixture still preselects.
- [ ] S2 Add both starters from the D5 parts, with neutral sample content and a `dfd-min-width` value only if needed. Check: snapshots and both widths below.
- [ ] S3 Update the skill, README and SPEC: when to use each starter, `data-rec` as the default, no recommendation labels on new boards, and the unclicked rule. Check: the three agree with each other and with the Decisions.

## Acceptance checks
- [ ] `node --test tests/index.js` → all pass.
- [ ] A new starter board shows each default selected, the others at 75 %, and no recommendation wording. Clicking another option moves the outline to it; clicking it again restores the default.
- [ ] Click, clear, right-click deny, keyboard choice and text answer save and restore correctly in both starters.
- [ ] A `data-rec` fixture still preselects, and a copy of a Darkroom step board still counts decisions correctly.
- [ ] Both starters fit at 620 and 1440 px.

## Out of scope
- The viewer's own header, grid and empty states (D6).
- Moving any widget into DFShell.

## Follow-up outside this repo
- Update DFDesign `standards/ids.md`, `design/passes.md` and the `dfs-design` skill through a branch, so they state the same rules.

## Execution notes

## Review
