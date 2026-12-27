[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Exe,
    [Parameter(Mandatory)] [string] $Destination,
    [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+$')] [string] $Version,
    [Parameter(Mandatory)] [ValidateSet('Shared', 'Bundled')] [string] $Layout
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$source = (Resolve-Path -LiteralPath $Exe).Path
$target = if ($Layout -eq 'Shared') { Join-Path $Destination "DFShell/$Version" } else { $Destination }

if (Test-Path -LiteralPath $target) { throw "Stage destination already exists: $target" }
$parent = Split-Path -Parent $target
if ($parent) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
$target = (New-Item -ItemType Directory -Path $target).FullName
Copy-Item -LiteralPath $source -Destination (Join-Path $target 'dfshell.exe')
foreach ($file in 'LICENSE-MIT', 'LICENSE-APACHE', 'README.md', 'SPEC.md', 'CONTRIBUTING.md') {
    Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $target
}
foreach ($example in 'python', 'node') {
    $exampleTarget = New-Item -ItemType Directory -Path (Join-Path $target "examples/$example") -Force
    $backend = if ($example -eq 'python') { 'server.py' } else { 'server.cjs' }
    foreach ($file in 'README.md', 'app.json', 'index.html', $backend) {
        Copy-Item -LiteralPath (Join-Path $repo "examples/$example/$file") -Destination $exampleTarget.FullName
    }
}
foreach ($directory in 'docs', 'schema') {
    New-Item -ItemType Directory -Path (Join-Path $target $directory) | Out-Null
}
foreach ($file in 'docs/manifest.md', 'docs/pinning.md', 'docs/window-qa.md', 'schema/manifest-v1.json') {
    Copy-Item -LiteralPath (Join-Path $repo $file) -Destination (Join-Path $target $file)
}
$target
