param(
    [string] $Path = (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\DFSuite\DFDesigner.lnk')
)

$ErrorActionPreference = 'Stop'
$shortcutPath = [IO.Path]::GetFullPath($Path, $PWD.Path)
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$node = (Get-Command node).Source
. (Join-Path $repo 'src\shell-identity.ps1')
$shellIdentity = Get-DfdShellIdentity $node $repo
# A copy on another port has its own window ID.
$configUrl = ([Uri] (Join-Path $repo 'src\config.mjs')).AbsoluteUri
$shellIdentity.Id = & $node --input-type=module -e 'const { APP_ID } = await import(process.argv[1]); console.log(APP_ID)' $configUrl
if (-not $shellIdentity.Id) { throw 'Could not read the DFDesigner window ID.' }

$shortcutSource = @'
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

public static class DfdShortcutIdentity
{
    public static void Write(string path, string id)
    {
        // The shell link exposes both its file persistence and its property store.
        var shellLinkType = Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046"));
        var link = Activator.CreateInstance(shellLinkType);
        try
        {
            var file = (IPersistFile)link;
            const int STGM_READWRITE = 2;
            file.Load(path, STGM_READWRITE);
            DfdAppProperties.Write((IDfdPropertyStore)link, DfdAppProperties.AppId, id);
            file.Save(path, true);
        }
        finally { Marshal.ReleaseComObject(link); }
    }
}
'@
Add-Type -TypeDefinition ($shortcutSource + "`n" + $dfdPropertyStoreSource)

[void] [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($shortcutPath))
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $shellIdentity.Launcher
$shortcut.Arguments = $shellIdentity.Arguments
$shortcut.WorkingDirectory = $repo
$shortcut.IconLocation = $shellIdentity.IconResource
$shortcut.Description = $shellIdentity.Name
$shortcut.Save()
[DfdShortcutIdentity]::Write($shortcutPath, $shellIdentity.Id)
