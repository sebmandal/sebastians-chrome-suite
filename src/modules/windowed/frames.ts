import type { FullscreenSession } from "./core.ts";

const channel = "sebastian-suite/windowed/v1";

function focusedFrame() {
  let focused = document.activeElement;
  while (focused?.shadowRoot?.activeElement)
    focused = focused.shadowRoot.activeElement;
  return focused instanceof HTMLIFrameElement ? focused : null;
}

function allowsFullscreen(frame: HTMLIFrameElement) {
  const directive = frame.allow
    .split(";")
    .map((value) => value.trim())
    .find((value) => /^fullscreen(\s|$)/.test(value));
  if (directive) return !directive.includes("'none'");
  return frame.allowFullscreen || frame.contentDocument !== null;
}

export function connectFrames(session: FullscreenSession<Element>) {
  // Do not echo exits to the sender. A delayed echo can close a newer session.
  let exitingPeer: MessageEventSource | null = null;
  window.addEventListener("message", (event) => {
    const peer = event.source;
    if (
      !event.isTrusted ||
      !peer ||
      peer === window ||
      event.data?.channel !== channel
    )
      return;
    if (event.data.action === "enter") {
      const frame = focusedFrame();
      if (
        frame?.contentWindow === peer &&
        navigator.userActivation.isActive &&
        document.fullscreenEnabled &&
        allowsFullscreen(frame)
      ) {
        session.enter(frame);
      }
      return;
    }
    const current = session.current();
    if (event.data.action !== "exit" || !current) return;
    if (
      peer !== parent &&
      !(current instanceof HTMLIFrameElement && current.contentWindow === peer)
    )
      return;
    exitingPeer = peer;
    try {
      session.exit();
    } finally {
      exitingPeer = null;
    }
  });

  return (element: Element, entering: boolean) => {
    if (window !== parent && parent !== exitingPeer) {
      parent.postMessage({ channel, action: entering ? "enter" : "exit" }, "*");
    }
    if (
      !entering &&
      element instanceof HTMLIFrameElement &&
      element.contentWindow !== exitingPeer
    ) {
      element.contentWindow?.postMessage({ channel, action: "exit" }, "*");
    }
  };
}
