export interface PlayerView<T> {
  fit(target: T, onRemoved: () => void): () => void;
  changed(target: T, entering: boolean): void;
}

export function createFullscreen<T>(view: PlayerView<T>) {
  let active: { target: T; restore: () => void } | undefined;

  function exit() {
    if (!active) return false;
    const previous = active;
    active = undefined;
    previous.restore();
    view.changed(previous.target, false);
    return true;
  }

  function enter(target: T) {
    if (active?.target === target) return;
    exit();
    const restore = view.fit(target, exit);
    active = { target, restore };
    view.changed(target, true);
  }

  return { enter, exit, current: () => active?.target };
}
