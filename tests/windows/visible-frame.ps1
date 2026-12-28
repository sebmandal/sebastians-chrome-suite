param([string]$Title)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class VisibleWindow {
    delegate bool Visitor(IntPtr window, IntPtr data);
    [DllImport("user32")] static extern bool EnumWindows(Visitor visitor, IntPtr data);
    [DllImport("user32", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder title, int length);
    public static IntPtr Find(string prefix) {
        var title = new System.Text.StringBuilder(256);
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr window, IntPtr ignored) {
            if (GetWindowText(window, title, title.Capacity) > 0 && title.ToString().StartsWith(prefix)) {
                found = window;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }
    [DllImport("user32")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    [DllImport("dwmapi")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int key, [Out] int[] rect, int bytes);
    [DllImport("user32")] public static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport("user32")] public static extern bool GetWindowRect(IntPtr hwnd, [Out] int[] rect);
    [DllImport("user32")] public static extern int GetWindowRgnBox(IntPtr hwnd, [Out] int[] rect);
    [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
    [DllImport("dwmapi", EntryPoint="DwmGetWindowAttribute")] public static extern int GetBackdrop(IntPtr hwnd, int key, out int value, int bytes);
}
'@
[void][VisibleWindow]::SetThreadDpiAwarenessContext([IntPtr](-4))
$handle = [VisibleWindow]::Find($Title)
if ($handle -eq [IntPtr]::Zero) { throw 'Test window not found' }
$bounds = [int[]]::new(4)
$outer = [int[]]::new(4)
if ([VisibleWindow]::DwmGetWindowAttribute($handle, 9, $bounds, 16) -ne 0) { throw 'Frame unavailable' }
if (![VisibleWindow]::GetWindowRect($handle, $outer)) { throw 'Window unavailable' }
$region = [int[]]::new(4)
if ([VisibleWindow]::GetWindowRgnBox($handle, $region) -eq 2) {
    # A rectangular window region limits both painting and mouse hit testing.
    foreach ($index in 0..3) { $bounds[$index] = $region[$index] + $outer[$index % 2] }
}
$backdrop = 0
$supportsBackdrop = [VisibleWindow]::GetBackdrop($handle, 38, [ref]$backdrop, 4) -eq 0
@{
    handle = $handle.ToInt64()
    focused = [VisibleWindow]::GetForegroundWindow() -eq $handle
    backdrop = if ($supportsBackdrop) { $backdrop } else { $null }
    caption = ([VisibleWindow]::GetWindowLong($handle, -16) -band 0x00C00000) -ne 0
    bounds = $bounds
    outer = $outer
} | ConvertTo-Json -Compress
