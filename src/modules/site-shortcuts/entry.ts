import { installShortcuts } from "./core.ts";

installShortcuts({
  cancelBrowserActionWhen(matches) {
    window.addEventListener(
      "keydown",
      (event) => {
        if (!event.isTrusted || !event.cancelable || !matches(event)) return;

        // Run after the site's existing bubble listeners, even when a handler
        // stops propagation at an input or document before reaching window.
        const cleanup = new AbortController();
        function cancel(current: Event) {
          if (current !== event) return;
          if (current.currentTarget === window || current.cancelBubble) {
            current.preventDefault();
            cleanup.abort();
          }
        }
        for (const target of event.composedPath()) {
          target.addEventListener("keydown", cancel, {
            signal: cleanup.signal,
          });
        }
        // Capture or stopImmediatePropagation can prevent the bubble phase.
        setTimeout(() => cleanup.abort(), 0);
      },
      { capture: true },
    );
  },
});
