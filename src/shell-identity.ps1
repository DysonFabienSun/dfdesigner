function Get-DfdShellIdentity([string] $NodePath, [string] $RepoRoot) {
    $launcher = 'C:\Windows\System32\conhost.exe'
    $cli = Join-Path $RepoRoot 'bin\dfd.mjs'
    $icon = Join-Path $RepoRoot 'assets\icon\dfdesigner.ico'
    $arguments = '--headless "{0}" "{1}" open' -f $NodePath, $cli
    @{
        Id = 'DFS.DFDesigner'
        Name = 'DFDesigner'
        Launcher = $launcher
        Arguments = $arguments
        Command = '"{0}" {1}' -f $launcher, $arguments
        Icon = $icon
        IconResource = "$icon,0"
    }
}

$dfdPropertyStoreSource = @'
[StructLayout(LayoutKind.Sequential, Pack = 4)]
internal struct DfdPropertyKey
{
    private Guid format;
    private uint id;

    internal DfdPropertyKey(uint id)
    {
        format = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
        this.id = id;
    }
}

[StructLayout(LayoutKind.Sequential)]
internal struct DfdPropVariant
{
    private const ushort VT_LPWSTR = 31;
    private ushort type, reserved1, reserved2, reserved3;
    private IntPtr data, extra;

    [DllImport("ole32.dll")]
    private static extern int PropVariantClear(ref DfdPropVariant value);

    // The SDK's InitPropVariantFromString is inline. Match its COM allocation.
    internal static DfdPropVariant InitPropVariantFromString(string text) =>
        new DfdPropVariant { type = VT_LPWSTR, data = Marshal.StringToCoTaskMemUni(text) };

    internal string StringValue => type == VT_LPWSTR ? Marshal.PtrToStringUni(data) : null;

    internal void Clear() => PropVariantClear(ref this);
}

[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IDfdPropertyStore
{
    void GetCount(out uint count);
    void GetAt(uint index, out DfdPropertyKey key);
    void GetValue(ref DfdPropertyKey key, out DfdPropVariant value);
    void SetValue(ref DfdPropertyKey key, ref DfdPropVariant value);
    void Commit();
}

internal static class DfdAppProperties
{
    internal const uint AppId = 5;

    internal static string Read(IDfdPropertyStore store, uint id)
    {
        var key = new DfdPropertyKey(id);
        store.GetValue(ref key, out var value);
        try { return value.StringValue; }
        finally { value.Clear(); }
    }

    internal static void Write(IDfdPropertyStore store, uint id, string text)
    {
        var key = new DfdPropertyKey(id);
        var value = DfdPropVariant.InitPropVariantFromString(text);
        try
        {
            store.SetValue(ref key, ref value);
            store.Commit();
        }
        finally { value.Clear(); }
    }
}
'@
