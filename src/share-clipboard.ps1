param(
  [Parameter(Mandatory)][string]$Target,
  [Parameter(Mandatory)][ValidateSet('html','png')][string]$Format
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
if ($Format -eq 'html') {
    $files = [System.Collections.Specialized.StringCollection]::new()
    $null = $files.Add($Target)
    [System.Windows.Forms.Clipboard]::SetFileDropList($files)
} else {
    Add-Type -AssemblyName System.Drawing
    $picture = [System.Drawing.Image]::FromFile($Target)
    try { [System.Windows.Forms.Clipboard]::SetImage($picture) }
    finally { $picture.Dispose() }
}
