// Adapted from Windowed, extension/Content.js. See THIRD_PARTY_NOTICES.txt.
const active = "data-scs-player";
const parent = "data-scs-ancestor";
const css = `
  [data-scs-ancestor] {
    transform: none !important;
    translate: none !important;
    rotate: none !important;
    scale: none !important;
    filter: none !important;
    backdrop-filter: none !important;
    perspective: none !important;
    contain: none !important;
    container-type: normal !important;
    content-visibility: visible !important;
    will-change: auto !important;
    clip-path: none !important;
    overflow: visible !important;
    z-index: 2147483647 !important;
  }
  html[data-scs-ancestor], body[data-scs-ancestor] {
    overflow: hidden !important;
  }
  [data-scs-player] {
    position: fixed !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    max-width: initial !important;
    max-height: initial !important;
    min-width: 0 !important;
    min-height: 0 !important;
    box-sizing: border-box !important;
    margin: 0 !important;
    border: 0 !important;
    transform: none !important;
    z-index: 2147483647 !important;
    background-color: black;
  }
`;

function* parentElements(element: Element) {
  let el = element;
  while (el) {
    const root = el.getRootNode();
    if (el.parentElement) el = el.parentElement;
    else if (root instanceof ShadowRoot) el = root.host;
    else break;
    yield el;
  }
}

export function fit(element: Element, onRemoved: () => void) {
  const style = new CSSStyleSheet();
  style.replaceSync(css);
  const roots = new Set<Document | ShadowRoot>();
  const ancestors = [...parentElements(element)];
  const observer = new MutationObserver(() => {
    if (!element.isConnected) onRemoved();
  });

  for (const node of [element, ...ancestors]) {
    const root = node.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) roots.add(root);
    if (node.parentNode) observer.observe(node.parentNode, { childList: true });
  }
  for (const root of roots) root.adoptedStyleSheets.push(style);
  element.setAttribute(active, "");
  for (const ancestor of ancestors) ancestor.setAttribute(parent, "");

  return () => {
    observer.disconnect();
    element.removeAttribute(active);
    for (const ancestor of ancestors) ancestor.removeAttribute(parent);
    for (const root of roots) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
        (sheet) => sheet !== style,
      );
    }
  };
}
