using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

// A single Chrome native messaging session owns the foreground browser
// window it observed at startup. No handles, coordinates or URLs from JS.
internal static class Host
{
    static readonly Stream Input = Console.OpenStandardInput();
    static readonly Stream Output = Console.OpenStandardOutput();

    static byte[] ReadExact(int length)
    {
        var buffer = new byte[length];
        int offset = 0;
        while (offset < length)
        {
            int count = Input.Read(buffer, offset, length - offset);
            if (count == 0) throw new EndOfStreamException();
            offset += count;
        }
        return buffer;
    }

    static string Read()
    {
        int length = BitConverter.ToInt32(ReadExact(4), 0);
        if (length <= 0 || length > 128) throw new InvalidDataException();
        return Encoding.UTF8.GetString(ReadExact(length));
    }

    static void Send(string status)
    {
        byte[] data = Encoding.UTF8.GetBytes("\"" + status + "\"");
        Output.Write(BitConverter.GetBytes(data.Length), 0, 4);
        Output.Write(data, 0, data.Length);
        Output.Flush();
    }

    static int Main()
    {
        try
        {
            Native.SetThreadDpiAwarenessContext(new IntPtr(-4)); // per-monitor V2
            IntPtr hwnd = Native.GetForegroundWindow();
            if (!Native.IsChrome(hwnd) || !Native.HasFrame(hwnd)) return 0;
            var session = new FullscreenWindow(hwnd);
            Send("ready-v2");
            if (Read() != "{\"action\":\"prepare\"}" || Native.GetForegroundWindow() != hwnd)
                return 0;
            var stop = Task.Run(() => Read());
            Send("prepared");
            if (!session.Fit(stop)) return 0;
            Send("fitted");
            // F11 and Chrome's own controls can end fullscreen independently.
            while (!stop.Wait(200) && session.Active()) { }
            return 0;
        }
        catch (EndOfStreamException) { return 0; }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}

internal sealed class FullscreenWindow
{
    readonly IntPtr window;
    readonly uint processId;
    readonly Rect target;
    readonly Rect monitor;

    internal FullscreenWindow(IntPtr hwnd)
    {
        window = hwnd;
        processId = Native.ProcessId(hwnd);
        monitor = Native.Screen(hwnd);
        Rect frame;
        // GetWindowRect includes invisible resize borders in windowed mode.
        if (Native.DwmGetWindowAttribute(hwnd, 9, out frame, 16) != 0)
            throw new InvalidOperationException("Cannot measure the visible frame.");
        target = frame.Intersect(monitor);
        if (target.Width < 100 || target.Height < 50)
            throw new InvalidOperationException("Window is outside its display.");
    }

    internal bool Active()
    {
        return Native.ProcessId(window) == processId && !Native.HasFrame(window);
    }

    internal bool Fit(Task stop)
    {
        // Chrome owns the fullscreen transition and the original restore
        // placement. Adjust only the finished borderless window on its monitor.
        var clock = Stopwatch.StartNew();
        while (clock.ElapsedMilliseconds < 2000 && !stop.IsCompleted)
        {
            Rect actual;
            if (Active() && Native.GetWindowRect(window, out actual) && actual.Equals(monitor))
            {
                if (Native.GetForegroundWindow() != window) return false;
                Native.Position(window, target);
                Thread.Sleep(30);
                if (Active() && Native.GetWindowRect(window, out actual) && actual.Equals(target))
                    return true;
            }
            Thread.Sleep(1);
        }
        return false;
    }
}

[StructLayout(LayoutKind.Sequential)]
internal struct Rect
{
    internal int Left, Top, Right, Bottom;
    internal int Width { get { return Right - Left; } }
    internal int Height { get { return Bottom - Top; } }

    internal Rect Intersect(Rect other)
    {
        return new Rect {
            Left = Math.Max(Left, other.Left), Top = Math.Max(Top, other.Top),
            Right = Math.Min(Right, other.Right), Bottom = Math.Min(Bottom, other.Bottom)
        };
    }
}

internal static class Native
{
    [StructLayout(LayoutKind.Sequential)]
    struct MonitorInfo
    {
        internal int size;
        internal Rect screen, work;
        internal int flags;
    }

    internal static Rect Screen(IntPtr window)
    {
        var info = new MonitorInfo { size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (!GetMonitorInfo(MonitorFromWindow(window, 2), ref info))
            throw new InvalidOperationException("Cannot determine monitor bounds.");
        return info.screen;
    }

    internal static bool IsChrome(IntPtr window)
    {
        var name = new StringBuilder(128);
        if (window == IntPtr.Zero || GetClassName(window, name, name.Capacity) == 0 ||
            name.ToString() != "Chrome_WidgetWin_1") return false;
        using (var process = Process.GetProcessById((int)ProcessId(window)))
            return process.ProcessName.Equals("chrome", StringComparison.OrdinalIgnoreCase);
    }

    internal static uint ProcessId(IntPtr window)
    {
        uint id;
        GetWindowThreadProcessId(window, out id);
        return id;
    }

    internal static bool HasFrame(IntPtr window)
    {
        const int GWL_STYLE = -16, WS_CAPTION = 0x00C00000;
        return (GetWindowLong(window, GWL_STYLE) & WS_CAPTION) != 0;
    }

    internal static void Position(IntPtr window, Rect rect)
    {
        // WM_WINDOWPOSCHANGING normally expands a fullscreen window back to
        // the monitor. Keep focus and stacking order while applying exact bounds.
        const uint SWP_NOZORDER = 4, SWP_NOACTIVATE = 16, SWP_NOSENDCHANGING = 0x400;
        if (!SetWindowPos(window, IntPtr.Zero, rect.Left, rect.Top, rect.Width, rect.Height,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSENDCHANGING))
            throw new InvalidOperationException("Cannot fit the player.");
    }

    [DllImport("user32")] internal static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    [DllImport("user32")] internal static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int size);
    [DllImport("user32")] internal static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32")] static extern IntPtr MonitorFromWindow(IntPtr window, int flags);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);
    [DllImport("dwmapi")] internal static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out Rect rect, int size);
}
