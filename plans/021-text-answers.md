# P21 — Text answers on boards
<!-- File plans/021-text-answers.md; ID P21. IDs: DFDesign standards/ids.md. -->

Status: done
Base: 498d615
Created: 2026-12-25 · Approved: 2026-12-25

> Requested directly by the owner and implemented by the planner (no Codex worker).

## Goal
A standard text field for boards that works with `picks`. Owner: "introduce a text field for DFDesigner that is standardized so that future ones can also use it, and it functions also as picks. Note that text fields are rarely used".

## Decisions
- D1 Markup: `<textarea data-q="Q1" data-text>` or `<input data-q="Q1" data-text>`, at most one per question. No script or styling in the board.
- D2 An answer stays `Q1: b` without text, so existing boards and agents are unaffected. With text it is a map: `{ text }` or `{ option, text }`. Text and option never discard each other.
- D3 Text without a clicked option is the answer, and the recommendation no longer applies. This is the chat rule that free text overrides the options.
- D4 Saves 400 ms after typing stops and on leaving the field. An unfinished input-method word is never saved. A save never replaces text being typed, and a failed one says so.
- D5 Escape leaves the field first. Right-click in the field opens the normal menu and never denies.
- D6 Default styles have zero specificity and use the board's text colour and font, so any board style wins.

## Execution notes
- `node --test tests/selections.test.mjs` → 4/4.
- `node .scratch/2026-12-25-text-answers/qa.mjs` (headless Ego over CDP, real key and input-method events) → 10/10. Evidence: `saved.png` in the same folder.
- Matching rules: `skills/dfdesigner/SKILL.md`, DFDesign `standards/ids.md` and `design/passes.md`.
