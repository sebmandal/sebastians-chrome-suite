import Lenis from "lenis";
import "lenis/dist/lenis.css";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let scroll;

// Leave touch gestures, zoom, keyboard navigation and dialog scrolling native.
function syncScroll() {
  if (reduced.matches || document.querySelector("dialog[open]")) {
    scroll?.destroy();
    scroll = undefined;
    return;
  }
  scroll ??= new Lenis({ autoRaf: true, lerp: 0.115 });
}
const observer = new MutationObserver(syncScroll);
for (const dialog of document.querySelectorAll("dialog")) {
  observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
}
reduced.addEventListener("change", syncScroll);
syncScroll();
