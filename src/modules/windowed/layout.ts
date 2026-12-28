// Adapted from Windowed, extension/Content.js. See THIRD_PARTY_NOTICES.txt.
const player = "data-scs-player";
const ancestor = "data-scs-ancestor";
const marker = "in-window";
const css = `
  [${ancestor}="${marker}"] {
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
  :is(html, body)[${ancestor}="${marker}"] {
    overflow: hidden !important;
  }
  [${player}="${marker}"] {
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

function mark(node: Element, attribute: string) {
  const previous = node.getAttribute(attribute);
  node.setAttribute(attribute, marker);
  return () => {
    if (node.getAttribute(attribute) !== marker) return;
    if (previous === null) node.removeAttribute(attribute);
    else node.setAttribute(attribute, previous);
  };
}

function mount(
  element: Element,
  style: CSSStyleSheet,
  observer: MutationObserver,
) {
  const roots = new Set<Document | ShadowRoot>();
  const path = [element, ...parentElements(element)];
  const restore: (() => void)[] = [];
  for (const node of path) {
    const root = node.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) roots.add(root);
    if (node.parentNode) observer.observe(node.parentNode, { childList: true });
    restore.push(mark(node, node === element ? player : ancestor));
  }
  for (const root of roots) root.adoptedStyleSheets.push(style);

  function unmount() {
    observer.disconnect();
    for (const undo of restore) undo();
    for (const root of roots) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
        (sheet) => sheet !== style,
      );
    }
  }
  return { path: new Set<Node>(path), unmount };
}

export function fit(element: Element, onRemoved: () => void) {
  const style = new CSSStyleSheet();
  style.replaceSync(css);
  const observer = new MutationObserver((records) => {
    if (!element.isConnected || element.ownerDocument !== document)
      return onRemoved();
    // Some players move to a new container during fullscreenchange. Ignore
    // ordinary sibling updates, such as caption or progress bar changes.
    const moved = records.some((record) =>
      Array.from(record.removedNodes).some((node) => layout.path.has(node)),
    );
    if (!moved) return;
    layout.unmount();
    layout = mount(element, style, observer);
  });
  let layout = mount(element, style, observer);
  return () => layout.unmount();
}
