import type { Preferences } from "../../core/suite.ts";

const hostName = "com.sebmandal.chrome_suite";

type Player = { tabId: number; windowId: number };
type Session = { tabId: number; close(): void; restore(): void };

export function installWindowHost(preferences: Preferences) {
  const sessions = new Map<number, Session>();

  chrome.runtime.onConnect.addListener((page) => {
    const tab = page.sender?.tab;
    if (
      page.name !== "windowed" ||
      page.sender?.frameId !== 0 ||
      tab?.id == null
    )
      return;

    const player = { tabId: tab.id, windowId: tab.windowId };
    sessions.get(player.windowId)?.close();
    const session = openSession(page, player, preferences, () => {
      sessions.delete(player.windowId);
    });
    sessions.set(player.windowId, session);
  });

  // Moving focus to another window must leave this window's player alone.
  chrome.tabs.onActivated.addListener(({ windowId, tabId }) => {
    const session = sessions.get(windowId);
    if (session && session.tabId !== tabId) session.restore();
  });
  chrome.windows.onRemoved.addListener((windowId) =>
    sessions.get(windowId)?.close(),
  );
}

function openSession(
  page: chrome.runtime.Port,
  { tabId, windowId }: Player,
  preferences: Preferences,
  onClose: () => void,
): Session {
  let host: chrome.runtime.Port | undefined;
  let closed = false;
  let fitted = false;
  let original: "normal" | "maximized" | undefined;

  // Check after each async lookup. The user may already have left this tab.
  async function activeWindow() {
    const win = await chrome.windows.get(windowId, { populate: true });
    if (closed || !win.focused || win.type !== "normal") return;
    if (win.tabs?.some((tab) => tab.id === tabId && tab.active)) return win;
  }

  function close() {
    if (closed) return;
    closed = true;
    onClose();
    host?.postMessage({ action: "restore" });
  }

  function restore() {
    if (closed) return;
    close();
    page.postMessage("restore");
  }

  async function onHostMessage(message: unknown) {
    if (closed) return;
    switch (message) {
      case "ready-v3": {
        const win = await activeWindow();
        if (win?.state !== "normal" && win?.state !== "maximized")
          return close();
        original = win.state;
        host?.postMessage({ action: "prepare" });
        return;
      }
      case "fitted":
        fitted = true;
        return;
      case "interrupted": {
        // F11 saves the temporary layout as Chrome's restore placement.
        // Leave browser fullscreen before the helper restores the frame.
        if (!original) return close();
        const win = await chrome.windows.get(windowId);
        if (!closed && win.state === "fullscreen")
          await chrome.windows.update(windowId, { state: original });
        restore();
        return;
      }
      default:
        // Older hosts relied on Chrome's monitor-wide fullscreen state.
        close();
    }
  }

  async function start() {
    if ((await chrome.runtime.getPlatformInfo()).os !== "win") return;
    if ((await preferences.disabled()).includes("windowed")) return;
    if (!(await activeWindow())) return;

    const native = chrome.runtime.connectNative(hostName);
    host = native;
    native.onMessage.addListener((message) => {
      onHostMessage(message).catch(restore);
    });
    native.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      host = undefined;
      // If Chrome couldn't start the helper, keep the tab-only player.
      if (fitted) restore();
    });
  }

  page.onDisconnect.addListener(close);
  page.onMessage.addListener((message) => {
    if (message !== "blur") return;
    // Restore when focus moved to browser controls within the same window.
    activeWindow()
      .then((win) => {
        if (win) restore();
      })
      .catch(close);
  });
  start().catch(close);
  return { tabId, close, restore };
}
