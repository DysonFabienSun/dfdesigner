function Get-CargoPackage {
    $info = cargo metadata --locked --offline --no-deps --format-version 1 | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Could not read Cargo metadata.' }
    $package = @($info.packages | Where-Object name -CEQ 'dfshell')
    if ($package.Count -ne 1) { throw 'Expected one dfshell Cargo package.' }
    return $package[0]
}

function Assert-ReleaseTag([string] $Tag, [string] $Version, [string] $Type, [string] $TaggedCommit, [string] $Head, [string] $Notes) {
    if ($Tag -cnotmatch '^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') {
        throw "Expected a tag of the form vX.Y.Z, got $Tag"
    }
    if ($Tag -cne "v$Version") { throw "Tag $Tag does not match Cargo version $Version" }
    if ($Type -cne 'tag') { throw "Release tag $Tag must be annotated." }
    if (!$Head -or $TaggedCommit -cne $Head) { throw "Release tag $Tag must point to the checked-out commit." }
    if ([string]::IsNullOrWhiteSpace($Notes)) { throw "Release tag $Tag has no notes." }
}

function Write-ChecksumManifest([string[]] $Files, [string] $Destination) {
    $entries = foreach ($file in $Files) {
        $digest = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
        "$digest  $(Split-Path -Leaf $file)"
    }
    [IO.File]::WriteAllLines($Destination, $entries, [Text.UTF8Encoding]::new($false))
}
