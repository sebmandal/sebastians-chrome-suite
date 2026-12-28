export interface Stroke {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
}

export interface KeyboardPort {
  cancelBrowserActionWhen(matches: (stroke: Stroke) => boolean): void;
}

export function installShortcuts(keyboard: KeyboardPort) {
  keyboard.cancelBrowserActionWhen(
    (stroke) =>
      stroke.key.toLowerCase() === "k" &&
      stroke.ctrlKey !== stroke.metaKey &&
      !stroke.altKey &&
      !stroke.shiftKey &&
      !stroke.isComposing,
  );
}
