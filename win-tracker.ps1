param(
  [int]$ExcludePid = 0,
  [int]$ParentPid = 0,
  [int]$IntervalMs = 300
)

$ErrorActionPreference = 'SilentlyContinue'

$source = @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class WinTracker {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hWnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hWnd, int dwAttribute, out int pvAttribute, int cbAttribute);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    private const int GWL_EXSTYLE = -20;
    private const int WS_EX_TOOLWINDOW = 0x00000080;
    private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    private const int DWMWA_CLOAKED = 14;

    private static readonly HashSet<string> IgnoredClasses = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        "Progman",
        "WorkerW",
        "Shell_TrayWnd",
        "Shell_SecondaryTrayWnd",
        "Windows.UI.Core.CoreWindow",
        "TopLevelWindowForOverflowXamlIsland",
        "NotifyIconOverflowWindow",
        "MultitaskingViewFrame",
        "TaskListThumbnailWnd",
        "EdgeUiInputTopWndClass",
        "EdgeUiInputWndClass",
        "XamlExplorerHostIslandWindow",
        "PopupHost",
        "Windows.UI.Input.InputSite.WindowClass",
        "IME",
        "MSCTFIME UI",
        "Windows.Internal.Shell.TabProxyWindow"
    };

    public static void InitDpi() {
        try {

            if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) {
                SetProcessDPIAware();
            }
        } catch {
            try { SetProcessDPIAware(); } catch { }
        }
    }

    private static string EscapeJson(string s) {
        if (string.IsNullOrEmpty(s)) return "";
        StringBuilder sb = new StringBuilder(s.Length + 8);
        for (int i = 0; i < s.Length; i++) {
            char c = s[i];
            if (c == '\\') sb.Append("\\\\");
            else if (c == '"') sb.Append("\\\"");
            else if (c == '\n') sb.Append("\\n");
            else if (c == '\r') sb.Append("\\r");
            else if (c == '\t') sb.Append("\\t");
            else if (c < 32) sb.Append(' ');
            else sb.Append(c);
        }
        return sb.ToString();
    }

    public static string SnapshotJson(uint excludePid) {
        IntPtr fg = GetForegroundWindow();
        StringBuilder sb = new StringBuilder(1024);
        sb.Append('[');
        bool first = true;
        int z = 0;

        EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
            if (!IsWindowVisible(hWnd)) return true;
            if (IsIconic(hWnd)) return true;

            uint pid = 0;
            GetWindowThreadProcessId(hWnd, out pid);
            if (excludePid != 0 && pid == excludePid) return true;

            int exStyle = GetWindowLong(hWnd, GWL_EXSTYLE);
            if ((exStyle & WS_EX_TOOLWINDOW) != 0) return true;

            int cloaked = 0;
            if (DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out cloaked, Marshal.SizeOf(typeof(int))) == 0 && cloaked != 0) {
                return true;
            }

            StringBuilder classSb = new StringBuilder(128);
            GetClassName(hWnd, classSb, classSb.Capacity);
            string className = classSb.ToString();
            if (IgnoredClasses.Contains(className)) return true;

            int titleLen = GetWindowTextLength(hWnd);
            if (titleLen <= 0) return true;

            RECT rect;
            if (DwmGetWindowAttribute(hWnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf(typeof(RECT))) != 0) {
                if (!GetWindowRect(hWnd, out rect)) return true;
            }

            int width = rect.Right - rect.Left;
            int height = rect.Bottom - rect.Top;
            if (width < 160 || height < 80) return true;

            StringBuilder titleSb = new StringBuilder(Math.Min(titleLen + 1, 96));
            GetWindowText(hWnd, titleSb, titleSb.Capacity);
            string title = titleSb.ToString();
            if (string.IsNullOrWhiteSpace(title)) return true;

            if (!first) sb.Append(',');
            first = false;

            sb.Append("{\"hwnd\":\"");
            sb.Append(hWnd.ToInt64().ToString());
            sb.Append("\",\"left\":");
            sb.Append(rect.Left);
            sb.Append(",\"top\":");
            sb.Append(rect.Top);
            sb.Append(",\"right\":");
            sb.Append(rect.Right);
            sb.Append(",\"bottom\":");
            sb.Append(rect.Bottom);
            sb.Append(",\"z\":");
            sb.Append(z);
            sb.Append(",\"active\":");
            sb.Append(hWnd == fg ? "true" : "false");
            sb.Append(",\"title\":\"");
            sb.Append(EscapeJson(title));
            sb.Append("\"}");
            z++;
            return true;
        }, IntPtr.Zero);

        sb.Append(']');
        return sb.ToString();
    }
}
"@

Add-Type -TypeDefinition $source -Language CSharp
[WinTracker]::InitDpi()

$exclude = [uint32]$ExcludePid
while ($true) {
    if ($ParentPid -gt 0) {
        $p = [System.Diagnostics.Process]::GetProcessById($ParentPid)
        if ($null -eq $p -or $p.HasExited) { break }
    }

    try {
        $json = [WinTracker]::SnapshotJson($exclude)
        [Console]::Out.WriteLine($json)
        [Console]::Out.Flush()
    } catch {
    }

    Start-Sleep -Milliseconds $IntervalMs
}
