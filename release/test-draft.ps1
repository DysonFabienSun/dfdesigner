# Dot-sourced by test-release.ps1 in the isolated fixture directory.
function Test-Draft {
    $folder = Join-Path $temp 'draft files'
    New-Item -ItemType Directory -Path $folder | Out-Null
    $filename = 'dfdesigner-2.3.4.zip'
    $notes = "## DFDesigner v2.3.4 Changelog`n`n- English`n`n## 更新内容`n`n- 中文`n"
    $cli = "$temp/fake-gh.ps1"
    # No GitHub authentication or executable is needed. Log every attempted mutation, even failed ones.
    Set-Content -LiteralPath $cli -Value @'
$case = Get-Content -Raw -LiteralPath "$PSScriptRoot/case.json" | ConvertFrom-Json -AsHashtable
Add-Content -LiteralPath "$PSScriptRoot/calls.log" -Value ($args -join '|')
if ($args[0] -eq 'release') {
    if ($case.failWrite) { exit 9 }
    exit 0
}
if ($args[0] -ne 'api') { throw 'Unexpected fake CLI command.' }
switch ($args[1]) {
    'repos/example/fixture/releases?per_page=100' {
        if (($args -join ' ') -notmatch ' --paginate --slurp$') { throw 'Incomplete lookup.' }
        if ($case.failList) { exit 7 }
        $case.list
    }
    'repos/example/fixture/git/ref/tags/v2.3.4' {
        if ($case.failRef) { exit 8 }
        @{ object = @{ type = 'tag'; sha = $case.tag } } | ConvertTo-Json -Compress
    }
    "repos/example/fixture/git/tags/$($case.tag)" {
        if ($case.tamper) { Set-Content -LiteralPath $case.tamper -Value 'changed during lookup' }
        @{ object = @{ type = 'commit'; sha = $case.commit } } | ConvertTo-Json -Compress
    }
    default { throw 'Unexpected endpoint.' }
}
exit 0
'@

    function Check-Draft([string] $Scenario, [string] $ErrorPattern = '', [string] $Mutation = '') {
        $zip = Join-Path $folder $filename
        $notesPath = Join-Path $folder 'notes.md'
        Set-Content -LiteralPath $zip -Value 'test archive'
        [IO.File]::WriteAllText("$folder/notes.md", $notes)
        $hash = (Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
        Set-Content -LiteralPath "$folder/SHA256.txt" -Value "$hash  $filename"
        $params = @{
            EventName = 'push'; Repository = 'example/fixture'; Tag = 'v2.3.4'
            Commit = '1' * 40; TagObject = '2' * 40; Artifact = $folder; ArchiveHash = $hash
            NotesHash = (Get-FileHash -LiteralPath "$folder/notes.md").Hash
            Cli = $cli
        }
        $case = @{
            tag = $params.TagObject; commit = $params.Commit
            failList = $false; failRef = $false; failWrite = $false; tamper = ''
        }
        $asset = @{ name = $filename; state = 'uploaded'; digest = "sha256:$hash" }
        $draft = @{
            tag_name = 'v2.3.4'; name = 'DFDesigner v2.3.4'; draft = $true; prerelease = $false
            body = $notes.Replace("`n", "`r`n").TrimEnd(); assets = @($asset)
        }
        $entries = @($draft)
        switch ($Scenario) {
            'rehearsal' { $params.EventName = 'workflow_dispatch' }
            'fresh' { $entries = @() }
            'matching' {}
            'incomplete' { $draft.assets = @() }
            'published' { $draft.draft = $false; $draft.assets = @() }
            'conflicting notes' { $draft.body += ' different' }
            'conflicting title' { $draft.name = 'other' }
            'conflicting digest' { $asset.digest = 'sha256:abcd' }
            'conflicting name' { $asset.name = 'other.zip' }
            'upload failed' { $asset.state = 'starter' }
            'extra asset' { $draft.assets += $asset }
            'ambiguous' { $entries += $draft }
            'failed lookup' { $case.failList = $true }
            'malformed lookup' { $case.list = '[{}]' }
            'malformed draft' { $draft.prerelease = $null; $draft.assets = @() }
            'failed ref' { $case.failRef = $true }
            'moved tag' { $case.tag = '3' * 40 }
            'moved commit' { $case.commit = '4' * 40 }
            'bad tag' { $params.Tag = '--bad' }
            'bad notes' { Add-Content -LiteralPath "$folder/notes.md" -Value 'changed' }
            'bad checksum' { Set-Content -LiteralPath "$folder/SHA256.txt" -Value 'changed' }
            'bad archive' { Add-Content -LiteralPath $zip -Value 'changed' }
            'late tampering' { $case.tamper = $zip; $draft.assets = @() }
            'failed upload' { $case.failWrite = $true; $draft.assets = @() }
            default { throw "Unknown case $Scenario" }
        }
        if (!$case.Contains('list')) {
            # The relevant release is on page two.
            $case.list = '[[{"tag_name":"v1.0.0"}],' + (ConvertTo-Json -InputObject $entries -Depth 6 -Compress) + ']'
        }
        $case | ConvertTo-Json | Set-Content -LiteralPath "$temp/case.json"
        Set-Content -LiteralPath "$temp/calls.log" -Value '' -NoNewline
        $run = { & "$PSScriptRoot/draft.ps1" @params }
        if ($ErrorPattern) { Expect-Failure $ErrorPattern $run } else { & $run }
        $calls = @(Get-Content -LiteralPath "$temp/calls.log")
        if ($Scenario -eq 'rehearsal' -and $calls.Count) { throw 'Rehearsal contacted GitHub.' }
        $writes = @($calls | Where-Object { $_ -notlike 'api|*' })
        $expected = switch ($Mutation) {
            'create' { "release|create|v2.3.4|$zip|--repo|example/fixture|--title|DFDesigner v2.3.4|--verify-tag|--draft|--notes-file|$notesPath" }
            'upload' { "release|upload|v2.3.4|$zip|--repo|example/fixture" }
            default { '' }
        }
        if (($writes -join ';') -cne $expected) { throw "Unexpected mutations for $Scenario ($writes)." }
        Write-Host "Fake CLI passed $Scenario ($($writes.Count) mutations)."
    }

    Check-Draft rehearsal
    Check-Draft fresh '' create
    Check-Draft matching
    Check-Draft incomplete '' upload
    Check-Draft published 'published'
    Check-Draft 'conflicting notes' 'Conflicting draft title'
    Check-Draft 'conflicting title' 'Conflicting draft title'
    Check-Draft 'conflicting digest' 'Conflicting draft asset'
    Check-Draft 'conflicting name' 'Conflicting draft asset'
    Check-Draft 'upload failed' 'Conflicting draft asset'
    Check-Draft 'extra asset' 'Unexpected draft assets'
    Check-Draft ambiguous 'Multiple releases'
    Check-Draft 'failed lookup' 'CLI failed \(7\)'
    Check-Draft 'malformed lookup' 'Invalid release page'
    Check-Draft 'malformed draft' 'Conflicting draft title'
    Check-Draft 'failed ref' 'CLI failed \(8\)'
    Check-Draft 'moved tag' 'Remote tag changed'
    Check-Draft 'moved commit' 'Remote commit changed'
    Check-Draft 'bad tag' 'form vX.Y.Z'
    Check-Draft 'bad notes' 'checksum mismatch'
    Check-Draft 'bad checksum' 'checksum mismatch'
    Check-Draft 'bad archive' 'checksum mismatch'
    Check-Draft 'late tampering' 'checksum mismatch'
    Check-Draft 'failed upload' 'CLI failed \(9\)' upload
}
