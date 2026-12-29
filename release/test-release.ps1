#requires -Version 7.4
param([string] $ExporterRepo = $env:DFD_EXPORTER_REPO)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-StrictMode -Version Latest
. "$PSScriptRoot/release-input.ps1"
. "$PSScriptRoot/installer-checks.ps1"
. "$PSScriptRoot/test-draft.ps1"

function Expect-Failure([string] $Pattern, [scriptblock] $Action) {
    try { & $Action }
    catch {
        if ($_.Exception.Message -notmatch $Pattern) { throw }
        Write-Host "Rejected as expected ($Pattern)."
        return
    }
    throw "Expected an error matching '$Pattern'."
}

function Test-ReleaseInput {
    $repo = "$temp/fixture"
    git init --quiet $repo
    git -C $repo config user.name 'Release Tester'
    git -C $repo config user.email 'tester@example.invalid'
    New-Item -ItemType Directory "$repo/release" | Out-Null
    $tag = 'v2.3.4'
    $notes = "## DFDesigner $tag Changelog`n`n- Unicode → café`n`n## 更新内容`n`n- 中文`n"
    function New-TestTag([string] $Body) {
        [IO.File]::WriteAllText("$temp/body.md", $Body)
        git -C $repo tag -a $tag --cleanup=verbatim -F "$temp/body.md"
    }
    function Write-Versions([string] $Wrong) {
        $values = @{ package = '2.3.4'; lock = '2.3.4'; root = '2.3.4'; manifest = '2.3.4' }
        if ($Wrong) { $values[$Wrong] = '2.3.5' }
        @{ version = $values.package } | ConvertTo-Json | Set-Content "$repo/package.json"
        @{ version = $values.manifest } | ConvertTo-Json | Set-Content "$repo/release/release.json"
        @{ version = $values.lock; packages = @{ '' = @{ version = $values.root } } } |
            ConvertTo-Json | Set-Content "$repo/package-lock.json"
    }
    Write-Versions
    git -C $repo add .
    git -C $repo commit -qm 'Test release'
    foreach ($bad in @('2.3.4', 'V2.3.4', 'v2.03.4', 'v2.3', 'v2.3.4-rc', '--help', "v2.3.4`n", 'v2.3.٤')) {
        Expect-Failure 'form vX.Y.Z' { Get-ReleaseInput $repo $bad }
    }
    git -C $repo tag $tag
    Expect-Failure 'annotated tag' { Get-ReleaseInput $repo $tag }
    git -C $repo tag -d $tag | Out-Null
    foreach ($bad in @("## 更新内容`n- 中文", "## DFDesigner $tag Changelog`n- English",
            $notes.Replace('## 更新内容', '### 更新内容'), $notes.Replace('- 中文', ''), $notes.Replace($tag, 'v2.3.5'))) {
        New-TestTag $bad
        Expect-Failure 'level-two sections' { Get-ReleaseInput $repo $tag }
        git -C $repo tag -d $tag | Out-Null
    }
    # DFCourier displays only the first matching section, up to another H2 or a rule.
    foreach ($bad in @(
        $notes.Replace('- Unicode → café', '---'),
        $notes.Replace('- 中文', "* * *`n`nFull Changelog: comparison"),
        $notes.Replace('- 中文', "  ## Install`n- Instructions"),
        $notes.Replace('- 中文', "## 更新内容`n- 中文"),
        $notes.Replace('- 中文', "_ _ _`n- 中文"),
        $notes.Replace('## 更新内容', "  ## 更新日志`n`n## 更新内容")
    )) {
        Expect-Failure 'level-two sections' { Assert-ReleaseNotes $tag $bad }
    }
    $notes = "## DFDesigner $tag Changelog`n`n### Fixes`n- Unicode → café`n`n---`n`n## 更新内容`n`n- 中文`n"
    New-TestTag $notes
    $release = Get-ReleaseInput $repo $tag
    if ($release.Notes -cne $notes -or $release.Commit -cne (git -C $repo rev-parse HEAD) -or
        $release.Object -cne (git -C $repo rev-parse "refs/tags/$tag")) { throw 'Tag metadata changed.' }
    foreach ($wrong in 'package', 'lock', 'root', 'manifest') {
        Write-Versions $wrong
        Expect-Failure 'version mismatch' { Get-ReleaseInput $repo $tag }
    }
    Write-Versions
    git -C $repo commit -q --allow-empty -m 'Wrong commit'
    Expect-Failure 'peeled commit' { Get-ReleaseInput $repo $tag }
    Write-Host 'Tag, notes and version checks passed.'
}

function Test-Installer {
    if (!$ExporterRepo) {
        $ExporterRepo = "$temp/exporter"
        git init -q $ExporterRepo
        git -C $ExporterRepo fetch -q --depth=1 --no-tags https://github.com/DysonFabienSun/dfdesign.git c8b617d1501e6224d874a869f0342a52ebad32a5
        git -C $ExporterRepo checkout -q --detach FETCH_HEAD
    }
    $project = "$temp/tagged"
    New-TaggedCheckout (Split-Path $PSScriptRoot) 'v1.7.0' $project
    $out = "$temp/build"
    pwsh -NoProfile -File "$PSScriptRoot/build-installer.ps1" -Project $project -Tag v1.7.0 -ExporterRepo $ExporterRepo -OutputDirectory $out
    $install = "$out/Installed copy/dfdesigner-1.7.0"
    $guide = "$install/guide/en/guide.html"
    $original = [IO.File]::ReadAllBytes($guide)
    Remove-Item -LiteralPath $guide
    Expect-Failure 'Missing guide/en' { Assert-Installation $project $install '1.7.0' }
    [IO.File]::WriteAllBytes($guide, $original)
    Set-Content -LiteralPath "$install/dfshell/dfshell.exe" -Value 'altered fixture'
    Expect-Failure 'DFShell checksum mismatch' { Assert-Installation $project $install '1.7.0' }
}

$parent = $env:DFS_TEST_TEMP ?? [IO.Path]::GetTempPath()
$temp = (New-Item -ItemType Directory -Path (Join-Path $parent "release-$([guid]::NewGuid())")).FullName
try {
    # Never inherit a Git directory, credentials, hooks or signing settings from the calling shell.
    Get-ChildItem Env:GIT_* | Remove-Item
    $env:GIT_CONFIG_NOSYSTEM = '1'
    $env:GIT_CONFIG_GLOBAL = "$temp/gitconfig"
    git config --file $env:GIT_CONFIG_GLOBAL core.autocrlf true
    Test-ReleaseInput
    Test-Installer
    Test-Draft
} finally {
    Remove-Item -LiteralPath $temp -Recurse -Force
}
