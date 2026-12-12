param(
    [Parameter(Mandatory)]
    [string] $Profile,
    [ValidateSet('focus','attention')]
    [string] $Mode = 'focus'
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'window-lookup.ps1')

$browserIds = @(Get-DfdBrowserIds $Profile)
if (!$browserIds.Count) { throw 'DFDesigner Ego profile process was not found.' }
$target = [DfdWindow]::Find([uint[]] $browserIds)
if ($target -eq [IntPtr]::Zero) { throw 'DFDesigner app window was not found.' }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class DfdActivation
{
    private const int SW_RESTORE = 9;
    private const uint FLASHW_TRAY = 2;
    private const uint FLASHW_ALL = 3;
    private const uint FLASHW_TIMERNOFG = 12;

    [StructLayout(LayoutKind.Sequential)]
    private struct FlashInfo
    {
        public uint Size;
        public IntPtr Window;
        public uint Flags;
        public uint Count;
        public uint Timeout;
    }

    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint from, uint to, bool attach);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr window);
    [DllImport("user32.dll")] private static extern bool FlashWindowEx(ref FlashInfo flash);

    public static string Attention(IntPtr target)
    {
        if (GetForegroundWindow() == target) return "foreground";
        return Flash(target, FLASHW_TRAY);
    }

    public static string Activate(IntPtr target)
    {
        if (IsIconic(target)) ShowWindow(target, SW_RESTORE);
        var foreground = GetForegroundWindow();
        if (foreground == target) return "foreground";

        uint helperThread = GetCurrentThreadId();
        uint foregroundThread = foreground == IntPtr.Zero ? 0 : GetWindowThreadProcessId(foreground, out _);
        bool attached = foregroundThread != 0 && foregroundThread != helperThread
            && AttachThreadInput(helperThread, foregroundThread, true);
        try
        {
            SetForegroundWindow(target);
            BringWindowToTop(target);
        }
        finally
        {
            if (attached) AttachThreadInput(helperThread, foregroundThread, false);
        }

        // A window on a different thread can process activation asynchronously.
        for (int attempt = 0; attempt < 10; attempt++)
        {
            if (GetForegroundWindow() == target) return "foreground";
            Thread.Sleep(20);
        }
        if (GetForegroundWindow() == target) return "foreground";

        return Flash(target, FLASHW_ALL);
    }

    private static string Flash(IntPtr target, uint flags)
    {
        var flash = new FlashInfo
        {
            Size = (uint)Marshal.SizeOf<FlashInfo>(),
            Window = target,
            Flags = flags | FLASHW_TIMERNOFG
        };
        FlashWindowEx(ref flash);
        return "taskbar flash requested";
    }
}
'@

$result = if ($Mode -eq 'attention') {
    [DfdActivation]::Attention($target)
} else {
    [DfdActivation]::Activate($target)
}
Write-Output "Window activation: $result"
