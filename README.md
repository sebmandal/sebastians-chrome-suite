# Sebastian's Chrome Suite

Watch fullscreen videos without Chrome's tabs or address bar and let websites handle Ctrl+K or Cmd+K. The extension works with Chrome 123 or newer.

Both modules start enabled. Click the green window icon to turn either one off, then reload open tabs.

## Install

To build from source, install Node.js 24 or later and run the following commands.

```sh
git clone https://github.com/sebmandal/sebastians-chrome-suite.git
cd sebastians-chrome-suite
npm ci
npm run build
```

1. Disable Windowed or other fullscreen extensions that would handle the same button.
2. Open `chrome://extensions`, switch on **Developer mode** and click **Load unpacked**.
3. Choose the **dist** folder containing `manifest.json`. Keep this folder in place.
4. Reload any tabs you already had open. You can pin the suite in Chrome's Extensions menu.

After editing code, run `npm run build`, click the extension's reload button in `chrome://extensions`, then refresh your test tabs.

## Use

**In-window fullscreen.** Click a player's fullscreen button. The suite moves the live tab into a resizable popup at the original window's position and size. The tabs, address bar and bookmarks bar disappear. The system title bar and window controls remain.

Press Esc or use the player's exit button to return the tab to its original window. If it was the only tab, the suite recreates the window at the player's current size and position. Closing the popup with the X closes the tab. Shift-click fullscreen to use the whole display.

This module handles website calls to the Fullscreen API, including calls by non-video elements. Native video controls, protected players and sites that rely on the browser's CSS `:fullscreen` state may behave differently. A video can have black bars if its aspect ratio differs from the window.

**Website shortcuts.** Focus a page and press Ctrl+K or Cmd+K. The site gets the original keydown. The module then cancels the browser action without generating another keystroke. On sites with no handler, the shortcut does nothing. Use Ctrl+L or Cmd+L to focus the address bar.

Chrome controls the shortcuts when focus is already in the toolbar. Extensions cannot run on Chrome's internal pages or the Chrome Web Store. Sites that stop events during capture or call `stopImmediatePropagation()` can prevent cancellation. Chrome and operating system shortcuts that never reach a page remain unchanged.

## Permissions

Chrome requests read and change access on HTTP and HTTPS sites. The suite uses `scripting` to register each enabled module at document start, including inside embedded players. You can restrict access in Chrome's extension settings. An embedded player may need access to its own origin too.

The suite saves disabled module IDs in `chrome.storage.local`. During playback it keeps tab and window IDs, tab position, pin and group information in `chrome.storage.session` so it can restore the tab after Chrome suspends the worker. It never saves or sends keystrokes, URLs or page contents. There are no remote scripts, analytics or runtime package dependencies.

## Development

```sh
npx playwright install chromium
npm run check
npm run format:check
```

`npm run check` type-checks the project, runs unit tests, builds the extension and loads it into a temporary Chromium profile. Browser tests use intercepted HTTPS fixtures. They check event order and cancellation, viewport resizing, native fullscreen, iframe coordination and settings. They do not exercise the operating system's shortcut routing or third-party streaming services.

For a manual smoke test, try Ctrl+K or Cmd+K on a site with a command palette, then on a page without one. Check that focus stays in the page. Resize Chrome while watching a player in fullscreen, press Esc, then repeat at a different window size.

## Add a module

1. Add a unique lowercase ID, label, description and execution context to [the catalog](src/catalog.ts). Use `isolated` unless the module must change a page's JavaScript APIs.
2. Create `src/modules/<id>/core.ts` for the behavior and the interfaces it needs. Keep DOM and Chrome APIs out of this file.
3. Create `src/modules/<id>/entry.ts` to connect the core to browser events and adapters. Each entry runs in its own bundle. A page module can set `bridge: true` and provide a top-frame `bridge.ts` in Chrome's isolated world. Treat page code and frame messages as untrusted.
4. Add unit tests with fake ports and a browser test. Run `npm run check`. The build and popup both read the catalog.

[The suite core](src/core/suite.ts) owns enablement and rollback. It talks to preferences and runtime ports. [Chrome adapters](src/chrome/registration.ts) provide storage and script registration. The worker serializes changes. The keyboard module supplies a shortcut policy to its keyboard port. The fullscreen module manages sessions through a player view port.

## License and credits

Sebastian's Chrome Suite uses the [ISC license](LICENSE). The package is marked private to prevent accidental npm publication.

The fullscreen module is a selective TypeScript fork of [Michiel Dral's Windowed](https://github.com/dralletje/Windowed/tree/766adb810bc0f1cf4917a1866d9e93f121cc24aa). It adapts the in-window styles, ancestor traversal and fullscreen hooks. The suite uses its own popup and background worker. The shortcut module is independent.

The [upstream package](https://github.com/dralletje/Windowed/blob/766adb810bc0f1cf4917a1866d9e93f121cc24aa/package.json) declares ISC. The build includes [the attribution and license](THIRD_PARTY_NOTICES.txt).
