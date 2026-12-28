import { catalog } from "../catalog.ts";
import { createSuite } from "../core/suite.ts";
import { preferences, runtime } from "./registration.ts";
import { forgetPlayer, setPlayerWindow } from "../modules/windowed/windows.ts";

const suite = createSuite(catalog, preferences, runtime);

// Serialize writes across popup windows and extension upgrades.
let pending = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  const result = pending.then(task);
  pending = result.catch((error) =>
    console.error("Suite operation failed", error),
  );
  return result;
}

chrome.runtime.onInstalled.addListener(() => {
  void enqueue(suite.refresh);
});
chrome.runtime.onStartup.addListener(() => {
  void enqueue(suite.refresh);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === "player") {
    const id = sender.tab?.id;
    if (
      id == null ||
      sender.frameId !== 0 ||
      typeof message.entering !== "boolean"
    )
      return;
    enqueue(async () => {
      if (
        message.entering &&
        (await preferences.disabled()).includes("windowed")
      )
        return;
      await setPlayerWindow(id, message.entering);
    }).then(
      () => respond(true),
      () => respond(false),
    );
    return true;
  }
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (message?.type !== "toggle" || typeof message.on !== "boolean") return;
  enqueue(() => suite.setEnabled(message.id, message.on)).then(
    () => respond(true),
    () => respond(false),
  );
  return true;
});

chrome.tabs.onRemoved.addListener((id) => {
  void enqueue(() => forgetPlayer(id));
});
