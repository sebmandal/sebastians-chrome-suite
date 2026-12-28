import { catalog } from "../catalog.ts";
import { createSuite } from "../core/suite.ts";
import { preferences, runtime } from "./registration.ts";
import { installWindowHost } from "../modules/windowed/windows.ts";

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

installWindowHost(preferences);

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (message?.type !== "toggle" || typeof message.on !== "boolean") return;
  enqueue(() => suite.setEnabled(message.id, message.on)).then(
    () => respond(true),
    () => respond(false),
  );
  return true;
});
