$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/release-common.ps1"

function Assert([bool] $condition, [string] $message) {
    if (!$condition) { throw $message }
}

function Assert-Rejected([scriptblock] $test, [string] $Expected) {
    try {
        & $test
    } catch {
        Assert ($_.Exception.Message -match $Expected) "Unexpected rejection: $_"
        return
    }
    throw 'Invalid release metadata was accepted.'
}

$repo = Split-Path $PSScriptRoot
$root = (New-Item -ItemType Directory -Force -Path (Join-Path $repo ".scratch/2026-12-14-001-host-qa/package-$([guid]::NewGuid().ToString('N').Substring(0,8))")).FullName
$version = (Get-CargoPackage).version
$tag = "v$version"
$commit = '0123456789012345678901234567890123456789'
$notes = "Fixture release notes$([char]10)$([char]10)- A synthetic change"
Assert-ReleaseTag $tag $version 'tag' $commit $commit $notes
Assert-Rejected { Assert-ReleaseTag $tag $version 'commit' $commit $commit $notes } 'annotated'
Assert-Rejected { Assert-ReleaseTag 'v999.0.0' $version 'tag' $commit $commit $notes } 'does not match'
Assert-Rejected { Assert-ReleaseTag $tag $version 'tag' $commit 'other-commit' $notes } 'checked-out commit'
Assert-Rejected { Assert-ReleaseTag $tag $version 'tag' $commit $commit '' } 'no notes'
Write-Output 'Accepted matching annotated metadata. Rejected lightweight, wrong version, wrong commit and empty notes.'

$fixture = Join-Path $root 'dfshell.exe'
[IO.File]::WriteAllBytes($fixture, [Text.Encoding]::ASCII.GetBytes('abc'))
$known = Join-Path $root 'known-checksum.txt'
Write-ChecksumManifest @($fixture) $known
$knownLine = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  dfshell.exe'
Assert ((Get-Content -LiteralPath $known) -ceq $knownLine) 'Known SHA-256 fixture differed.'

$out = Join-Path $root 'dist'
& "$PSScriptRoot/build-release.ps1" -Exe $fixture -Version $version -OutputDir $out
$zip = Join-Path $out "dfshell-$version-windows-x64.zip"
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    $entries = @($archive.Entries | Where-Object Name | ForEach-Object { $_.FullName.Replace('\','/') } | Sort-Object)
    $expected = @(
        'CONTRIBUTING.md', 'LICENSE-APACHE', 'LICENSE-MIT', 'README.md', 'SPEC.md', 'dfshell.exe',
        'docs/manifest.md', 'docs/pinning.md', 'docs/window-qa.md', 'schema/manifest-v1.json',
        'examples/node/README.md', 'examples/node/app.json', 'examples/node/index.html', 'examples/node/server.cjs',
        'examples/python/README.md', 'examples/python/app.json', 'examples/python/index.html', 'examples/python/server.py'
    ) | Sort-Object
    Assert (!(Compare-Object $expected $entries -CaseSensitive)) "Incorrect ZIP file list: $entries"
} finally {
    $archive.Dispose()
}
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Assert ((Get-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt')) -ceq "$hash  $(Split-Path -Leaf $zip)") 'ZIP checksum differed.'
$schema = Get-Content "$out/files/schema/manifest-v1.json" -Raw | ConvertFrom-Json
Assert ($schema.properties.version.const -eq 1 -and $schema.properties.window.properties.titleBar.enum -contains 'html') 'Staged manifest schema is incomplete.'
Write-Output "Verified $($entries.Count) ZIP input files, schema and matching SHA-256 checksums. Evidence: $root"
