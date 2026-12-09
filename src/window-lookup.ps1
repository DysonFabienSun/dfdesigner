function Get-DfdBrowserIds([string] $Profile) {
    $profileArg = [regex]::Escape("--user-data-dir=$Profile")
    Get-CimInstance Win32_Process -Filter "Name = 'ego.exe'" |
        Where-Object { $_.CommandLine -match ('(?:^|\s)"?' + $profileArg + '"?(?:\s|$)') } |
        Select-Object -ExpandProperty ProcessId
}

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class DfdWindow
{
    private delegate bool EnumWindowsCallback(IntPtr window, IntPtr data);

    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsCallback callback, IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder title, int capacity);

    public static IntPtr Find(uint[] browserIds)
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
}
'@
