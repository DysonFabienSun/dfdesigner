# Refreshes the bundled dfshell/ folder from a DFShell build and the commit it was built from.
#   pwsh release/update-dfshell.ps1 -Build <folder with dfshell.exe> -Repo <DFShell repository> -Ref <commit>
param(
    [Parameter(Mandatory)] [string] $Build,
    [Parameter(Mandatory)] [string] $Repo,
    [Parameter(Mandatory)] [string] $Ref
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$target = Join-Path (Split-Path $PSScriptRoot) 'dfshell'
$source = Join-Path $target 'source'
$commit = git -C $Repo rev-parse --short=7 "$Ref^{commit}"
$tar = New-TemporaryFile
try {
    git -C $Repo archive --format=tar -o $tar.FullName $commit
    if (Test-Path -LiteralPath $source) { Remove-Item -LiteralPath $source -Recurse -Force }
    [void] (New-Item -ItemType Directory -Force -Path $source)
    # Windows tar: Git Bash's tar reads D: as a remote host.
    & "$env:SystemRoot\System32\tar.exe" -xf $tar.FullName -C $source
} finally {
    Remove-Item -LiteralPath $tar.FullName
}
foreach ($file in 'dfshell.exe', 'LICENSE-APACHE', 'LICENSE-MIT') {
    Copy-Item -LiteralPath (Join-Path $Build $file) -Destination $target -Force
}
$hash = (Get-FileHash -LiteralPath (Join-Path $target 'dfshell.exe') -Algorithm SHA256).Hash
Set-Content -LiteralPath (Join-Path $target 'SHA256.txt') -Value "$hash  dfshell.exe", "Built from source commit $commit"
Write-Host "dfshell/ now holds $commit ($hash)"
