# DFDesigner releases

The [Windows installer workflow](../.github/workflows/release-windows.yml) tests an extracted installer on Windows. An authorized push of an annotated version tag can create a **draft**. Publication requires separate approval. Local ZIP delivery is independent.

## Next release

Review [pending changes](pending.md) against the commits and full diff since the base tag. Include completed improvements in the queue as they land. Recording a change grants no release permission. Keep queue maintenance separate from version preparation. After publication, advance the base and retain any later work.

## Check locally

Use Windows, PowerShell 7.4 or later, Git, Node 24 and npm. Run commands at the repository root. Keep GitHub credentials out of packaging and tests. Use an authenticated GitHub CLI only for the hosted steps.

```powershell
pwsh -File release/test-release.ps1
```

This needs the local annotated `v1.7.0` tag and access to npm and the public [DFDesign exporter](https://github.com/DysonFabienSun/dfdesign/blob/c8b617d1501e6224d874a869f0342a52ebad32a5/skills/dfs-agent-installer/scripts/export-zip.ps1). To reuse a checkout at that commit, pass `-ExporterRepo <folder>` or set `DFD_EXPORTER_REPO`. The script checks disposable tags, packages v1.7.0, runs the installed tests and simulates GitHub with a fake CLI. It removes its temporary files on exit.

For a local rehearsal of any compatible tag checked out at HEAD, use the current tools from this tree and a separate clean input checkout. Set `$project` to that checkout, `$tag` to its tag and `$exporter` to the pinned public DFDesign checkout. The output directory must be new.

```powershell
$out = Join-Path .scratch "installer-$([guid]::NewGuid())"
pwsh -File release/build-installer.ps1 -Tag $tag -Project $project -ExporterRepo $exporter -OutputDirectory $out
```

On success, `verified/` contains the tested ZIP, its SHA-256 and the UTF-8 notes. Keep only the evidence needed. The exporter is the sole packager.

## Rehearse on GitHub

After the workflow reaches the default branch, [dispatch it from main](https://cli.github.com/manual/gh_workflow_run) with an existing tag. This selects the workflow tools independently of the tagged app, including releases that predate automation.

```powershell
gh workflow run release-windows.yml --ref main -f tag=v1.7.0
```

Before and after the run, compare the tag, release ID, publication state, body and asset IDs, names and digests with `gh api 'repos/{owner}/{repo}/releases/tags/v1.7.0'`. Check the Actions log for the expected commit, installed test results and ZIP hash. Artifact transfer and the draft job must both be skipped. Dispatch cannot create or repair a draft.

## Prepare a release

1. Confirm the selected version, scope, clean main, remote and absence of a conflicting tag or release. In a separate preparation commit, match the version in `package.json`, both root version fields in `package-lock.json` and `release/release.json`.
2. **Scan locally before tagging.** The hosted runner has a different user name, Git identity and home directory. With `$exporter` set as above, run the pinned scanner from the clean release commit. Stop on errors or unexpected findings. Check images, binaries and files above 4 MB separately. Never override the scan.

   ```powershell
   $ErrorActionPreference = 'Stop'
   . ./release/installer-checks.ps1
   $script = Get-PinnedExporter $exporter
   pwsh -NoProfile -File $script -Project $PWD.Path -OutDir (Join-Path .scratch "scan-$([guid]::NewGuid())") -NoZip
   if ($LASTEXITCODE) { throw 'Local scan failed.' }
   ```

3. Save the complete annotation as UTF-8 Markdown outside the tracked tree. Start with `## DFDesigner vX.Y.Z Changelog`, include `## 更新内容` and put changes under each heading. End with a comparison link to the previous released tag. After authorization, create the annotated tag at the preparation commit with `git tag --annotate $tag --cleanup=verbatim --file $notesFile`. Preserve the headings and Unicode.
4. Check `Get-ReleaseInput $PWD.Path $tag` after dot-sourcing `./release/release-input.ps1`. Compare the returned notes with the file, allowing CRLF and final newlines. Push the approved branch and tag only with permission. Monitor the tag run through completion. The [draft command](https://cli.github.com/manual/gh_release_create) requires the existing tag. Leave the draft alone while the job runs.

## Recover from failure

- Check the failed step, remote tag object and commit, release state and asset digests before retrying. A lookup error gives no evidence of absence.
- If only drafting failed, [rerun failed jobs](https://cli.github.com/manual/gh_run_rerun) with `gh run rerun <run-id> --failed` while the original artifact is available (seven days). An identical draft needs no changes. A matching draft with zero assets receives only the missing ZIP. A new build can have a different digest due to timestamps and the build date.
- Stop on an expired artifact, a moved tag, a published release, duplicate drafts, conflicting notes or assets, or a partial upload that left a placeholder. Seek a separate decision before replacing anything. Never overwrite an asset automatically or move a tag to pick up a fix. [Reruns use the original revision](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs). Rehearse repaired tools on main before proposing a new tag.

## Publish and verify

Use `gh release view $tag --json tagName,isDraft,body,assets,url` to confirm the draft, exact bilingual annotation and single `dfdesigner-X.Y.Z.zip` asset. Check its SHA-256 against the successful tag build. Share the link and notes for approval. Once authorized, open the draft in GitHub and choose **Publish release**. Confirm the release is public, then [download the asset](https://cli.github.com/manual/gh_release_download) into a fresh folder. Set `$expectedHash` to the tested SHA-256 from that run.

```powershell
$name = "dfdesigner-$($tag.Substring(1)).zip"
$download = (New-Item -ItemType Directory -Path ".scratch/download-$([guid]::NewGuid())").FullName
gh release download $tag --pattern $name --dir $download
if ($LASTEXITCODE -or (Get-FileHash -LiteralPath "$download/$name").Hash -ne $expectedHash) {
    throw 'Release download failed verification.'
}
```

Report the public link and verified digest. On a mismatch, stop distribution and report the discrepancy.
