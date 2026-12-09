param(
    [Parameter(Mandatory)]
    [string] $Profile
)

$ErrorActionPreference = 'Stop'
$profileArg = [regex]::Escape("--user-data-dir=$Profile")
$browserIds = @(Get-CimInstance Win32_Process -Filter "Name = 'ego.exe'" |
    Where-Object { $_.CommandLine -match ('(?:^|\s)"?' + $profileArg + '"?(?:\s|$)') } |
    Select-Object -ExpandProperty ProcessId)

if (!$browserIds.Count) {
    throw 'DFDesigner Ego profile process was not found.'
}

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class DfdActivation
{
    private const int SW_RESTORE = 9;
    private const uint FLASHW_ALL = 3;
    private const uint FLASHW_TIMERNOFG = 12;

    private delegate bool EnumWindowsCallback(IntPtr window, IntPtr data);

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
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsCallback callback, IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder title, int capacity);
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint from, uint to, bool attach);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr window);
    [DllImport("user32.dll")] private static extern bool FlashWindowEx(ref FlashInfo flash);

    public static string Activate(uint[] browserIds)
    {
        var processes = new HashSet<uint>(browserIds);
        var target = IntPtr.Zero;
        var title = new StringBuilder(256);
        EnumWindows((window, _) =>
        {
            if (!IsWindowVisible(window)) return true;
            GetWindowThreadProcessId(window, out uint process);
            if (!processes.Contains(process)) return true;
            GetWindowText(window, title, title.Capacity);
            if (!title.ToString().StartsWith("DFDesigner", StringComparison.Ordinal)) return true;
            target = window;
            return false;
        }, IntPtr.Zero);

        if (target == IntPtr.Zero) throw new InvalidOperationException("DFDesigner app window was not found.");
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

        var flash = new FlashInfo
        {
            Size = (uint)Marshal.SizeOf<FlashInfo>(),
            Window = target,
            Flags = FLASHW_ALL | FLASHW_TIMERNOFG
        };
        FlashWindowEx(ref flash);
        return "taskbar flash requested";
    }
}
'@

$result = [DfdActivation]::Activate([uint[]] $browserIds)
Write-Output "Window activation: $result"
