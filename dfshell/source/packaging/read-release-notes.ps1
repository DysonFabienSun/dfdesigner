[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Tag,
    [Parameter(Mandatory)] [string] $OutputFile
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/release-common.ps1"
if ($Tag -cnotmatch '^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') {
    throw "Expected a tag of the form vX.Y.Z, got $Tag"
}

$ref = "refs/tags/$Tag"
$type = git cat-file -t $ref
$head = git rev-parse HEAD
$tagged = git rev-parse "$ref^{commit}"
$notes = ((git for-each-ref '--format=%(contents)' $ref) -join [char]10).TrimEnd()
$signature = ((git for-each-ref '--format=%(contents:signature)' $ref) -join [char]10).TrimEnd()
if ($signature -and $notes.EndsWith($signature, [StringComparison]::Ordinal)) {
    $notes = $notes.Substring(0, $notes.Length - $signature.Length).TrimEnd()
}
$package = Get-CargoPackage
Assert-ReleaseTag $Tag $package.version $type $tagged $head $notes
[IO.File]::WriteAllText([IO.Path]::GetFullPath($OutputFile), ($notes.TrimEnd() + [char]10), [Text.UTF8Encoding]::new($false))
Write-Output $package.version
