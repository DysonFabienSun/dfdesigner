# P34 — Build and verify the installer ZIP for a GitHub draft

Status: done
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

- [x] S1 Add tag, version and notes validation under `release/`. Test valid and malformed tags, lightweight tags, wrong commits, mismatched versions and missing bilingual notes.
- [x] S2 Add a packaging check that runs the pinned exporter, verifies the ZIP contents and extracts it into a fresh path containing spaces. Run `npm ci` and `node --test tests/index.js` inside that copy. Include a negative fixture for a missing guide and a changed shell.
- [x] S3 Add the tag and rehearsal workflow plus draft handling. Test fresh, matching, incomplete, conflicting, failed lookup and already published states with a fake CLI. Verify the archive digest again before upload.
- [x] S4 Document rehearsal, failure recovery, manual publication and download verification in the release instructions. Check workflow syntax and run the local fixture tests. Record hosted checks separately if pending.

## Acceptance checks

- [x] `pwsh -File release/test-release.ps1` exercises S1–S3 with temporary fixtures. Invalid inputs fail before any GitHub write. Rehearsal, a matching draft and a published release issue no mutations.
- [x] Rehearse packaging v1.7.0 locally. Compare the extracted paths and contents with the official ZIP, allowing the build date in `RELEASE.txt` and Git checkout line endings to differ. Check the recorded commit, guide anchor, both note headings and DFShell checksum independently. All installed tests pass.
- [x] Review the workflow for tag-only write access, no publication step, no private dependencies and no local delivery.

**After deployment** — Once separately authorized and pushed, run a read-only hosted rehearsal and confirm v1.7.0 and its assets remain unchanged. Report this separately from local acceptance.

## Out of scope

Publishing, pushing code or tags, changing the app version, rebuilding DFShell, altering the installation wizard, touching local Releases, migrating other projects and changing public DFDesign.

## Execution notes

Baseline: `d8d951b6672c735d6ef84f5eaf76af8f03212446`, 2026-12-29. Clean main, only the approved plan and index changed since annotated v1.7.0 (`9ffa21b`). No other active plan or tracked workflow. All four version declarations read 1.7.0. PowerShell 7.6.4 and Node 24.18.0. Verified the public exporter commit and blob in Context and the public ZIP SHA-256 `81193a2203fc3fc654dd9bf43968af32fa4a74e8fa2137762ac30946a3214f49`.

- S1: `797f8fb`. `pwsh -NoProfile -File release/test-release.ps1` under the DFS runner preserved Unicode and rejected 19 invalid cases in a disposable repository (`s1.log`).
- S2: `8885134`. The first installed run caught a hyphenated test app ID (94/96). With a dot-separated alphanumeric ID, the same fixture command with `-ExporterRepo` verified 198 files, passed 96/96 and rejected a missing guide and changed shell (`s2.log`, `s2-pass.log`).
- S3: `5156198`. The combined run passed 23 fake CLI scenarios (`s3.log`). Verified four action commits and their Node 24 metadata against the public GitHub repositories (`pins.log`). Static helper traces confirmed the separate checkouts and tag-only write permission, and flagged a malformed draft response and the risk of manual publication during retries.
- S3-B: `f501a10`. Reproduced an upload attempt for a null prerelease flag, required typed metadata and moved the release listing immediately before the final digest check. All 24 fake CLI scenarios passed (`s3-negative.log`, `s3-pass.log`).
- S4: `70a85fe`. Added [maintainer instructions](../release/README.md). The default public exporter fetch and fixtures passed (`s4-fixture.log`). The independent notes comparison initially flagged the original annotation's single final CRLF. Confirmed it in the Git object and normalized only CRLF to LF in the probe.

### Final checks

All checks ran at `70a85fe0ca54987039e9fe13490f1853f5cc069f`. Evidence is in `.scratch/2026-12-29-034-installer-ci/`. The DFS runner limited both installed-copy runs and removed their temporary repositories, app data and copies.

