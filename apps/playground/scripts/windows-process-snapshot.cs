using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;

// Shared by the precompiled CLI and the explicit PowerShell diagnostic route.
public static class CerebroProcessSnapshot {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct ProcessEntry {
        public uint Size;
        public uint Usage;
        public uint ProcessId;
        public UIntPtr DefaultHeapId;
        public uint ModuleId;
        public uint ThreadCount;
        public uint ParentProcessId;
        public int BasePriority;
        public uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string ExeFile;
    }
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint processId);
    [DllImport("kernel32.dll", EntryPoint = "Process32FirstW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool First(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", EntryPoint = "Process32NextW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool Next(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CloseHandle(IntPtr handle);
    [StructLayout(LayoutKind.Sequential)]
    private struct FileTime { public uint Low; public uint High; }
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint access, bool inherit, uint processId);
    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetProcessTimes(IntPtr process, out FileTime created,
        out FileTime exited, out FileTime kernel, out FileTime user);

    private static string Created(uint processId) {
        IntPtr process = OpenProcess(0x1000, false, processId);
        if (process == IntPtr.Zero) return "-";
        try {
            FileTime created, exited, kernel, user;
            if (!GetProcessTimes(process, out created, out exited, out kernel, out user)) return "-";
            ulong value = ((ulong)created.High << 32) | created.Low;
            return value == 0 ? "-" : value.ToString(System.Globalization.CultureInfo.InvariantCulture);
        } finally {
            if (!CloseHandle(process)) throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }
    public static string[] Capture() {
        IntPtr snapshot = CreateToolhelp32Snapshot(2, 0);
        if (snapshot == new IntPtr(-1)) throw new Win32Exception(Marshal.GetLastWin32Error());
        try {
            var result = new List<string>();
            var entry = new ProcessEntry();
            entry.Size = (uint)Marshal.SizeOf(typeof(ProcessEntry));
            if (!First(snapshot, ref entry)) throw new Win32Exception(Marshal.GetLastWin32Error());
            do {
                result.Add(entry.ProcessId.ToString(System.Globalization.CultureInfo.InvariantCulture)
                    + " " + entry.ParentProcessId.ToString(System.Globalization.CultureInfo.InvariantCulture)
                    + " " + Created(entry.ProcessId));
            } while (Next(snapshot, ref entry));
            int error = Marshal.GetLastWin32Error();
            if (error != 18) throw new Win32Exception(error);
            return result.ToArray();
        } finally {
            if (!CloseHandle(snapshot)) throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }
    private static void Diagnostic(string stage, System.Diagnostics.Stopwatch clock, int rows) {
        using (var own = System.Diagnostics.Process.GetCurrentProcess()) {
            Console.Error.WriteLine("{\"stage\":\"" + stage + "\",\"elapsedMs\":"
                + clock.ElapsedMilliseconds + ",\"cpuMs\":"
                + own.TotalProcessorTime.TotalMilliseconds.ToString(System.Globalization.CultureInfo.InvariantCulture)
                + (rows < 0 ? "" : ",\"rows\":" + rows) + "}");
        }
    }
    public static int Main() {
        try {
            var clock = System.Diagnostics.Stopwatch.StartNew();
            Diagnostic("native-body-start", clock, -1);
            var rows = Capture();
            Diagnostic("native-capture-complete", clock, rows.Length);
            foreach (string row in rows) Console.WriteLine(row);
            return 0;
        } catch (Exception error) {
            Console.Error.WriteLine(error);
            return 1;
        }
    }
}
