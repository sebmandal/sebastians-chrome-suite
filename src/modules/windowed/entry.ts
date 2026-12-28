// Fullscreen aliases and method wrapping adapted from Windowed's
// Windowed-inject-into-page.js. See THIRD_PARTY_NOTICES.txt.
import { createFullscreen } from "./core.ts";
import { connectFrames } from "./frames.ts";
import { fit } from "./layout.ts";

const session = createFullscreen<Element>({
  fit,
  changed(element, entering) {
    notifyFrames(element, entering);
    if (window === parent) {
      document.dispatchEvent(new Event(entering ? "scs:enter" : "scs:exit"));
    }
    const target = element.isConnected ? element : document;
    for (const type of ["fullscreenchange", "webkitfullscreenchange"]) {
      target.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
    }
    window.dispatchEvent(new Event("resize"));
  },
});
const notifyFrames = connectFrames(session);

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
    if (!event.shiftKey && !useDisplay) return;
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
// A covered window can become hidden while its tab is still active.
// The worker handles actual tab changes through chrome.tabs.onActivated.
document.addEventListener("scs:restore", () => session.exit());
