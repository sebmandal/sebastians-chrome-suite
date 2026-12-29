# Working on Sebastian's Chrome Suite

This repository contains a Manifest V3 extension, a Windows native messaging helper and a statically exported Next.js site. Use Node.js 24 or newer and npm. Keep runtime code local to the extension.

## Find the right layer

- Start at `src/catalog.ts` for module IDs, labels, execution contexts and bridges. The popup and build use this catalog. Keep IDs stable because preferences refer to them.
- Put policy and lifecycle decisions in `src/core/` or a module's `core.ts`. Use small interfaces for effects. The core type check excludes DOM, Chrome and Node types.
- Use each module's `entry.ts` for DOM events. Page scripts run in the site's JavaScript environment. Use the isolated bridge for extension messages and treat page events and frame messages as untrusted.
- Keep registration and storage in `src/chrome/`. The worker serializes toggle requests. Failed updates must restore the previous registrations.
- Keep window measurement and native calls in `windows/`. Match protocol changes on both sides. The helper identifies the window itself. Never take an HWND, executable path or coordinates from the page.
- Edit the public site in `site/app/`. Use the shadcn/ui components in `site/components/ui/` and keep the Three.js scene in `site/scene/`. Keep its assets out of the extension. The Pages workflow builds the download from the same revision as the site.

## Behavior worth protecting

- Fullscreen preserves the live tab and window. A focus change must leave the player in place. Switching tabs or pressing Escape restores the layout. Shift-click keeps native fullscreen available.
- On Windows, measure the visible frame and viewport in physical pixels. Check the region, backdrop and input area on stacked displays. Restore the original placement, styles and region on exit, including after minimization. Without the helper, fill the tab.
- Let sites receive the original Ctrl+K or Cmd+K event. Leave other shortcuts, modified combinations and IME composition alone.
- Preserve the Windowed attribution and ISC license in the source and build. Keep site font licenses with the fonts.

## Verify the change

Run `npm ci` and `npx playwright install chromium` on a fresh checkout.

- Run `npm run check` for type checks, unit tests, a build and Chromium extension tests. Run `npm run format:check` before handing off.
- After changes to window behavior, build the helper as described in the README. Set `SUITE_EXTENSION_DIR` to the unpacked folder registered with the helper, then run `npm run test:windows` on an interactive Windows desktop. This test switches focus. Headless tests cannot verify native geometry.
- For site changes run `npm run test:site`. Check both demos at phone and desktop widths. Regenerate the social preview with `npm run site:card` if the hero changes.
- Keep generated `dist/`, `site/out/`, local profiles and machine-specific IDs out of git. Report what you tested and any checks you could not run.
