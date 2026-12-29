function Get-PinnedExporter([string] $Repo) {
    $pin = 'c8b617d1501e6224d874a869f0342a52ebad32a5'
    $blob = '4509403c925022544ced0b663ceda3e66f813fa8'
    $path = 'skills/dfs-agent-installer/scripts/export-zip.ps1'
    # hash-object applies the checkout's text normalization, including CRLF on Windows.
    if ((git -C $Repo rev-parse HEAD) -cne $pin -or
        (git -C $Repo rev-parse "HEAD:$path") -cne $blob -or
        (git -C $Repo hash-object "--path=$path" $path) -cne $blob) {
        throw 'Unexpected DFDesign commit or exporter blob.'
    }
    Write-Host "Verified DFDesign $pin, exporter $blob."
    Join-Path $Repo $path
}

function Expand-Installer([string] $Project, [string] $Zip, [string] $Destination, $Manifest) {
    $root = [IO.Path]::GetFileNameWithoutExtension($Zip)
    $expected = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $paths = @($Manifest.include)
    if ($Manifest.Contains('exclude')) { $paths += $Manifest.exclude | ForEach-Object { ":(exclude)$_" } }
    foreach ($file in (git -C $Project -c core.quotepath=false ls-files -- @paths)) {
        if ($file -match '^(plans|release|\.github)/|(^|/)(AGENTS(\.local)?\.md|ADAPT\.md|CLAUDE\.md|config\.local\.json|selections\.yaml|\.env|\.git|\.dfd|\.scratch|\.cache|node_modules)(/|$)') {
            throw "Developer or local file selected for delivery: $file"
        }
        [void] $expected.Add("$root/$file")
    }
    foreach ($file in 'ADAPT.md', 'AGENTS.md', 'CLAUDE.md', 'RELEASE.txt') {
        [void] $expected.Add("$root/$file")
    }

    $count = $expected.Count
    $directories = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($name in $expected) {
        for ($i = $name.IndexOf('/'); $i -ge 0; $i = $name.IndexOf('/', $i + 1)) {
            [void] $directories.Add($name.Substring(0, $i + 1))
        }
    }
    $archive = [IO.Compression.ZipFile]::OpenRead($Zip)
    try {
        foreach ($entry in $archive.Entries) {
            $name = $entry.FullName.Replace('\', '/')
            if ($directories.Contains($name)) { continue }
            if (-not $expected.Remove($name)) { throw "Unexpected or duplicate ZIP entry: $name" }
        }
        if ($expected.Count) { throw "ZIP missing: $($expected -join ', ')" }
        [IO.Compression.ZipFileExtensions]::ExtractToDirectory($archive, $Destination)
    } finally {
        $archive.Dispose()
    }
    Write-Host "Verified $count files against the manifest and extracted $root."
}

function Assert-Installation([string] $Project, [string] $Install, [string] $Version) {
    foreach ($file in 'guide/en/guide.html', 'guide/zh-CN/guide.html', 'skills/dfdesigner/SKILL.md',
             'package.json', 'package-lock.json', 'tests/index.js') {
        if (!(Test-Path -LiteralPath "$Install/$file" -PathType Leaf)) { throw "Missing $file" }
    }
    foreach ($file in 'ADAPT.md', 'AGENTS.md') {
        $source = $file -ceq 'ADAPT.md' ? 'ADAPT.md' : 'AGENT-START.md'
        if ((Get-FileHash -LiteralPath "$Install/$file").Hash -ne (Get-FileHash -LiteralPath "$Project/release/$source").Hash) {
            throw "Unexpected installer text in $file"
        }
    }
    if ((Get-Content -Raw -LiteralPath "$Install/ADAPT.md") -cnotmatch '(?m)^### If DFDesigner is already installed\r?$' -or
        (Get-Content -Raw -LiteralPath "$Install/CLAUDE.md").TrimEnd() -cne '@AGENTS.md') {
        throw 'Missing update heading or compatibility pointer.'
    }
    $commit = git -C $Project rev-parse --short HEAD
    $info = Get-Content -LiteralPath "$Install/RELEASE.txt"
    if ($info.Count -ne 3 -or $info[0] -cne "dfdesigner $Version" -or $info[1] -cne "commit: $commit" -or
        $info[2] -cnotmatch '^built: [0-9]{4}-[0-9]{2}-[0-9]{2}$') {
        throw 'Invalid RELEASE.txt.'
    }
    $hash = (Get-FileHash -LiteralPath "$Install/dfshell/dfshell.exe").Hash
    if ((Get-Content -LiteralPath "$Install/dfshell/SHA256.txt" -TotalCount 1) -ne "$hash  dfshell.exe") {
        throw 'DFShell checksum mismatch.'
    }
    Write-Host "Verified installer text, update heading, guide, skill, commit $commit and DFShell $hash."
}
