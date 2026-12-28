export interface PlayerView<T> {
  fit(target: T, onRemoved: () => void): () => void;
  changed(target: T, entering: boolean): void;
}

export interface FullscreenSession<T> {
  enter(target: T): void;
  exit(): boolean;
  current(): T | undefined;
}

export function createFullscreen<T>(view: PlayerView<T>): FullscreenSession<T> {
  let active:
    { target: T; restore: () => void; removed: () => void } | undefined;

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
    // A site's fullscreenchange listener may have already opened a new player.
    if (active) return;
    const removed = () => {
      if (active?.removed === removed) exit();
    };
    active = { target, removed, restore: view.fit(target, removed) };
    view.changed(target, true);
  }

  return { enter, exit, current: () => active?.target };
}
