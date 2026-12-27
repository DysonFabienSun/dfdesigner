# Pinning and Windows shortcuts

Each app chooses a specific DFShell executable. Unpack a shared build into a versioned directory such as `C:\Tools\DFShell\0.1.0`, or bundle the executable with the app such as `MyApp\host\dfshell.exe`. Record the exact executable path in the app's launcher or installer. Leave older directories available as long as installed apps reference them.

The Windows x64 package links the WebView2 loader and Visual C++ runtime statically. Install Evergreen WebView2 Runtime on the target machine. Verify the ZIP against the supplied `SHA256SUMS.txt` before extraction.

```powershell
Get-FileHash ./dfshell-0.1.0-windows-x64.zip -Algorithm SHA256
```

## Optional per-user shortcuts

Run the pinned executable to create a shortcut. In PowerShell, use the call operator for paths with spaces and wait for the GUI executable before checking its exit code.

```powershell
$hostExe = 'C:\Tools\DFShell\0.1.0\dfshell.exe'
$manifest = 'C:\Apps\Example Notes\app.json'
& $hostExe --create-shortcut $manifest --desktop | Out-Host
& $hostExe --create-shortcut $manifest --start-menu --folder 'Local Tools' | Out-Host
```

Choose one destination per invocation. The command uses the current user's Windows Desktop or Start menu Programs folder. Omit `--folder` to use the Programs root. The command prints the resulting path. Repeating it refreshes a matching DFShell link for the same app ID. A different file using the same name is preserved.

A normal launch leaves Desktop and Start menu shortcuts alone. To pin a shortcut, use Windows' pinning interface where available.

## Third-party installers

An installer can run the shortcut command in the installing user's context after placing the app and its pinned host. Pass the pinned executable and absolute manifest path as separate arguments. Check the command's exit code. Use the desired destination and optionally choose a Start menu group.

If the installer creates the `.lnk` itself, set these fields.

| Field | Value |
| --- | --- |
| Link name | The manifest title as a valid Windows filename with a `.lnk` extension. |
| Target | The absolute pinned `dfshell.exe` path. |
| Arguments | The separately quoted absolute manifest path. |
| Working directory | The manifest directory. |
| Icon | The absolute manifest `.ico` path with index 0, when provided. |
| Shell property | `System.AppUserModel.ID` equal to the manifest's case-sensitive `id`. |

Set the same ID on the shortcut and its window so Windows can group them. The installer owns the lifecycle for shortcuts it creates.

Windows can reject the combined taskbar relaunch string when executable and manifest paths are long. In that case DFShell continues launching with its AppUserModelID and records the Windows limitation in the log. A `.lnk` stores the executable and manifest argument separately. That path was verified with spaces, Unicode and a combined length of 385 UTF-16 units. To avoid long WebView2 profile paths in deeply nested bundles, set `storageDir` to a shorter writable root.

[Microsoft AppUserModelID guidance](https://learn.microsoft.com/en-us/windows/win32/shell/appids)
