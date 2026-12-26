# P33 — Share a copy, and open a dropped page

Status: draft
Base: 5bae032 (re-verify after P32)
Created: 2026-12-26 · Approved:

> **Executor:** read this whole file and `AGENTS.md` first. The Decisions are settled; don't relitigate them. Work the Steps in order on a `plan/033-share-and-drop` branch, one commit per step where practical, and tick each step after all its parts pass. Record split commits and checks as S1-A, S1-B under S1. Record baseline, results, deviations and follow-ups under Execution notes only. Stop and ask if a step conflicts with the code. Set Status to `review` when every step is done.

## Goal
One click saves the open board as a single HTML file that anyone can open. Dropping an HTML file on DFDesigner opens it as a temporary page.

## Context
- Design reference: D8e (see P31), including the drop effect in `assets/board.js` `land()`.
- Static scan of 191 real boards: 53 are already one file, all are under 25 MB, 25 may load data while running, 21 may load code that way, 13 use the internet.
- Boards share one origin. A page from someone else must not reach them or the app.

## Decisions
- Q1 `Share a copy` is always in the header of an HTML board, not a setting. The app builds the file itself; the same board gives the same file (owner: D8-share).
- Q2 It packs the version on screen, with the picks visible but not clickable. Nothing is uploaded.
- Q9 The copy keeps the theme on screen when it is made (owner, chat 2026-12-26).
- Q3 It saves to `shared/` in the data folder and opens Explorer with the file selected. The same project, name and tag overwrite the earlier copy.
- Q4 It then opens the copy offline and compares. Missing files, internet use, errors or local paths in the text are reported on the button and in its tooltip; the copy is still saved.
- Q5 Dropping one or more `.html` files anywhere on the window plays the effect and adds each to the top of Recent as Imported, marked Temporary. The effect plays even with Windows animations off (shown on D8).
- Q6 An imported page is a copy in the data folder. It appears only in Recent and is deleted once 20 newer boards push it out. The visible count does not matter. The original file is never touched.
- Q7 Imported pages run without access to other boards or the app.
- Q8 `dfd imports` lists them with their paths, so an agent asked to use one can find it.

## Steps
To be written against the code after P32 is accepted.

## Out of scope
- Uploading or public links. Importing folders or zip files.

## Execution notes

## Review
