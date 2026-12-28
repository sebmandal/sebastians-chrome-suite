import type { Plugin } from "./core/suite.ts";

export const catalog: readonly Plugin[] = [
  {
    id: "windowed",
    label: "In-window fullscreen",
    detail:
      "Stay in this window. The Windows helper hides the entire frame. Shift-click for the whole display.",
    context: "page",
    bridge: true,
  },
  {
    id: "site-shortcuts",
    label: "Website shortcuts",
    detail:
      "Keep Ctrl+K and Cmd+K on the page so websites can open their own search.",
    context: "isolated",
  },
];
