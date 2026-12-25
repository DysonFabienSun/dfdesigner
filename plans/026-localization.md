# P26 — English and Simplified Chinese

Status: done
Base: 4ddfb11
Created: 2026-12-25 · Approved: 2026-12-25

> Requested directly by the owner and implemented by the planner, including the translation.

## Goal
DFDesigner, its README and its setup are usable in Simplified Chinese as well as English. Owner: "localize the entire thing ... On first launch the wizard should ask the user about which language and otherwise set system default, and a language icon switch button should be present in the app to the right of the DFDesigner title. Do not localize the title itself, and for the dfd skills, just don't specify english, the user's agent would do the rest."

## Decisions
- D1 Languages: English and Simplified Chinese. Any Chinese system language uses Simplified Chinese; every other one uses English.
- D2 The setup wizard in `ADAPT.md` asks for the language first and sets it with `dfd language`. Without an answer the setting stays `system`. (planner: the wizard is the agent's; the app itself never asks)
- D3 A globe button at the right of the app title switches between the two at once and saves the choice in `state.json`. The board is not reloaded.
- D4 Not translated: DFDesigner, file, pass and project names, board content, command output, server logs and SPEC. (planner)
- D5 The skill names no language. It asks the agent to write boards in the language used with the owner.
- D6 Terms are in `AGENTS.md` → Localization. (planner's choices, open to the owner)

## Execution notes
- `node --test tests/index.js` → 65 of 65 pass, including matching keys and placeholders in both languages.
- `.scratch/2026-12-25-026-check/run.sh` (headless, real clicks) → no failures: system language, saved choice, first run, switching with the board's page and scroll kept, 820 px header, age column, notices, image viewer, text status, the command with an open viewer, restart, and English text unchanged.
- One Neon round on the finished text (111 lines, owner carried the files; `.scratch/2026-12-25-l10n/`): 91 kept, 20 suggested. 18 taken as proposed. Two adapted: README step 2 names both mouse buttons, and the `pass.yaml` line keeps "optional" without brackets. Main fixes: 小程序 → 小工具 (reads as a WeChat mini program), 全部否决 → 都不合适 (too heavy), and more natural sentences for people to type to an agent. 设计稿 and 画板 were confirmed.
- From its notes: the README now says that `dfshell` and `browser` are paths, in both languages.
- Not taken: changing the English heading "This week" to "Last 7 days". It is more accurate, but it changes settled English text.

Accepted by the owner, 2026-12-25.
