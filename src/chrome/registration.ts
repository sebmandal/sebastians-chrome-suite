import type { Preferences, Runtime } from "../core/suite.ts";

export const preferences: Preferences = {
  async disabled() {
    const { disabled } = await chrome.storage.local.get("disabled");
    return Array.isArray(disabled)
      ? disabled.filter((id) => typeof id === "string")
      : [];
  },
  async saveDisabled(disabled) {
    await chrome.storage.local.set({ disabled });
  },
};

export const runtime: Runtime = {
  async apply(enabled) {
    const scripts = enabled.map<chrome.scripting.RegisteredContentScript>(
      (plugin) => ({
        id: plugin.id,
        js: [plugin.id + ".js"],
        matches: ["http://*/*", "https://*/*"],
        runAt: "document_start",
        allFrames: true,
        matchOriginAsFallback: true,
        persistAcrossSessions: true,
        world: plugin.context === "page" ? "MAIN" : "ISOLATED",
      }),
    );
    const registered = await chrome.scripting.getRegisteredContentScripts();
    const existing = new Set(registered.map((script) => script.id));
    const stale = [...existing].filter(
      (id) => !scripts.some((script) => script.id === id),
    );
    const add = scripts.filter((script) => !existing.has(script.id));
    const update = scripts.filter((script) => existing.has(script.id));
    if (add.length) await chrome.scripting.registerContentScripts(add);
    if (update.length) await chrome.scripting.updateContentScripts(update);
    if (stale.length)
      await chrome.scripting.unregisterContentScripts({ ids: stale });
  },
};
