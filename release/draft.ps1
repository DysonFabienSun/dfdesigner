#requires -Version 7.4
param(
    [Parameter(Mandatory)] [ValidateSet('push', 'workflow_dispatch')] [string] $EventName,
    [Parameter(Mandatory)] [string] $Repository,
    [Parameter(Mandatory)] [string] $Tag,
    [Parameter(Mandatory)] [string] $Commit,
    [Parameter(Mandatory)] [string] $TagObject,
    [Parameter(Mandatory)] [string] $Artifact,
    [Parameter(Mandatory)] [string] $ArchiveHash,
    [Parameter(Mandatory)] [string] $NotesHash,
    [string] $Cli = 'gh'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-StrictMode -Version Latest
. "$PSScriptRoot/release-input.ps1"

Assert-ReleaseTag $Tag
if ($EventName -cne 'push') { return }
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
if ($Repository -cnotmatch '\A[\w.-]+/[\w.-]+\z' -or $Commit -cnotmatch '\A[0-9a-f]{40}\z' -or
    $TagObject -cnotmatch '\A[0-9a-f]{40}\z') { throw 'Invalid repository or revision.' }

function Invoke-GitHub {
    & $Cli @args
    if ($LASTEXITCODE -ne 0) { throw "GitHub CLI failed ($LASTEXITCODE)." }
}

function Read-Api {
    $raw = (Invoke-GitHub api @args) -join "`n"
    return ,(ConvertFrom-Json -InputObject $raw -AsHashtable -NoEnumerate)
}

$filename = "dfdesigner-$($Tag.Substring(1)).zip"
$zip = Join-Path $Artifact $filename
$notesPath = Join-Path $Artifact 'notes.md'
$notes = Get-Content -Raw -Encoding utf8 -LiteralPath $notesPath
Assert-ReleaseNotes $Tag $notes

function Assert-Artifact {
    if ((Get-FileHash -LiteralPath $notesPath).Hash -ne $NotesHash -or
        (Get-FileHash -LiteralPath $zip).Hash -ne $ArchiveHash -or
        (Get-Content -Raw -LiteralPath "$Artifact/SHA256.txt").TrimEnd() -cne "$($ArchiveHash.ToLowerInvariant())  $filename") {
        throw 'Artifact checksum mismatch.'
    }
}

Assert-Artifact
$api = "repos/$Repository"
$ref = Read-Api "$api/git/ref/tags/$Tag"
if ($ref.object.type -isnot [string] -or $ref.object.type -cne 'tag' -or
    $ref.object.sha -isnot [string] -or $ref.object.sha -cne $TagObject) { throw 'Remote tag changed.' }
$remote = Read-Api "$api/git/tags/$TagObject"
if ($remote.object.type -isnot [string] -or $remote.object.type -cne 'commit' -or
    $remote.object.sha -isnot [string] -or $remote.object.sha -cne $Commit) { throw 'Remote commit changed.' }

# A lookup by tag alone can miss drafts. Only an authenticated, complete listing can establish absence.
$pages = Read-Api "$api/releases?per_page=100" --paginate --slurp
if ($pages -isnot [array] -or !$pages.Count) { throw 'Invalid release listing.' }
$existing = @(
    foreach ($page in $pages) {
        if ($page -isnot [array]) { throw 'Invalid release page.' }
        foreach ($item in $page) {
            if ($item.tag_name -isnot [string] -or !$item.tag_name) { throw 'Missing tag in release listing.' }
            if ($item.tag_name -ceq $Tag) { $item }
        }
    }
)
if ($existing.Count -gt 1) { throw 'Multiple releases for this tag.' }

$title = "DFDesigner $Tag"
$complete = $false
if ($existing.Count) {
    $release = $existing[0]
    if ($release.draft -isnot [bool] -or !$release.draft) { throw 'Release is published or not confirmed as a draft.' }
    if ($release.prerelease -isnot [bool] -or $release.prerelease -or
        $release.name -isnot [string] -or $release.name -cne $title -or $release.body -isnot [string] -or
        $release.body.Replace("`r`n", "`n").TrimEnd("`n") -cne $notes.TrimEnd("`n")) {
        throw 'Conflicting draft title, type or notes.'
    }
    if ($release.assets -isnot [array] -or $release.assets.Count -gt 1) { throw 'Unexpected draft assets.' }
    if ($release.assets.Count) {
        $asset = $release.assets[0]
        if ($asset.name -cne $filename -or $asset.state -cne 'uploaded' -or $asset.digest -ne "sha256:$ArchiveHash") {
            throw 'Conflicting draft asset.'
        }
        $complete = $true
    }
}

Assert-Artifact
if ($complete) {
    Write-Host "Matching draft already exists for $Tag."
} elseif ($existing.Count) {
    Invoke-GitHub release upload $Tag $zip --repo $Repository
} else {
    Invoke-GitHub release create $Tag $zip --repo $Repository --title $title --verify-tag --draft --notes-file $notesPath
}
