[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Exe,
    [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+$')] [string] $Version,
    [Parameter(Mandatory)] [string] $OutputDir
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/release-common.ps1"
$out = (New-Item -ItemType Directory -Path $OutputDir -Force).FullName
$zip = Join-Path $out "dfshell-$Version-windows-x64.zip"
$sums = Join-Path $out 'SHA256SUMS.txt'
if ((Test-Path -LiteralPath $zip) -or (Test-Path -LiteralPath $sums)) {
    throw "Release files already exist in $out"
}
$stage = & "$PSScriptRoot/stage.ps1" -Exe $Exe -Destination (Join-Path $out 'files') -Version $Version -Layout Bundled
[IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [IO.Compression.CompressionLevel]::Optimal, $false)
Write-ChecksumManifest @($zip) $sums
Write-Output "Packaged $zip"
Write-Output "Wrote $sums"
