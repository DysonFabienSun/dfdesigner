param(
    [string] $Path = (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\DFDesigner.lnk')
)

$ErrorActionPreference = 'Stop'
$shortcutPath = [IO.Path]::GetFullPath($Path, $PWD.Path)
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$node = (Get-Command node).Source
$cli = Join-Path $repo 'bin\dfd.mjs'
$icon = Join-Path $repo 'assets\icon\dfdesigner.ico'

[void] [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($shortcutPath))
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = 'C:\Windows\System32\conhost.exe'
$shortcut.Arguments = "--headless `"$node`" `"$cli`" open"
$shortcut.WorkingDirectory = $repo
$shortcut.IconLocation = "$icon,0"
$shortcut.Description = 'DFDesigner'
$shortcut.Save()
