// The page can only request a transition for its own active tab. It never
// supplies a tab ID, window ID, URL, or position to the extension.
let watching = false;

function setWatching(entering: boolean) {
  if (entering === watching || !chrome.runtime?.id) return;
  if (
    entering &&
    (!navigator.userActivation.isActive ||
      document.hidden ||
      !document.documentElement.matches(
        '[data-scs-ancestor="in-window"],[data-scs-player="in-window"]',
      ))
  )
    return;
  watching = entering;
  chrome.runtime.sendMessage({ type: "player", entering }).catch(() => {
    // Extension reloads invalidate existing content scripts.
    if (entering) watching = false;
  });
}

document.addEventListener("scs:enter", () => setWatching(true));
document.addEventListener("scs:exit", () => setWatching(false));
window.addEventListener("pagehide", () => setWatching(false));
