param(
    [Parameter(Mandatory)]
    [string] $Profile,
    [Parameter(Mandatory)]
    [string] $Icon,
    [switch] $IconOnly
)

$ErrorActionPreference = 'Stop'
$lookup = [System.Diagnostics.Stopwatch]::StartNew()
$profileArg = [regex]::Escape("--user-data-dir=$Profile")
$iconPath = (Resolve-Path -LiteralPath $Icon).ProviderPath

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class DfdActivation
{
    private const int SW_RESTORE = 9;
    private const uint WM_SETICON = 0x0080;
    private const uint IMAGE_ICON = 1;
    private const uint LR_LOADFROMFILE = 0x0010;
    private const int ICON_BIG = 1;
    private const int ICON_SMALL = 0;
    private const int SM_CXICON = 11;
    private const int SM_CXSMICON = 49;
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
    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern int GetSystemMetricsForDpi(int metric, uint dpi);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadImage(IntPtr instance, string name, uint type, int width, int height, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    public static IntPtr FindWindow(uint[] browserIds)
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

        return target;
    }

    private static void SetIcon(IntPtr target, string iconPath, int kind, int size)
    {
        var icon = LoadImage(IntPtr.Zero, iconPath, IMAGE_ICON, size, size, LR_LOADFROMFILE);
        if (icon == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        // The window continues to use the icon handle after WM_SETICON returns.
        SendMessage(target, WM_SETICON, (IntPtr)kind, icon);
    }

    public static void SetIcons(IntPtr target, string iconPath)
    {
        uint dpi = GetDpiForWindow(target);
        SetIcon(target, iconPath, ICON_BIG, GetSystemMetricsForDpi(SM_CXICON, dpi));
        SetIcon(target, iconPath, ICON_SMALL, GetSystemMetricsForDpi(SM_CXSMICON, dpi));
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

do {
    $browserIds = @(Get-CimInstance Win32_Process -Filter "Name = 'ego.exe'" |
        Where-Object { $_.CommandLine -match ('(?:^|\s)"?' + $profileArg + '"?(?:\s|$)') } |
        Select-Object -ExpandProperty ProcessId)
    $target = [DfdActivation]::FindWindow([uint[]] $browserIds)
    if ($target -ne [IntPtr]::Zero -or !$IconOnly) { break }
    # Leave time for pwsh startup and shutdown within the three-second budget.
    $remaining = 2500 - $lookup.ElapsedMilliseconds
    if ($remaining -le 0) { break }
    Start-Sleep -Milliseconds ([Math]::Min(150, $remaining))
} while ($lookup.ElapsedMilliseconds -lt 2500)

if ($target -eq [IntPtr]::Zero) {
    if (!$IconOnly -and !$browserIds.Count) { throw 'DFDesigner Ego profile process was not found.' }
    if (!$IconOnly) { throw 'DFDesigner app window was not found.' }
    Write-Output 'DFDesigner app window was not found.'
    exit 0
}

[DfdActivation]::SetIcons($target, $iconPath)
if (!$IconOnly) {
    $result = [DfdActivation]::Activate($target)
    Write-Output "Window activation: $result"
}
