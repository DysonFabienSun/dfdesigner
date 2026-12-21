# Run from the project root with PowerShell 7. The shared exporter has no
# staging hook. Add the cleanup call to a private copy before its scan.
param([switch]$Publish)
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
$out = Join-Path $project ('.scratch/{0:yyyy-MM-dd}-release' -f (Get-Date))
New-Item -ItemType Directory -Force $out | Out-Null
$source = Get-Content "$HOME/.codex/skills/dfs-release-zip/export-release.ps1" -Raw
$marker = '# --- bundles:'
if ($source.Split($marker).Count -ne 2) { throw 'Review the staging point in the shared exporter.' }
$runner = Join-Path $out 'export-clean.ps1'
$source.Replace($marker, '& "$Project/release/clean.ps1" $stage' + "`n" + $marker) | Set-Content $runner
& $runner -Project $project -OutDir $out -Publish:$Publish
