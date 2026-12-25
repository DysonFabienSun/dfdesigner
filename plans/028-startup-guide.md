# P28 — Getting started guide

Status: done
Base: e34b8d0
Created: 2026-12-25 · Approved: 2026-12-25

> Requested directly by the owner and implemented by the planner, including the translation.

## Goal
A guide ships with DFDesigner and opens at the end of the setup wizard. Owner: "there should be a startup guide that comes packaged and is opened at the end of the wizard. Make one for each language, that describes the features."

## Decisions
- D1 One page per language in `guide/<language>/`, with a shared stylesheet. A test keeps their structure the same.
- D2 `dfd guide [en|zh-CN]` opens it in the viewer's language. On `system` it asks Windows for the display language, because Node reports the regional format instead.
- D3 The guide replaces the sample board at the end of the wizard. It has two practice questions about a small website for a made-up anime, "Comet Courier", that ships in `guide/<language>/site`. The options are live copies of it, and a large preview shows the finished page as the owner clicks. The page only explains `picks`; nobody is asked to send it. Owner: "Do not prompt the user to do picks for real. I don't think users would bother." Earlier: "DFD is more used to visualize changes and choose one. The textbox is rarely used and probably don't need to be mentioned. Give it a very small html project for editing a website". A bakery page came first; the owner asked for something more exciting and anime oriented. The artwork is an original drawing.
- D4 It shares its picture of the viewer with the README. Both pictures were retaken because the old ones predate P27.
- D5 It is served from the install folder. Answers and previews saved there are ignored by git. (planner)

## Execution notes
- `node --test tests/index.js` → 66 of 66 pass, including matching structure and working links in both guides.
- `.scratch/2026-12-25-028-guide/run.sh` (isolated copy, real clicks): choose and reject save in both languages. No sideways scroll at 1200 or 560 px, and no width warning.
- Release zip: scan clean, 66 of 66, snapshot, bundled window. From the extracted zip, `dfd guide` opened Chinese on `system` with Chinese Windows and English after `dfd language en`.
- Not tested: an agent going through the whole wizard to the guide.

Accepted by the owner, 2026-12-25.
