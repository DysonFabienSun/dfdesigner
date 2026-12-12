param(
    [Parameter(Mandatory)]
    [string] $Profile,
    [Parameter(Mandatory)]
    [string] $NodePath,
    [Parameter(Mandatory)]
    [string] $RepoRoot,
    [Parameter(Mandatory)]
    [string] $LogFile,
    [switch] $Launch
)

$ErrorActionPreference = 'Stop'
$profilePath = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath($Profile))

if ($Launch) {
    # A profile at a drive or share root may end in a backslash before the closing quote.
    $profileArgument = '"' + ($profilePath -replace '\\+$', '$&$&') + '"'
    $keeper = Start-Process -FilePath (Join-Path $PSHOME 'pwsh.exe') -WindowStyle Hidden -PassThru `
        -ArgumentList '-NoProfile', '-NonInteractive', '-File', ('"' + $PSCommandPath + '"'), `
            '-Profile', $profileArgument, '-NodePath', ('"' + $NodePath + '"'), `
            '-RepoRoot', ('"' + $RepoRoot + '"'), '-LogFile', ('"' + $LogFile + '"')
    $keeper.WaitForExit()
    exit $keeper.ExitCode
}

function Keep-WindowIcons {
    $clock = [System.Diagnostics.Stopwatch]::StartNew()
    . (Join-Path $PSScriptRoot 'window-lookup.ps1')
    . (Join-Path $PSScriptRoot 'shell-identity.ps1')
    $shellIdentity = Get-DfdShellIdentity $NodePath $RepoRoot
    $iconPath = (Resolve-Path -LiteralPath $shellIdentity.Icon).ProviderPath

    $windowSource = @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public sealed class DfdWindowIcons
{
    private const uint WM_GETICON = 0x007F;
    private const uint WM_SETICON = 0x0080;
    private const uint IMAGE_ICON = 1;
    private const uint LR_LOADFROMFILE = 0x0010;
    private const int ICON_BIG = 1;
    private const int ICON_SMALL = 0;
    private const int SM_CXICON = 11;
    private const int SM_CXSMICON = 49;
    private const uint SMTO_ABORTIFHUNG = 0x0002;
    private const uint SMTO_ERRORONEXIT = 0x0020;

    private readonly IntPtr big;
    private readonly IntPtr small;

    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern int GetSystemMetricsForDpi(int metric, uint dpi);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadImage(IntPtr instance, string name, uint type, int width, int height, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wParam, IntPtr lParam,
        uint flags, uint timeout, out IntPtr result);

    public DfdWindowIcons(IntPtr window, string iconPath)
    {
        uint dpi = GetDpiForWindow(window);
        big = LoadIcon(iconPath, GetSystemMetricsForDpi(SM_CXICON, dpi));
        small = LoadIcon(iconPath, GetSystemMetricsForDpi(SM_CXSMICON, dpi));
    }

    private static IntPtr LoadIcon(string iconPath, int size)
    {
        var icon = LoadImage(IntPtr.Zero, iconPath, IMAGE_ICON, size, size, LR_LOADFROMFILE);
        if (icon == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        return icon;
    }

    private static bool SendIconMessage(IntPtr window, uint message, int kind, IntPtr icon, out IntPtr result)
    {
        return SendMessageTimeout(window, message, (IntPtr)kind, icon,
            SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, 200, out result) != IntPtr.Zero;
    }

    public void Refresh(IntPtr window)
    {
        if (!SendIconMessage(window, WM_GETICON, ICON_BIG, IntPtr.Zero, out var current) || current == big) return;
        if (SendIconMessage(window, WM_SETICON, ICON_SMALL, small, out _))
            SendIconMessage(window, WM_SETICON, ICON_BIG, big, out _);
    }
}

public static class DfdWindowIdentity
{
    [DllImport("shell32.dll", ExactSpelling = true, PreserveSig = false)]
    private static extern void SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid,
        [MarshalAs(UnmanagedType.Interface)] out IDfdPropertyStore store);

    public static void Refresh(IntPtr window, bool first, string id, string command, string name, string icon)
    {
        var iid = typeof(IDfdPropertyStore).GUID;
        SHGetPropertyStoreForWindow(window, ref iid, out var store);
        try
        {
            if (!first && DfdAppProperties.Read(store, DfdAppProperties.AppId) == id) return;
            DfdAppProperties.Write(store, 2, command);
            DfdAppProperties.Write(store, 4, name);
            DfdAppProperties.Write(store, 3, icon);
            DfdAppProperties.Write(store, DfdAppProperties.AppId, id);
        }
        finally { Marshal.ReleaseComObject(store); }
    }
}
'@
    Add-Type -TypeDefinition ($windowSource + "`n" + $dfdPropertyStoreSource)

    $window = [IntPtr]::Zero
    $icons = $null
    $absentSince = $null
    $identitySet = $false
    $identityFailureLogged = $false
    while ($true) {
        if (![DfdWindow]::IsWindow($window)) {
            $browserIds = @(Get-DfdBrowserIds $profilePath)
            $window = [DfdWindow]::Find([uint[]] $browserIds)
            $identitySet = $false
        }

        if ($window -ne [IntPtr]::Zero) {
            $absentSince = $null
            # The window uses these process-owned handles until this keeper exits.
            $icons ??= [DfdWindowIcons]::new($window, $iconPath)
            $icons.Refresh($window)
            try {
                [DfdWindowIdentity]::Refresh($window, !$identitySet, $shellIdentity.Id,
                    $shellIdentity.Command, $shellIdentity.Name, $shellIdentity.IconResource)
                $identitySet = $true
            } catch {
                if (!$identityFailureLogged) {
                    $identityFailureLogged = $true
                    $message = "$(Get-Date -Format o) Could not set DFDesigner taskbar identity. $($_.Exception.Message)"
                    try {
                        [IO.File]::AppendAllText($LogFile, $message + [Environment]::NewLine)
                    } catch {
                        Write-Warning $message
                    }
                }
            }
        } elseif ($null -eq $icons) {
            if ($clock.Elapsed.TotalSeconds -ge 30) { return }
        } else {
            $absentSince ??= $clock.Elapsed.TotalSeconds
            if ($clock.Elapsed.TotalSeconds - $absentSince -ge 10) { return }
        }
        Start-Sleep -Seconds 1
    }
}

$identity = [Text.Encoding]::UTF8.GetBytes($profilePath.ToUpperInvariant())
$hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($identity))
$mutex = [Threading.Mutex]::new($false, "Local\DFDesigner.IconKeeper.$hash")
$ownsMutex = $false
try {
    try {
        $ownsMutex = $mutex.WaitOne(0)
    } catch [Threading.AbandonedMutexException] {
        $ownsMutex = $true
    }
    if ($ownsMutex) { Keep-WindowIcons }
} finally {
    if ($ownsMutex) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
