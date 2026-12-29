# Sebastian's Chrome Suite

Keep fullscreen video in its window and let websites handle Ctrl+K or Cmd+K. The extension works with desktop Chrome 123 or newer. Borderless playback requires the Windows helper.

[Try the demos and download the suite](https://sebmandal.github.io/sebastians-chrome-suite/). The ZIP contains the built extension in `dist/` and the helper source and installer in `windows/`.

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

### Windows helper for borderless playback

On Windows 10 or 11, copy the extension ID from `chrome://extensions`. In PowerShell, run the following command in the repository root with your ID.

```powershell
.\windows\install.ps1 -ExtensionId YOUR_EXTENSION_ID
```

The installer uses the Windows .NET Framework compiler to build [the helper](windows/Host.cs) under `%LOCALAPPDATA%\SebastiansChromeSuiteHost`. It registers a [Chrome native messaging host](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) under the current user. Only the specified extension ID can connect. Chrome profiles that load the same folder share the same extension ID. Rerun the installer if you change that folder or update the helper.

After editing code, run `npm run build`, click the extension's reload button in `chrome://extensions`, then refresh your test tabs.

## Use

**In-window fullscreen.** Click a player's fullscreen button. On Windows the helper keeps Chrome in its normal or maximized state, so switching windows leaves playback in place. It measures the page and the visible window in physical pixels and hides the frame. It uses a [Windows region](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowrgn) to limit drawing and mouse input to the original visible rectangle. Chrome's hidden toolbar still takes up space outside that rectangle. The helper turns off the window's system backdrop during playback to prevent blur on adjacent displays.

Press Esc or use the player's exit button to restore Chrome. Changing tabs or minimizing the player also restores the browser controls. Resize before entering fullscreen. If Chrome spans displays, the player stays on the display containing the largest part of the window. Shift-click fullscreen to use the whole display.

Without the Windows helper, including on macOS, playback fills the tab and browser controls remain visible. Neither mode detaches the tab.

This module handles website calls to the Fullscreen API, including calls by non-video elements. Native video controls, protected players and sites that rely on the browser's CSS `:fullscreen` state may behave differently. A video can have black bars if its aspect ratio differs from the window.

**Website shortcuts.** Focus a page and press Ctrl+K or Cmd+K. The site gets the original keydown. The module then cancels the browser action without generating another keystroke. On sites with no handler, the shortcut does nothing. Use Ctrl+L or Cmd+L to focus the address bar.

Chrome controls the shortcuts when focus is already in the toolbar. Extensions cannot run on Chrome's internal pages or the Chrome Web Store. Sites that stop events during capture or call `stopImmediatePropagation()` can prevent cancellation. Chrome and operating system shortcuts that never reach a page remain unchanged.

## Permissions

Chrome requests read and change access on HTTP and HTTPS sites. The suite uses `scripting` to register each enabled module at document start, including inside embedded players. You can restrict access in Chrome's extension settings. An embedded player may need access to its own origin too.

The suite saves disabled module IDs in `chrome.storage.local`. It uses `nativeMessaging` to start the Windows helper during playback. The helper accepts fixed commands and measures the focused Chrome window itself. It receives no URLs, keystrokes, page contents or window coordinates. It exits when playback leaves fullscreen.

## Development

```sh
npx playwright install chromium
npm run check
npm run format:check
```

`npm run check` type-checks the project, runs unit tests, builds the extension and loads it into a temporary Chromium profile. Browser tests use intercepted HTTPS fixtures. They check event order and cancellation, viewport resizing, native fullscreen, iframe coordination and settings. They do not exercise the operating system's shortcut routing or third-party streaming services.

For a live desktop check on Windows, set `SUITE_EXTENSION_DIR` to the folder you registered with the helper, then run `npm run test:windows`. This opens a temporary Chrome for Testing profile. Let the test switch focus between its two windows. It checks the visible bounds, viewport size, resize events and focus, then verifies restoration after Escape, background exit and minimization. Run the regular checks first.

## Add a module

1. Add a unique lowercase ID, label, description and execution context to [the catalog](src/catalog.ts). Use `isolated` unless the module must change a page's JavaScript APIs.
2. Create `src/modules/<id>/core.ts` for the behavior and the interfaces it needs. Keep DOM and Chrome APIs out of this file.
3. Create `src/modules/<id>/entry.ts` to connect the core to browser events and adapters. Each entry runs in its own bundle. A page module can set `bridge: true` and provide a top-frame `bridge.ts` in Chrome's isolated world. Treat page code and frame messages as untrusted.
4. Add unit tests with fake ports and a browser test. Run `npm run check`. The build and popup both read the catalog.

[The suite core](src/core/suite.ts) owns enablement and rollback. It talks to preferences and runtime ports. [Chrome adapters](src/chrome/registration.ts) provide storage and script registration. The worker serializes changes. The keyboard module supplies a shortcut policy to its keyboard port. The fullscreen module manages sessions through a player view port.

## Website

Run `npm run dev:site` from the repository root and open [localhost:4173](http://localhost:4173/). The Next.js app lives in `site/app/`. Edit the module descriptions and GitHub paths in `content.ts`. The command palette and installation guide use shadcn/ui components in `site/components/ui/`. React Three Fiber renders the scene in `site/scene/`.

Run `npm run build:site` to export the site to `site/out/`. For hosting under a subdirectory, set `NEXT_PUBLIC_BASE_PATH` to the path without a trailing slash before building.

Run `npm run test:site` to rebuild and check the interactive examples at desktop and phone widths. Run `npm run site:card` after changing the hero to regenerate the image used in social posts.

The [Pages workflow](.github/workflows/pages.yml) builds the extension, runs the checks, adds the ZIP to the published site and deploys it on pushes to `main`. For local download testing, place a copy of the release ZIP at `site/public/sebastians-chrome-suite.zip`.

## License and credits

The screenshots show [NASA Goddard's Thermonuclear Art](https://www.youtube.com/watch?v=6tmbeLTHC_0&t=96s). The website bundles Three.js and Lenis with their MIT licenses.

Sebastian's Chrome Suite uses the [ISC license](LICENSE). The package is marked private to prevent accidental npm publication.

The fullscreen module is a selective TypeScript fork of [Michiel Dral's Windowed](https://github.com/dralletje/Windowed/tree/766adb810bc0f1cf4917a1866d9e93f121cc24aa). It adapts the in-window styles, ancestor traversal and fullscreen hooks. The suite uses its own popup and background worker. The shortcut module is independent.

The [upstream package](https://github.com/dralletje/Windowed/blob/766adb810bc0f1cf4917a1866d9e93f121cc24aa/package.json) declares ISC. The build includes [the attribution and license](THIRD_PARTY_NOTICES.txt).
