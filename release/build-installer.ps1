#requires -Version 7.4
param(
    [Parameter(Mandatory)] [string] $Tag,
    [Parameter(Mandatory)] [string] $Project,
    [Parameter(Mandatory)] [string] $ExporterRepo,
    [Parameter(Mandatory)] [string] $OutputDirectory
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-StrictMode -Version Latest
. "$PSScriptRoot/release-input.ps1"
. "$PSScriptRoot/installer-checks.ps1"

$Project = (Resolve-Path -LiteralPath $Project).Path
$release = Get-ReleaseInput $Project $Tag
$version = $Tag.Substring(1)
$manifest = Get-Content -LiteralPath "$Project/release/release.json" -Raw | ConvertFrom-Json -AsHashtable
if ($manifest.name -cne 'dfdesigner' -or $manifest.adapt -cne 'release/ADAPT.md' -or
    $manifest.agentStart -cne 'release/AGENT-START.md' -or $manifest.Contains('bundles')) {
    throw 'Expected the DFDesigner manifest with tracked installer text and DFShell.'
}
git -C $Project diff --exit-code --quiet HEAD --
$exporter = Get-PinnedExporter (Resolve-Path -LiteralPath $ExporterRepo).Path
if ((node --version) -notmatch '^v24\.') { throw 'Use Node 24.' }

# Never reuse a stage, extracted tree or artifact left by an earlier run.
$out = (New-Item -ItemType Directory -Path $OutputDirectory).FullName
pwsh -NoProfile -File $exporter -Project $Project -OutDir "$out/stage"
$root = "dfdesigner-$version"
$zip = "$out/stage/$root.zip"
$hash = (Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
$destination = "$out/Installed copy"
Expand-Installer $Project $zip $destination $manifest
$install = "$destination/$root"
Assert-Installation $Project $install $version

Push-Location -LiteralPath $install
try {
    Write-Host "Testing extracted copy in $PWD"
    $env:DFD_DATA_DIR = "$out/test-data"
    $env:DFD_PORT = '49870'
    $env:DFD_BOARD_PORT = '49871'
    $env:DFD_EXTERNAL_OPEN_LOG = "$out/external.log"
    $env:DFD_DFSHELL_APP_ID = "DFDesigner.Test.$([guid]::NewGuid().ToString('N'))"
    npm ci --no-audit --no-fund --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    node --test tests/index.js
} finally {
    Pop-Location
}

if ((Get-FileHash -LiteralPath $zip).Hash -ne $hash) { throw 'ZIP changed during testing.' }
$verified = (New-Item -ItemType Directory -Path "$out/verified").FullName
Copy-Item -LiteralPath $zip -Destination $verified
[IO.File]::WriteAllText("$verified/notes.md", $release.Notes)
Set-Content -LiteralPath "$verified/SHA256.txt" -Value "$hash  $root.zip"
Write-Host "Verified $root.zip SHA-256 $hash"
