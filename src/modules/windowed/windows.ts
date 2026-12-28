import type { Preferences } from "../../core/suite.ts";

type Session = { id: number; end: (notifyPage: boolean) => void };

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
    const { windowId, id } = tab;
    let host: chrome.runtime.Port | undefined;
    let closed = false;
    let fitted = false;
    let original: "normal" | "maximized" | undefined;

    async function activeWindow() {
      const win = await chrome.windows.get(windowId, { populate: true });
      if (
        closed ||
        !win.focused ||
        win.type !== "normal" ||
        !win.tabs?.some((current) => current.id === id && current.active)
      )
        return;
      return win;
    }

    function end(notifyPage: boolean) {
      if (closed) return;
      closed = true;
      if (sessions.get(windowId)?.end === end) sessions.delete(windowId);
      if (host) host.postMessage({ action: "restore" });
      if (notifyPage) page.postMessage("restore");
    }

    async function onHostMessage(message: unknown) {
      if (closed) return;
      if (message === "ready-v3") {
        const win = await activeWindow();
        if (win?.state === "normal" || win?.state === "maximized") {
          original = win.state;
          host?.postMessage({ action: "prepare" });
        } else end(false);
      } else if (message === "fitted") {
        fitted = true;
      } else if (message === "interrupted" && original) {
        // F11 saves the temporary layout as Chrome's restore placement.
        // Leave browser fullscreen before the helper restores the frame.
        const win = await chrome.windows.get(windowId);
        if (!closed && win.state === "fullscreen")
          await chrome.windows.update(windowId, { state: original });
        end(true);
      } else {
        // Older hosts relied on Chrome's monitor-wide fullscreen state.
        end(false);
      }
    }

    async function start() {
      if (
        (await chrome.runtime.getPlatformInfo()).os !== "win" ||
        (await preferences.disabled()).includes("windowed") ||
        !(await activeWindow())
      )
        return;
      const native = chrome.runtime.connectNative("com.sebmandal.chrome_suite");
      host = native;
      native.onMessage.addListener((message) => {
        onHostMessage(message).catch(() => end(true));
      });
      native.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        host = undefined;
        // No helper means tab-only playback. Never move the tab elsewhere.
        if (fitted) end(true);
      });
    }

    sessions.get(windowId)?.end(false);
    sessions.set(windowId, { id, end });
    page.onDisconnect.addListener(() => end(false));
    page.onMessage.addListener((message) => {
      if (message === "blur") {
        activeWindow()
          .then((win) => {
            if (win) end(true);
          })
          .catch(() => end(false));
      }
    });
    start().catch(() => end(false));
  });
  chrome.tabs.onActivated.addListener(({ windowId, tabId }) => {
    const session = sessions.get(windowId);
    if (session && session.id !== tabId) session.end(true);
  });
  chrome.windows.onRemoved.addListener((windowId) =>
    sessions.get(windowId)?.end(false),
  );
}
