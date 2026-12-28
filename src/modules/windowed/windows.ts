// Only the worker has access to these APIs. Keep the return address in session
// storage so it survives the worker going idle during a long video.
interface ReturnAddress {
  popupId: number;
  windowId: number;
  index: number;
  pinned: boolean;
  groupId: number;
}

const key = (id: number) => "player:" + id;

function bounds({ left, top, width, height }: chrome.windows.Window) {
  return { left, top, width, height };
}

async function openPlayer(tab: chrome.tabs.Tab & { id: number }) {
  const source = await chrome.windows.get(tab.windowId);
  if (
    !tab.active ||
    source.type !== "normal" ||
    source.state === "minimized" ||
    source.state === "fullscreen"
  )
    return;
  const popup = await chrome.windows.create({
    tabId: tab.id,
    type: "popup",
    focused: true,
    incognito: source.incognito,
    ...bounds(source),
  });
  if (popup?.id == null) return;
  const address: ReturnAddress = {
    popupId: popup.id,
    windowId: tab.windowId,
    index: tab.index,
    pinned: tab.pinned,
    groupId: tab.groupId,
  };
  try {
    await chrome.storage.session.set({ [key(tab.id)]: address });
  } catch (error) {
    await restoreTab(tab.id, address, popup);
    throw error;
  }
}

async function restoreTab(
  tabId: number,
  address: ReturnAddress,
  popup: chrome.windows.Window,
) {
  const origin = await chrome.windows
    .get(address.windowId)
    .catch(() => undefined);
  if (origin) {
    await chrome.tabs.move(tabId, {
      windowId: address.windowId,
      index: address.index,
    });
    if (address.groupId >= 0) {
      // The group disappears when its last tab leaves it.
      await chrome.tabs
        .group({ tabIds: tabId, groupId: address.groupId })
        .catch(() => {});
    }
  } else {
    // Moving the only tab closes its window. Recreate it where the player is
    // now, including any size or position changes made during playback.
    await chrome.windows.create({
      tabId,
      type: "normal",
      focused: popup.focused,
      incognito: popup.incognito,
      ...bounds(popup),
    });
  }
  await chrome.tabs.update(tabId, { active: true, pinned: address.pinned });
  if (origin && popup.focused)
    await chrome.windows.update(address.windowId, { focused: true });
}

export async function setPlayerWindow(id: number, entering: boolean) {
  const storageKey = key(id);
  const address = (await chrome.storage.session.get(storageKey))[storageKey] as
    ReturnAddress | undefined;
  const tab = await chrome.tabs.get(id).catch(() => undefined);
  if (address && tab?.windowId !== address.popupId) {
    // A manual tab move takes precedence over the recorded destination.
    await forgetPlayer(id);
  }
  if (!tab) return;
  if (entering) return openPlayer({ ...tab, id });
  if (!address || tab.windowId !== address.popupId) return;
  const popup = await chrome.windows.get(address.popupId);
  await restoreTab(id, address, popup);
  await forgetPlayer(id);
}

export function forgetPlayer(id: number) {
  return chrome.storage.session.remove(key(id));
}
