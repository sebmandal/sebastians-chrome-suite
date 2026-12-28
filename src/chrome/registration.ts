import type { Plugin, Preferences, Runtime } from "../core/suite.ts";

type Script = chrome.scripting.RegisteredContentScript;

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

function scriptsFor(plugin: Plugin): Script[] {
  const entry: Script = {
    id: plugin.id,
    js: [plugin.id + ".js"],
    matches: ["http://*/*", "https://*/*"],
    runAt: "document_start",
    allFrames: true,
    matchOriginAsFallback: true,
    persistAcrossSessions: true,
    world: plugin.context === "page" ? "MAIN" : "ISOLATED",
  };
  if (!plugin.bridge) return [entry];

  // Only the top frame may open a native session.
  const id = plugin.id + "-bridge";
  const bridge: Script = {
    ...entry,
    id,
    js: [id + ".js"],
    world: "ISOLATED",
    allFrames: false,
    matchOriginAsFallback: false,
  };
  return [bridge, entry];
}

export function planRegistration(
  enabled: readonly Plugin[],
  registeredIds: string[],
) {
  const scripts = enabled.flatMap(scriptsFor);
  const wanted = new Set(scripts.map(({ id }) => id));
  const existing = new Set(registeredIds);
  return {
    add: scripts.filter(({ id }) => !existing.has(id)),
    update: scripts.filter(({ id }) => existing.has(id)),
    remove: registeredIds.filter((id) => !wanted.has(id)),
  };
}

export const runtime: Runtime = {
  async apply(enabled) {
    const registered = await chrome.scripting.getRegisteredContentScripts();
    const { add, update, remove } = planRegistration(
      enabled,
      registered.map(({ id }) => id),
    );
    if (add.length) await chrome.scripting.registerContentScripts(add);
    if (update.length) await chrome.scripting.updateContentScripts(update);
    if (remove.length)
      await chrome.scripting.unregisterContentScripts({ ids: remove });
  },
};
