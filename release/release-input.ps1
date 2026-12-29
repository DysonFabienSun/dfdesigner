#requires -Version 7.4
# Shared by the read-only build and the draft job. Check names before using them as refs or paths.
function Assert-ReleaseTag([string] $Tag) {
    if ($Tag -cnotmatch '\Av(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\z') {
        throw 'Expected a tag of the form vX.Y.Z.'
    }
}

function New-TaggedCheckout([string] $Origin, [string] $Tag, [string] $Project) {
    Assert-ReleaseTag $Tag
    $PSNativeCommandUseErrorActionPreference = $true
    $ref = "refs/tags/$Tag"
    New-Item -ItemType Directory -Path $Project | Out-Null
    git init -q $Project
    # Fetch the annotated tag itself. A shallow checkout by commit alone can lose it.
    git -C $Project fetch -q --depth=1 --no-tags $Origin "${ref}:$ref"
    git -C $Project checkout -q --detach $ref
}

# DFCourier stops at the next H2 or rule, even if a later section repeats the title.
function Test-NotesSection([string[]] $Lines, [string] $TitlePattern) {
    $found = $false
    foreach ($line in $Lines) {
        if ($line -cmatch '^ *##\s') {
            if ($found) { break }
            $found = $line -cmatch $TitlePattern
        } elseif ($found -and $line -cmatch '\S') {
            # Only the first nonblank line matters. Three or more identical marks form a rule.
            return ($line -replace '\s', '') -cnotmatch '^([-_*])\1{2,}$'
        }
    }
    return $false
}

function Assert-ReleaseNotes([string] $Tag, [string] $Notes) {
    $lines = $Notes -split '\r?\n'
    $english = "DFDesigner $Tag Changelog"
    # Keep the required 更新内容 heading. DFCourier also recognizes an earlier 更新日志.
    if ($lines[0] -cnotmatch ('^##[ \t]+' + [regex]::Escape($english) + '[ \t]*$') -or
        -not ($lines -cmatch '^ *##\s.*更新内容') -or
        -not (Test-NotesSection $lines 'Changelog') -or
        -not (Test-NotesSection $lines '更新内容|更新日志')) {
        throw "Expected nonempty level-two sections for '$english' and '更新内容'."
    }
}

function Get-ReleaseInput([string] $Project, [string] $Tag) {
    Assert-ReleaseTag $Tag
    $PSNativeCommandUseErrorActionPreference = $true
    $ref = "refs/tags/$Tag"
    $object = git -C $Project rev-parse --verify $ref
    if ((git -C $Project cat-file -t $object) -cne 'tag') {
        throw 'Expected an annotated tag.'
    }
    $commit = git -C $Project rev-parse --verify "$object^{commit}"
    if ($commit -cne (git -C $Project rev-parse HEAD)) {
        throw 'The peeled commit differs from the checkout.'
    }

    $package = Get-Content -Raw -LiteralPath "$Project/package.json" | ConvertFrom-Json -AsHashtable
    $lock = Get-Content -Raw -LiteralPath "$Project/package-lock.json" | ConvertFrom-Json -AsHashtable
    $manifest = Get-Content -Raw -LiteralPath "$Project/release/release.json" | ConvertFrom-Json -AsHashtable
    $version = $Tag.Substring(1)
    foreach ($item in @($package, $lock, $lock.packages[''], $manifest)) {
        if ($item.version -isnot [string] -or $item.version -cne $version) {
            throw 'Version mismatch in package.json, package-lock.json or release/release.json.'
        }
    }

    # Read the immutable tag object, including blank lines and Unicode. Leave signatures out of the body.
    # PowerShell 7.4 redirects native stdout as bytes, independent of the console code page.
    $file = New-TemporaryFile
    try {
        git -C $Project cat-file tag $object > $file.FullName
        $raw = [Text.UTF8Encoding]::new($false, $true).GetString([IO.File]::ReadAllBytes($file.FullName)).Replace("`r`n", "`n")
    } finally {
        Remove-Item -LiteralPath $file.FullName
    }
    $headers, $notes = $raw -split "\n\n", 2
    if ($headers -cnotmatch "(?m)^tag $([regex]::Escape($Tag))$" -or $headers -cnotmatch '(?m)^type commit$') {
        throw 'Expected the named tag directly on a commit.'
    }
    $notes = ($notes -split '(?m)^-----BEGIN (?:PGP SIGNATURE|SSH SIGNATURE|SIGNED MESSAGE)-----$', 2)[0].TrimEnd("`n") + "`n"
    Assert-ReleaseNotes $Tag $notes
    [pscustomobject]@{ Tag = $Tag; Commit = $commit; Object = $object; Notes = $notes }
}
