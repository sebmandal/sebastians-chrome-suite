// Fullscreen aliases and method wrapping adapted from Windowed's
// Windowed-inject-into-page.js. See THIRD_PARTY_NOTICES.txt.
import { createFullscreen } from "./core.ts";
import { fit } from "./layout.ts";

const channel = "sebastian-suite/windowed/v1";
function notify(peer: Window, action: "enter" | "exit") {
  peer.postMessage({ channel, action }, "*");
}

const session = createFullscreen<Element>({
  fit,
  changed(element, entering) {
    if (window !== parent) notify(parent, entering ? "enter" : "exit");
    if (
      !entering &&
      element instanceof HTMLIFrameElement &&
      element.contentWindow
    ) {
      notify(element.contentWindow, "exit");
    }
    const target = element.isConnected ? element : document;
    for (const type of ["fullscreenchange", "webkitfullscreenchange"]) {
      target.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
    }
    window.dispatchEvent(new Event("resize"));
  },
});

// Retain native getters for real fullscreen, including Shift-click and F11.
for (const name of [
  "fullscreenElement",
  "webkitFullscreenElement",
  "webkitCurrentFullScreenElement",
  "fullscreen",
  "webkitIsFullScreen",
]) {
  const native = Object.getOwnPropertyDescriptor(Document.prototype, name);
  if (!native?.get || !native.configurable) continue;
  const read = native.get;
  Object.defineProperty(Document.prototype, name, {
    ...native,
    get(this: Document) {
      const current = this === document && session.current();
      if (!current) return read.call(this);
      return name.endsWith("Element") ? current : true;
    },
  });
}

let useDisplay = false;
window.addEventListener(
  "click",
  (event) => {
    useDisplay = event.shiftKey;
    setTimeout(() => {
      useDisplay = false;
    }, 0);
  },
  true,
);

for (const alias of [
  "requestFullscreen",
  "webkitRequestFullscreen",
  "webkitRequestFullScreen",
]) {
  const original = Reflect.get(Element.prototype, alias);
  if (typeof original !== "function") continue;
  Reflect.set(
    Element.prototype,
    alias,
    function (this: Element, ...args: unknown[]) {
      if (
        useDisplay ||
        !this.isConnected ||
        this.ownerDocument !== document ||
        !document.fullscreenEnabled ||
        !navigator.userActivation.isActive ||
        (!session.current() && document.fullscreenElement)
      ) {
        return original.apply(this, args);
      }
      session.enter(this);
      if (alias === "requestFullscreen") return Promise.resolve();
    },
  );
}
for (const alias of [
  "exitFullscreen",
  "webkitExitFullscreen",
  "webkitCancelFullScreen",
]) {
  const original = Reflect.get(Document.prototype, alias);
  if (typeof original !== "function") continue;
  Reflect.set(
    Document.prototype,
    alias,
    function (this: Document, ...args: unknown[]) {
      if (this !== document || !session.exit())
        return original.apply(this, args);
      if (alias === "exitFullscreen") return Promise.resolve();
    },
  );
}

window.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape" && session.exit()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true,
);
window.addEventListener("pagehide", () => session.exit());

// Only the actual parent or a directly embedded player can change a frame.
// These messages carry no privileged operations or page data.
window.addEventListener("message", (event) => {
  if (
    event.data?.channel !== channel ||
    !event.source ||
    event.source === window
  )
    return;
  const current = session.current();
  if (event.data.action === "exit") {
    if (
      event.source === parent ||
      (current instanceof HTMLIFrameElement &&
        current.contentWindow === event.source)
    ) {
      session.exit();
    }
    return;
  }
  if (
    event.data.action !== "enter" ||
    !navigator.userActivation.isActive ||
    !document.fullscreenEnabled
  )
    return;
  const frame = Array.from(document.querySelectorAll("iframe")).find(
    (el) => el.contentWindow === event.source,
  );
  if (
    frame &&
    (frame.allowFullscreen ||
      /(?:^|;)\s*fullscreen\b/.test(frame.allow) ||
      frame.contentDocument)
  ) {
    session.enter(frame);
  }
});
