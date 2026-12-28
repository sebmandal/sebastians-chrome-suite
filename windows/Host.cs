using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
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
            Send("ready-v3");
            if (Read() != "{\"action\":\"prepare\"}" || Native.GetForegroundWindow() != hwnd)
                return 0;
            var stop = Task.Run(() => Read());
            new PlayerWindow(hwnd).Run(stop, Send);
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

internal sealed class PlayerWindow
{
    const int CheckIntervalMs = 200;
    const int RestoreTimeoutMs = 2000;

    readonly IntPtr window;
    readonly uint processId;
    readonly Rect original, target;
    readonly Native.Placement placement;
    readonly int style;

    internal PlayerWindow(IntPtr hwnd)
    {
        window = hwnd;
        processId = Native.ProcessId(hwnd);
        style = Native.Style(hwnd);
        original = Native.Bounds(hwnd);
        placement = Native.GetPlacement(hwnd);
        target = Native.VisibleBounds(hwnd).Intersect(Native.Screen(hwnd));
        if (target.Width < 100 || target.Height < 50)
            throw new InvalidOperationException("Window is outside its display.");
    }

    internal void Run(Task stop, Action<string> send)
    {
        // Keep Chrome in its ordinary window state. Its fullscreen handler
        // otherwise resets the window to the monitor on every focus change.
        IntPtr savedRegion = Native.CopyRegion(window);
        int backdrop = 0;
        bool changedBackdrop = false;
        try
        {
            changedBackdrop = Native.DisableBackdrop(window, out backdrop);
            Rect fitted = FitViewport();
            if (!Matches(fitted) || !Native.Viewport(window).Equals(target))
                return;
            send("fitted");
            WaitForExit(fitted, stop, send);
        }
        finally
        {
            Restore(savedRegion, changedBackdrop, backdrop);
        }
    }

    Rect FitViewport()
    {
        Native.ChangeFrame(window, style & ~Native.Frame);
        Rect frame = Native.Bounds(window);
        Rect view = Native.Viewport(window);
        int left = view.Left - frame.Left, top = view.Top - frame.Top;
        int right = frame.Right - view.Right, bottom = frame.Bottom - view.Bottom;
        if (left < 0 || top < 0 || right < 0 || bottom < 0)
            throw new InvalidOperationException("Unexpected Chrome viewport.");

        // Chrome can discard a region during resize. Set the size first,
        // restrict painting and hit testing, then move only the masked frame.
        var fitted = new Rect {
            Left = target.Left - left, Top = target.Top - top,
            Right = target.Right + right, Bottom = target.Bottom + bottom
        };
        Native.Resize(window, fitted);
        Native.ShowOnly(window, left, top, target.Width, target.Height);
        Native.Move(window, fitted);
        return fitted;
    }

    void WaitForExit(Rect fitted, Task stop, Action<string> send)
    {
        while (!stop.Wait(CheckIntervalMs) && Native.ProcessId(window) == processId)
        {
            if (Native.IsIconic(window)) return;
            if (Matches(fitted)) continue;

            // Give the worker time to undo F11 before restoring normal placement.
            send("interrupted");
            stop.Wait(RestoreTimeoutMs);
            return;
        }
    }

    void Restore(IntPtr savedRegion, bool changedBackdrop, int backdrop)
    {
        bool ownsWindow = Native.ProcessId(window) == processId;
        try
        {
            if (!ownsWindow) return;
            Native.Restore(window, style, original, placement);
            Native.SetRegion(window, ref savedRegion);
        }
        finally
        {
            // SetRegion clears the handle when Windows takes ownership.
            if (savedRegion != IntPtr.Zero) Native.DeleteObject(savedRegion);
            if (ownsWindow && changedBackdrop) Native.Backdrop(window, backdrop);
        }
    }

    bool Matches(Rect fitted)
    {
        Rect region;
        const int SimpleRegion = 2;
        return !Native.HasFrame(window) && Native.Bounds(window).Equals(fitted)
            && Native.GetWindowRgnBox(window, out region) == SimpleRegion
            && fitted.Left + region.Left == target.Left && fitted.Top + region.Top == target.Top
            && region.Width == target.Width && region.Height == target.Height;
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

    const int GWL_STYLE = -16, WS_CAPTION = 0x00C00000, WS_THICKFRAME = 0x40000;
    internal const int Frame = WS_CAPTION | WS_THICKFRAME;
    const int DWMWA_EXTENDED_FRAME_BOUNDS = 9, DWMWA_SYSTEMBACKDROP_TYPE = 38, DWMSBT_NONE = 1;
    const uint SWP_NOSIZE = 1, SWP_NOMOVE = 2, SWP_NOZORDER = 4, SWP_NOACTIVATE = 16,
        SWP_FRAMECHANGED = 32, SWP_NOSENDCHANGING = 0x400;
    const uint PreserveFocus = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSENDCHANGING;

    internal static int Style(IntPtr window) { return GetWindowLong(window, GWL_STYLE); }
    internal static bool HasFrame(IntPtr window) { return (Style(window) & WS_CAPTION) != 0; }

    internal static Rect Bounds(IntPtr window)
    {
        Rect rect;
        if (!GetWindowRect(window, out rect)) throw new InvalidOperationException("Window closed.");
        return rect;
    }

    internal static Rect VisibleBounds(IntPtr window)
    {
        Rect rect;
        if (DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, 16) != 0)
            throw new InvalidOperationException("Cannot measure the visible frame.");
        return rect;
    }

