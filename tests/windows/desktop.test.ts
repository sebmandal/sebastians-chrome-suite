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
    focused: boolean;
    backdrop: number | null;
    bounds: [number, number, number, number];
    outer: number[];
  };
}

test(
  "Windows preserves the player, visible bounds and focus across window switches",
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
    const { player, other } = await worker.evaluate(async () => {
      const player = (await chrome.windows.getLastFocused()).id!;
      const other = (await chrome.windows.create({ url: "about:blank" }))!.id!;
      await chrome.windows.update(other, {
        left: 920,
        top: 40,
        width: 360,
        height: 400,
      });
      await chrome.windows.update(player, { focused: true });
      return { player, other };
    });
    const before = frame();
    assert.ok(before.caption && before.focused);

    async function enter() {
      await page.click("button");
      await page.waitForFunction(
        ([left, top, right, bottom]) =>
          !!document.fullscreenElement &&
          Math.abs(innerWidth * devicePixelRatio - (right - left)) <= 1 &&
          Math.abs(innerHeight * devicePixelRatio - (bottom - top)) <= 1,
        before.bounds,
      );
      const during = frame();
      assert.equal(during.handle, before.handle);
      assert.equal(during.caption, false);
      assert.deepEqual(during.bounds, before.bounds);
      if (during.backdrop !== null) assert.equal(during.backdrop, 1);
      return during;
    }

    const during = await enter();
    const viewport = () =>
      page.evaluate(() => [
        innerWidth,
        innerHeight,
        !!document.fullscreenElement,
      ]);
    const expected = await viewport();
    await page.evaluate(() => {
      document.body.dataset.resize = "0";
      window.addEventListener("resize", () => {
        document.body.dataset.resize = "1";
      });
    });
    for (const id of [other, player, other, player]) {
      await worker.evaluate(async (id) => {
        await chrome.windows.update(id, { focused: true });
      }, id);
      assert.deepEqual(frame(), { ...during, focused: id === player });
      assert.deepEqual(await viewport(), expected);
      assert.equal(await page.getAttribute("body", "data-resize"), "0");
      const win = await worker.evaluate((id) => chrome.windows.get(id), player);
      assert.equal(win.state, "normal");
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.deepEqual(frame(), before);

    // Exiting while another window has focus must not activate the player.
    await enter();
    await worker.evaluate(
      (id) => chrome.windows.update(id, { focused: true }),
      other,
    );
    await page.evaluate(() => document.exitFullscreen());
    assert.deepEqual(frame(), { ...before, focused: false });
    await worker.evaluate(
      (id) => chrome.windows.update(id, { focused: true }),
      player,
    );
    await enter();
    await worker.evaluate(
      (id) => chrome.windows.update(id, { state: "minimized" }),
      player,
    );
    await page.waitForFunction(() => !document.fullscreenElement, undefined, {
      polling: 100,
    });
    await worker.evaluate(
      (id) => chrome.windows.update(id, { state: "normal", focused: true }),
      player,
    );
    assert.deepEqual(frame(), before);
    await worker.evaluate((id) => chrome.windows.remove(id), other);
    assert.equal(context.pages().length, 1);
  },
);
