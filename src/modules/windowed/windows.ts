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
    let original: "normal" | "maximized" | undefined;
    let transition: Promise<unknown> | undefined;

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

    async function restore() {
      if (!transition || !original) return;
      await transition;
      const current = await chrome.windows.get(windowId);
      if (current.state === "fullscreen")
        await chrome.windows.update(windowId, { state: original });
    }

    function end(notifyPage: boolean) {
      if (closed) return;
      closed = true;
      if (sessions.get(windowId)?.end === end) sessions.delete(windowId);
      // Chrome owns restoration even if the native process exits unexpectedly.
      void restore().catch(() => {
        /* The user can close the entire window. */
      });
      if (host) host.postMessage({ action: "restore" });
      if (notifyPage) page.postMessage("restore");
    }

    async function onHostMessage(message: unknown) {
      if (closed || transition) return;
      if (message === "ready-v2") {
        if (await activeWindow()) host?.postMessage({ action: "prepare" });
        else end(false);
      } else if (message === "prepared") {
        const win = await activeWindow();
        if (win?.state !== "normal" && win?.state !== "maximized")
          return end(false);
        original = win.state;
        transition = chrome.windows.update(windowId, { state: "fullscreen" });
        await transition;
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
        if (transition) end(true);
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
