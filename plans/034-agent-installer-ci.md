# P34 — Build and verify the installer ZIP for a GitHub draft

Status: ready
Base: 9ffa21b70c8a0e2b778e8fe5d6640e72acf68605
Created: 2026-12-29 · Approved: 2026-12-29

> **Approved for local implementation.** The owner approved P34 with `go P34`. MAIN handles the subsequent release after review and acceptance.
>
> **Executor** — After approval, read `dfs-execute-plan`, `AGENTS.md` and this whole file. Follow the agreed Decisions. Work on `plan/034-agent-installer-ci` and set the plan and index to `in progress` at the start. Work the steps in order, one commit per step where practical. Tick each after all its parts pass. Record baseline, split commits, results, deviations and follow-ups under Execution notes. Stop and ask about any conflict. Set the plan and index to `review` when done.

## Goal

After an authorized version tag push, prepare a GitHub draft with bilingual notes and the tested `dfdesigner-X.Y.Z.zip`. Keep publication a separate owner decision. Give maintainers a way to rehearse packaging without writing to Releases.

## Context

- At v1.7.0 there is no tracked GitHub Actions workflow. The manual release used [the manifest](../release/release.json), [the custom guide](../release/ADAPT.md) and [the installer entry point](../release/AGENT-START.md). The ZIP contained 198 files and passed all 96 tests after extraction. Counts describe the baseline and may change.
- The public [DFDesign v1.1.0 exporter](https://github.com/DysonFabienSun/dfdesign/blob/c8b617d1501e6224d874a869f0342a52ebad32a5/skills/dfs-agent-installer/scripts/export-zip.ps1) reproduced every file in that ZIP locally. Its Git blob is `4509403c925022544ced0b663ceda3e66f813fa8`. It supplies packaging logic and copies this app's setup text verbatim. A public caller can use [public reusable workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations), so the job must work without private DFDesign access.
- DFCourier reads the installed version from `package.json`, links to the guide's `#if-dfdesigner-is-already-installed` section and extracts release notes using level-two headings containing “Changelog” and “更新内容”. Its own Windows workflow builds compiled programs and has a different ZIP layout.

## Decisions

- Q1 Keep one installer packager and the app's custom guide (owner Q1a).
- Q2 Consolidate private DFDesign first, then present this draft before implementing any workflow (owner Q2a).
- Q3 Keep GitHub and the local Releases folder independent. No automatic copy in either direction (owner Q3b).
- Q4 Release DFDesigner v1.7.1 after P34 passes review and the owner accepts it (owner P34-Q4a). MAIN will deploy the accepted workflow, rehearse against v1.7.0, then prepare and verify the v1.7.1 release separately. Keep the viewer and version files unchanged in the plan implementation.

### Approved implementation

- Use the public exporter at the full commit linked above. Check it out separately, verify the blob and run it with PowerShell 7 on Windows. Keep the workflow in this repo. Consider a shared public workflow when another source app adopts the same checks.
- Trigger drafting only on an annotated `vX.Y.Z` tag push. Offer a manual, read-only rehearsal against an existing tag. Check out workflow tools separately from the tagged input so rehearsals can test older releases. Validate the tag name before using it, fetch the tag object, compare its peeled commit to the input checkout and verify all version fields in `package.json`, `package-lock.json` and `release/release.json`. Use the annotation as UTF-8 release notes. Require both changelog sections.
- Use a fresh staging folder and the manifest's include list. Exclude developer instructions, plans, local settings, caches and CI files. Verify the replacement root `AGENTS.md` and `ADAPT.md`, compatibility pointer, `RELEASE.txt`, guide, app skill and bundled DFShell checksum. Fail on unexpected scan findings. Never pass overrides. Keep the local pre-release privacy scan because the runner's user identity differs from the maintainer's.
- Build and test with read-only permissions. Only the draft job gets `contents: write` and it consumes the verified archive, its SHA-256 and notes from the same run. Never execute the ZIP in the write job. Serialize by tag. Use [GitHub CLI draft creation](https://cli.github.com/manual/gh_release_create) with `--verify-tag` and `--draft`. Verify the tag still points at the tested commit. Stop on lookup errors, published releases or conflicting draft content. A matching draft is a no-op. For a partial draft with matching notes and no asset, upload only the missing ZIP. Never overwrite an asset automatically.
- Keep v1.7.0 intact. The first live draft is for the subsequent v1.7.1 release.

## Constraints

- Read `dfs-agent-installer` for S2 and `push-version-tag` for the tag and draft contract in S3. Use pinned actions and Node 24. Keep repository credentials out of packaging and tests. No new app dependencies.
- Use disposable test repositories for tag cases and mock GitHub for draft tests. Never run these tests against the real release. Local broad or server checks follow DFDesign test limits. A hosted runner must work without personal paths or installed skills.

## Steps

- [ ] S1 Add tag, version and notes validation under `release/`. Test valid and malformed tags, lightweight tags, wrong commits, mismatched versions and missing bilingual notes.
- [ ] S2 Add a packaging check that runs the pinned exporter, verifies the ZIP contents and extracts it into a fresh path containing spaces. Run `npm ci` and `node --test tests/index.js` inside that copy. Include a negative fixture for a missing guide and a changed shell.
- [ ] S3 Add the tag and rehearsal workflow plus draft handling. Test fresh, matching, incomplete, conflicting, failed lookup and already published states with a fake CLI. Verify the archive digest again before upload.
- [ ] S4 Document rehearsal, failure recovery, manual publication and download verification in the release instructions. Check workflow syntax and run the local fixture tests. Record hosted checks separately if pending.

## Acceptance checks

- [ ] `pwsh -File release/test-release.ps1` exercises S1–S3 with temporary fixtures. Invalid inputs fail before any GitHub write. Rehearsal, a matching draft and a published release issue no mutations.
- [ ] Rehearse packaging v1.7.0 locally. Compare the extracted paths and contents with the official ZIP, allowing the build date in `RELEASE.txt` and Git checkout line endings to differ. Check the recorded commit, guide anchor, both note headings and DFShell checksum independently. All installed tests pass.
- [ ] Review the workflow for tag-only write access, no publication step, no private dependencies and no local delivery.

**After deployment** — Once separately authorized and pushed, run a read-only hosted rehearsal and confirm v1.7.0 and its assets remain unchanged. Report this separately from local acceptance.

## Out of scope

Publishing, pushing code or tags, changing the app version, rebuilding DFShell, altering the installation wizard, touching local Releases, migrating other projects and changing public DFDesign.

## Execution notes

<!-- Executor records baseline, step results, final checks, evidence, follow-ups, proposed rules, blockers and summary after approval. -->

## Review

<!-- Reviewer records the verdict and stable finding IDs here. -->
