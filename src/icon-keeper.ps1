param(
    [Parameter(Mandatory)]
    [string] $Profile,
    [Parameter(Mandatory)]
    [string] $Icon
)

$ErrorActionPreference = 'Stop'
$clock = [System.Diagnostics.Stopwatch]::StartNew()
$iconPath = (Resolve-Path -LiteralPath $Icon).ProviderPath
. (Join-Path $PSScriptRoot 'window-lookup.ps1')

Add-Type -TypeDefinition @'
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
'@

$window = [IntPtr]::Zero
$icons = $null
$absentSince = $null
while ($true) {
    if (![DfdWindow]::IsWindow($window)) {
        $browserIds = @(Get-DfdBrowserIds $Profile)
        if ($browserIds.Count) {
            $absentSince = $null
            $window = [DfdWindow]::Find([uint[]] $browserIds)
        } else {
            $window = [IntPtr]::Zero
            $absentSince ??= $clock.Elapsed.TotalSeconds
        }
    }

    if ($window -ne [IntPtr]::Zero) {
        # The window uses these process-owned handles until this keeper exits.
        $icons ??= [DfdWindowIcons]::new($window, $iconPath)
        $icons.Refresh($window)
    } elseif ($null -eq $icons) {
        if ($clock.Elapsed.TotalSeconds -ge 30) { exit 0 }
    } elseif ($null -ne $absentSince -and $clock.Elapsed.TotalSeconds - $absentSince -ge 10) {
        exit 0
    }
    Start-Sleep -Seconds 1
}
