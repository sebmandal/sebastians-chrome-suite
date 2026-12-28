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
    const scripts: chrome.scripting.RegisteredContentScript[] = [];
    for (const plugin of enabled) {
      const script: chrome.scripting.RegisteredContentScript = {
        id: plugin.id,
        js: [plugin.id + ".js"],
        matches: ["http://*/*", "https://*/*"],
        runAt: "document_start",
        allFrames: true,
        matchOriginAsFallback: true,
        persistAcrossSessions: true,
        world: plugin.context === "page" ? "MAIN" : "ISOLATED",
      };
      if (plugin.bridge) {
        const id = plugin.id + "-bridge";
        scripts.push({
          ...script,
          id,
          js: [id + ".js"],
          world: "ISOLATED",
          allFrames: false,
          matchOriginAsFallback: false,
        });
      }
      scripts.push(script);
    }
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
