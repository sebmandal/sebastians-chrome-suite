// The isolated script owns a port only for the lifetime of the player.
// No window identifiers, sizes or native commands come from the page.
let session: chrome.runtime.Port | undefined;

document.addEventListener("scs:enter", () => {
  if (
    session ||
    !chrome.runtime?.id ||
    document.hidden ||
    !navigator.userActivation.isActive ||
    !document.documentElement.matches(
      '[data-scs-ancestor="in-window"],[data-scs-player="in-window"]',
    )
  )
    return;
  const port = chrome.runtime.connect({ name: "windowed" });
  session = port;
  port.onMessage.addListener((message) => {
    if (message === "restore" && session === port)
      document.dispatchEvent(new Event("scs:restore"));
  });
  port.onDisconnect.addListener(() => {
    if (session === port) session = undefined;
  });
});

function leave() {
  session?.disconnect();
  session = undefined;
}
document.addEventListener("scs:exit", leave);
window.addEventListener("pagehide", leave);
window.addEventListener("blur", () => {
  if (!session) return;
  setTimeout(() => {
    if (session && !document.hasFocus()) session.postMessage("blur");
  }, 150);
});
