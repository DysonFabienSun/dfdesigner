# P27 — Tags that match what agents say

Status: done
Base: 9f20bfa (P26 branch)
Created: 2026-12-25 · Approved: 2026-12-25

> Requested directly by the owner and implemented by the planner.

## Goal
When an agent mentions a pass in chat, the same name and tag are on screen. Owner: "right now 01-02-…-06 is nice but i would prefer it if aligns perfectly with what the agents say in a response (like in xxx panel so it's easier to find) (mostly a skill change)".

## Decisions
- D1 A leading ID such as `d06-` or `D6 ` becomes the tag `D6`. Plain numbers keep working as before.
- D2 `dfd show` prints the pass's place in the sidebar on standard error. Standard output stays the bare ID, because DFDarkroom reads it.
- D3 The skill tells agents to start the folder name with the ID they use in chat, and to name every pass exactly as that line does.
- D4 The header shows the tag after the project, so it is still visible once the pass is open. (planner)
- D5 Existing folders are not renamed. (planner)

## Execution notes
- `node --test tests/index.js` → 65 of 65 pass, with new cases for IDs, revisions and the printed place.
- Isolated viewer: folders `05-older`, `d06-card-layout` and `d06b-card-spacing` show the tags 05, D6 and D6b in the sidebar and header, matching the printed lines. Standard output is the bare ID.
- Matching rules for DFS work: DFDesign v1.37.0.

Accepted by the owner, 2026-12-25.