- `pwsh -File release/test-release.ps1` with `DFD_EXPORTER_REPO` pointing to the pinned public checkout passed 19 input rejections, two damaged installer cases and 24 fake CLI cases. Fresh creation and missing ZIP recovery each issued one expected command. A failed upload propagated after one attempt. Invalid inputs, rehearsal, matching draft and published release issued zero writes. See `final-fixture.log`.
- `pwsh -NoProfile -File rehearse.ps1 -ExporterRepo <public checkout> -OfficialZip <public ZIP>` ran the workflow's checkout and build commands against an isolated v1.7.0 origin. It verified the exporter blob with a CRLF checkout, staged 198 files without scan findings, ran `npm ci` and passed 96/96 via `node --test tests/index.js` under `Installed copy`. Independent extraction and comparison found 167 byte-identical files and 31 with only checkout line endings changed, with identical build dates. Confirmed commit `9ffa21b`, both headings and notes, update anchor, pointer, DFShell SHA-256 `3ce15f67162b5432528975ce1d5e6cf7016d6b750593eb74a386464bd3042806` and workflow outputs. See `compare.py` and `final-parity.log`.
- `actionlint .github/workflows/release-windows.yml` (1.7.12), PowerShell parsing, `node check-workflow.mjs`, manual inspection and `git diff --check 9ffa21b..HEAD` passed. Dispatch uses the selected tools and a separate tagged input. Only the serialized tag-push draft job has write permission. It uses the same run's artifact ID, verifies tag and digests and never executes the ZIP. No publication, private dependency or local delivery. See `final-workflow.log`.

**Follow-ups** — MAIN owns the hosted read-only rehearsal after deployment, verification that v1.7.0 stays unchanged and the separate v1.7.1 release after acceptance. The runner reported 2.4 GB already in project scratch and 0.0 MB left by each final run. Offer cleanup separately.

**Proposed AGENTS.md rules** — Use only alphanumeric segments for test DFShell app IDs because a default hyphenated GUID fails manifest validation.

**Blocked** — None locally. Hosted behavior remains unverified.

**Summary** — Review the tag guard, release lookup and draft retry branches first. Packaging reuses the sole public exporter. The bundled DFShell source retains its upstream workflow for parity with the official ZIP, while DFDesigner's own CI stays out. No app, wizard, version, deployment, live release or local delivery changes. The only split step was the S3 metadata guard.

### Response to R1 — 2026-12-29

- **P34-R1-A** [must] fixed in `f61172f`. The validator checks the first section DFCourier reads for each language. A new H2 or a horizontal rule before any content makes that section empty. The full annotation remains available for the draft. Six local regression cases cover the four reported inputs, spaced underscores and an earlier Chinese heading using 更新日志.
- Under DFS limits, `pwsh -NoProfile -File .scratch/2026-12-29-034-review/notes-consumer.ps1` against DFCourier `62df995` reproduced all four incorrect acceptances at `23ba655`. At `f61172f` all four were rejected. Both runs accepted v1.7.0 with 1,062 English and 557 Chinese characters.
- `pwsh -NoProfile -File release/test-release.ps1` failed on the new regression before the fix. At `f61172f` it rejected 25 invalid inputs and both damaged copies, passed 24 fake CLI scenarios and passed 96/96 installed tests. The separate `rehearse.ps1 -ExporterRepo <public checkout> -OfficialZip <public ZIP>` run matched all 198 paths and contents after checkout line-ending normalization, preserved the complete v1.7.0 annotation including the separator after normalizing one CRLF, and passed 96/96 installed tests.
- Evidence under `.scratch/2026-12-29-034-r1-notes/` includes `consumer-before.log`, `consumer-after.log`, `fixtures-before.log`, `fixtures-after.log` and `parity-after.log`. No disagreement or local blocker. Hosted rehearsal remains pending deployment.

## Review

### R1 — 2026-12-29

Verdict: fix needed

Reviewed: `9ffa21b..fcb58ec`

Checks run:

