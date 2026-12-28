import type { Plugin } from "./core/suite.ts";

export const catalog: readonly Plugin[] = [
  {
    id: "windowed",
    label: "In-window fullscreen",
    detail:
      "Keep players inside this tab. Shift-click fullscreen to use the whole display.",
    context: "page",
  },
  {
    id: "site-shortcuts",
    label: "Website shortcuts",
    detail:
      "Keep Ctrl+K and Cmd+K on the page so websites can open their own search.",
    context: "isolated",
  },
];
