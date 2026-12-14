param(
    [Parameter(Mandatory)] [string] $HostPath,
    [Parameter(Mandatory)] [string] $AppId,
    [Parameter(Mandatory)] [string] $NodePath,
    [Parameter(Mandatory)] [string] $RepoRoot,
    [ValidateSet('prepare','focus','attention','title')] [string] $Mode,
    [string] $Caption
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'shell-identity.ps1')
$shellIdentity = Get-DfdShellIdentity $NodePath $RepoRoot

$windowSource = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class DfdNativeWindow
{
    private delegate bool EnumWindowsCallback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsCallback callback, IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int capacity);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr parameter,
        string text, uint flags, uint timeout, out IntPtr result);
    [DllImport("shell32.dll", ExactSpelling = true, PreserveSig = false)]
    private static extern void SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid,
        [MarshalAs(UnmanagedType.Interface)] out IDfdPropertyStore store);

    public static IntPtr Find(string executable, string appId)
    {
        IntPtr target = IntPtr.Zero;
        var name = new StringBuilder(64);
        var iid = typeof(IDfdPropertyStore).GUID;
        EnumWindows((window, _) =>
        {
            if (!IsWindowVisible(window) || GetClassName(window, name, name.Capacity) == 0
                || name.ToString() != "DFShell.Window") return true;

            GetWindowThreadProcessId(window, out uint pid);
            try
            {
                using var process = Process.GetProcessById((int)pid);
                if (!String.Equals(process.MainModule.FileName, executable, StringComparison.OrdinalIgnoreCase))
                    return true;

                SHGetPropertyStoreForWindow(window, ref iid, out var store);
                try
                {
                    if (DfdAppProperties.Read(store, DfdAppProperties.AppId) != appId) return true;
                    target = window;
                    return false;
                }
                finally { Marshal.ReleaseComObject(store); }
            }
            // A candidate can disappear during enumeration.
            catch (ArgumentException) { return true; }
            catch (InvalidOperationException) { return true; }
            catch (System.ComponentModel.Win32Exception) { return true; }
            catch (COMException) { return true; }
        }, IntPtr.Zero);
        return target;
    }

    public static void SetRelaunch(IntPtr window, string command, string title, string icon)
    {
        var iid = typeof(IDfdPropertyStore).GUID;
        SHGetPropertyStoreForWindow(window, ref iid, out var store);
        try
        {
            if (DfdAppProperties.Read(store, 2) == command) return;
            DfdAppProperties.Write(store, 2, command);
            DfdAppProperties.Write(store, 4, title);
            DfdAppProperties.Write(store, 3, icon);
        }
        finally { Marshal.ReleaseComObject(store); }
    }

    public static void SetCaption(IntPtr window, string caption)
    {
        // WM_SETTEXT marshals the string across processes and updates the accessible window name.
        if (SendMessageTimeout(window, 0x000C, IntPtr.Zero, caption, 0x0022, 500, out var result) == IntPtr.Zero
            || result == IntPtr.Zero)
            throw new InvalidOperationException("DFShell window did not accept the caption.");
    }
}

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
Add-Type -TypeDefinition ($windowSource + [Environment]::NewLine + $dfdPropertyStoreSource)

$target = [DfdNativeWindow]::Find($HostPath, $AppId)
if ($target -eq [IntPtr]::Zero) { exit 3 }

[DfdNativeWindow]::SetRelaunch($target, $shellIdentity.Command, $shellIdentity.Name, $shellIdentity.IconResource)
if ($Mode -eq 'title') {
    [DfdNativeWindow]::SetCaption($target, $Caption)
    return
}
if ($Mode -eq 'prepare') { return }

$result = if ($Mode -eq 'attention') {
    [DfdActivation]::Attention($target)
} else {
    [DfdActivation]::Activate($target)
}
Write-Output "Window activation: $result"

if ($Mode -eq 'attention') {
    # Orca's notification sound when installed, else a generic system sound.
    $sound = Join-Path $env:LOCALAPPDATA 'Programs/orca/resources/app.asar.unpacked/resources/notification-sounds/clack.mp3'
    try {
        if (!(Test-Path $sound)) { throw 'no sound file' }
        Add-Type -Namespace Dfd -Name Mci -MemberDefinition '[DllImport("winmm.dll", CharSet=CharSet.Unicode)] public static extern int mciSendString(string cmd, System.Text.StringBuilder ret, int len, IntPtr cb);'
        [void][Dfd.Mci]::mciSendString("open `"$sound`" type mpegvideo alias dfdding", $null, 0, [IntPtr]::Zero)
        [void][Dfd.Mci]::mciSendString('play dfdding wait', $null, 0, [IntPtr]::Zero)
        [void][Dfd.Mci]::mciSendString('close dfdding', $null, 0, [IntPtr]::Zero)
    } catch {
        [System.Media.SystemSounds]::Asterisk.Play()
    }
}