- Reviewer inspected the complete diff and ran `git diff --check 9ffa21b..HEAD`. Only the plan, index, release tooling, maintainer instructions and workflow changed. The manual job has read permission. The write job requires a successful tag build, checks the tag object and artifact digests, and can create a draft or supply its missing ZIP. No publication, execution of the ZIP in that job, private checkout or local delivery step. During recovery, leave the draft alone until the job exits.
- Reviewer reran `pwsh -NoProfile -File release/test-release.ps1` under the DFS runner at `fcb58ec` with the pinned exporter. All 19 invalid inputs and two damaged copies were rejected. All 24 simulated GitHub cases and 96 installed tests passed. Rehearsal, matching draft and published release issued zero writes.
- Reviewer reran `rehearse.ps1 -ExporterRepo <public checkout> -OfficialZip <public ZIP>` at `fcb58ec`. All 198 paths matched, with 167 byte-identical files and 31 differing only in line endings. Verified the tag, both headings, update anchor, DFShell checksum, workflow outputs and 96 installed tests. See `.scratch/2026-12-29-034-review/{fixtures,parity}.log`.
- Reviewer checked DFCourier `62df995` in `apps.json` and `src/check.rs`. Under the DFS runner, `pwsh -NoProfile -File .scratch/2026-12-29-034-review/notes-consumer.ps1` compiled the consumer's actual section readers. The official annotation produced 1,062 English and 557 Chinese characters. Four invalid inputs passed validation despite an empty section in DFCourier. See `consumer.log`.
- Accepted actionlint, PowerShell parsing and the pinned action checks from Final checks at `70a85fe`. Only plan records changed afterward. Hosted rehearsal remains pending deployment.

Findings:

- **P34-R1-A** [must] `release/release-input.ps1:20–27` counts a separator as text and can skip past DFCourier’s first matching heading. An English section followed immediately by `---`, a Chinese section followed by `* * *` and a comparison link, an indented next H2, or an empty first Chinese section followed by a filled duplicate all passed. Validate the first section each reader uses up to the next H2 or horizontal rule. Reject an empty result before drafting. Add regression cases and preserve the full valid annotation, including the v1.7.0 separator.
- **P34-R1-B** [note] Recommend clarifying the existing fixture rule in AGENTS.md if approved. `src/dfshell.mjs:19` requires at least two dot-separated alphanumeric segments and a maximum of 128 characters. A GUID in N format works as the final segment. See F20.
- **P34-R1-C** [note] Once the hosted run succeeds, consider a source installer example in DFDesign’s release patterns. Keep the project guide, pin the exporter, test the extracted copy with read permission and hand the verified ZIP to a separate draft job. See F21.

### R2 — 2026-12-29

Verdict: pass

Reviewed: `9ffa21b..2d52691`

Earlier findings:

- **P34-R1-A** [must] fixed in `f61172f`. The first section DFCourier displays for each language now has to contain text before the next heading or rule. The annotation itself stays intact. Verified with the consumer and the added regression cases below.
- **P34-R1-B** and **P34-R1-C** [note] remain recorded as F20 and F21. Neither requires a change for P34.

Checks run:

- Reviewer inspected `git diff 23ba655..2d52691`, parsed both changed PowerShell scripts and ran `git diff --check 9ffa21b..HEAD`. Only the validator, its tests and plan records changed since R1. The workflow, draft, build and extraction logic match `70a85fe`. Accepted actionlint and pinned action checks at that commit and the R1 permissions review at `fcb58ec`.
- Reviewer ran `notes-consumer.ps1` under the DFS runner at `2d52691` against DFCourier `62df995`. All four empty sections were rejected. The official annotation still displayed 1,062 English and 557 Chinese characters. An additional 96 calls to `Assert-ReleaseNotes` covered both sections, LF and CRLF, valid content, rules and indented headings. All produced the expected result.
- Reviewer ran `pwsh -NoProfile -File release/test-release.ps1` under the DFS runner with the pinned public exporter. All 25 invalid inputs and two damaged installations were rejected. All 24 fake GitHub cases and 96 installed tests passed. Rehearsal, matching draft and published release issued zero writes.
- Reviewer ran `rehearse.ps1 -ExporterRepo <public checkout> -OfficialZip <public ZIP>` under the DFS runner. All 198 files matched the published v1.7.0 ZIP after line-ending normalization, and 96/96 installed tests passed. Verified the update anchor, tag object, commit, entire annotation, DFShell checksum and workflow outputs. Evidence is in `.scratch/2026-12-29-034-review/r2-*.log`.

No open must or should findings. The owner accepted R2 on 2026-12-29. The hosted read-only rehearsal and v1.7.1 release follow the merge.