    // Measure the active page in physical pixels, including any bookmarks,
    // side panels and display scaling. Never assume a fixed toolbar height.
    internal static Rect Viewport(IntPtr window)
    {
        IntPtr child = IntPtr.Zero;
        Rect largest = new Rect();
        while ((child = FindWindowEx(window, child, "Chrome_RenderWidgetHostHWND", null)) != IntPtr.Zero)
        {
            if (!IsWindowVisible(child)) continue;
            var view = Bounds(child);
            if (view.Width * view.Height > largest.Width * largest.Height) largest = view;
        }
        if (largest.Width == 0) throw new InvalidOperationException("No Chrome viewport.");
        return largest;
    }

    internal static bool DisableBackdrop(IntPtr window, out int previous)
    {
        // Windows 11 can draw Mica beyond the window region. Older versions
        // do not support this attribute and have no system backdrop to reset.
        if (DwmGetInt(window, DWMWA_SYSTEMBACKDROP_TYPE, out previous, 4) != 0) return false;
        if (previous == DWMSBT_NONE) return false;
        if (!Backdrop(window, DWMSBT_NONE)) throw new InvalidOperationException("Cannot disable backdrop.");
        return true;
    }

    internal static bool Backdrop(IntPtr window, int value)
    {
        return DwmSetWindowAttribute(window, DWMWA_SYSTEMBACKDROP_TYPE, ref value, 4) == 0;
    }

    internal static IntPtr CopyRegion(IntPtr window)
    {
        var region = CreateRectRgn(0, 0, 0, 0);
        if (region == IntPtr.Zero) throw new InvalidOperationException("Cannot allocate region.");
        if (GetWindowRgn(window, region) != 0) return region;
        DeleteObject(region);
        return IntPtr.Zero;
    }

    internal static void SetRegion(IntPtr window, ref IntPtr region)
    {
        if (SetWindowRgn(window, region, true) == 0)
            throw new InvalidOperationException("Cannot set window region.");
        region = IntPtr.Zero; // Windows takes ownership on success.
    }

    internal static void ShowOnly(IntPtr window, int left, int top, int width, int height)
    {
        var region = CreateRectRgn(left, top, left + width, top + height);
        if (region == IntPtr.Zero) throw new InvalidOperationException("Cannot allocate region.");
        try { SetRegion(window, ref region); }
        finally { if (region != IntPtr.Zero) DeleteObject(region); }
    }

    internal static void ChangeFrame(IntPtr window, int style)
    {
        if (SetWindowLong(window, GWL_STYLE, style) == 0 ||
            !SetWindowPos(window, IntPtr.Zero, 0, 0, 0, 0,
                PreserveFocus | SWP_FRAMECHANGED | SWP_NOSIZE | SWP_NOMOVE))
            throw new InvalidOperationException("Cannot change window frame.");
    }

    internal static void Resize(IntPtr window, Rect rect)
    {
        if (!SetWindowPos(window, IntPtr.Zero, 0, 0, rect.Width, rect.Height, PreserveFocus | SWP_NOMOVE))
            throw new InvalidOperationException("Cannot resize player.");
    }

    internal static void Move(IntPtr window, Rect rect)
    {
        if (!SetWindowPos(window, IntPtr.Zero, rect.Left, rect.Top, 0, 0, PreserveFocus | SWP_NOSIZE))
            throw new InvalidOperationException("Cannot position player.");
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct Placement
    {
        internal int size, flags, show, minX, minY, maxX, maxY;
        internal Rect normal;
    }

    internal static Placement GetPlacement(IntPtr window)
    {
        var placement = new Placement { size = Marshal.SizeOf(typeof(Placement)) };
        if (!GetWindowPlacement(window, ref placement))
            throw new InvalidOperationException("Cannot read window placement.");
        return placement;
    }

    internal static void Restore(IntPtr window, int style, Rect rect, Placement placement)
    {
        SetWindowLong(window, GWL_STYLE, (Style(window) & ~Frame) | (style & Frame));
        if (IsIconic(window))
        {
            // SetWindowPos would move the minimized icon, leaving Chrome's
            // restore position at the temporary player coordinates.
            const int SW_SHOWMINNOACTIVE = 7, WPF_RESTORETOMAXIMIZED = 2, SW_SHOWMAXIMIZED = 3;
            placement.flags = placement.show == SW_SHOWMAXIMIZED ? WPF_RESTORETOMAXIMIZED : 0;
            placement.show = SW_SHOWMINNOACTIVE;
            SetWindowPlacement(window, ref placement);
            return;
        }
        SetWindowPos(window, IntPtr.Zero, rect.Left, rect.Top, rect.Width, rect.Height,
            PreserveFocus | SWP_FRAMECHANGED);
    }

    [DllImport("user32")] static extern bool GetWindowPlacement(IntPtr window, ref Placement placement);
    [DllImport("user32")] static extern bool SetWindowPlacement(IntPtr window, ref Placement placement);
    [DllImport("user32")] internal static extern bool IsIconic(IntPtr window);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32")] static extern int SetWindowLong(IntPtr window, int index, int style);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr window, IntPtr child, string name, string title);
    [DllImport("user32")] static extern int GetWindowRgn(IntPtr window, IntPtr region);
    [DllImport("user32")] internal static extern int GetWindowRgnBox(IntPtr window, out Rect region);
    [DllImport("user32")] static extern int SetWindowRgn(IntPtr window, IntPtr region, bool redraw);
    [DllImport("gdi32")] static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
    [DllImport("gdi32")] internal static extern bool DeleteObject(IntPtr obj);
    [DllImport("dwmapi", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmGetInt(IntPtr window, int attribute, out int value, int size);
    [DllImport("dwmapi")] static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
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
