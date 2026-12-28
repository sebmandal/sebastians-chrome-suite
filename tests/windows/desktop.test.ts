import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { chromium } from "playwright";

const title = "SuiteWindowCheck-" + process.pid;

function frame() {
  return JSON.parse(
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        resolve("tests/windows/visible-frame.ps1"),
        title,
      ],
      { encoding: "utf8", windowsHide: true },
    ),
  ) as {
    handle: number;
    caption: boolean;
    bounds: number[];
    outer: number[];
  };
}

test(
  "Windows keeps the same uncropped HWND and visible frame",
  { skip: process.platform !== "win32", timeout: 30000 },
  async (t) => {
    const dir = resolve(process.env.SUITE_EXTENSION_DIR || "dist");
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless: false,
      viewport: null,
      args: [
        "--load-extension=" + dir,
        "--disable-extensions-except=" + dir,
        "--window-position=100,0",
        "--window-size=800,600",
      ],
    });
    t.after(() => context.close());
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const page = context.pages()[0]!;
    page.setDefaultTimeout(5000);
    await worker.evaluate(async () => {
      const win = await chrome.windows.getLastFocused();
      await chrome.windows.update(win.id!, { focused: true });
      for (let n = 0; n < 50; n++) {
        const scripts = await chrome.scripting.getRegisteredContentScripts();
        if (scripts.some((s) => s.id === "windowed-bridge")) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error("Extension scripts did not register");
    });
    await page.route("https://player.test/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body:
          "<title>" +
          title +
          '</title><button onclick="this.requestFullscreen()">Watch</button>',
      }),
    );
    await page.goto("https://player.test/");
    const before = frame();
    assert(before.caption);
    await page.click("button");
    await page.waitForFunction(
      () => innerWidth === outerWidth && innerHeight === outerHeight,
    );
    const during = frame();
    assert.equal(during.handle, before.handle);
    assert.equal(during.caption, false);
    assert.deepEqual(during.bounds, before.bounds);
    assert.deepEqual(during.outer, before.bounds);
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => !document.fullscreenElement && innerHeight < outerHeight,
    );
    assert.deepEqual(frame(), before);
    assert.equal(context.pages().length, 1);
  },
);
