import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium, type Page, type Frame } from "playwright";
import { setTimeout as delay } from "node:timers/promises";

const fixture = `<!doctype html>
<style>
  body { margin: 24px; height: 150vh; }
  section { transform: translateX(10px); overflow: hidden; width: 230px; }
  #player { width: 200px; height: 100px; background: navy; }
  video { width: 100%; height: 60px; }
</style>
<section><div id="player"><video></video><button id="toggle">Fullscreen</button></div></section>
<input id="search" aria-label="Search">
<script>
  const player = document.querySelector("#player");
  document.querySelector("#toggle").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else player.requestFullscreen();
  };
  const stopEarly = location.pathname === "/stop";
  (stopEarly ? document : window).addEventListener("keydown", event => {
    if (stopEarly) event.stopPropagation();
    const observed = {trusted:event.isTrusted, before:event.defaultPrevented};
    if (!event.defaultPrevented && (event.ctrlKey || event.metaKey) && event.key === "k") {
      document.querySelector("#search").focus();
    }
    setTimeout(() => document.body.dataset.event = JSON.stringify({
      ...observed, after:event.defaultPrevented, key:event.key
    }), 0);
  });
</script>`;

async function press(page: Page | Frame, key: string, expected: boolean) {
  await page.locator("button").focus();
  await page.evaluate(() => {
    delete document.body.dataset.event;
  });
  await page.locator("button").press(key);
  const letter = key.split("+").at(-1)!.toLowerCase();
  await page.waitForFunction(
    (letter) =>
      document.body.dataset.event &&
      JSON.parse(document.body.dataset.event).key.toLowerCase() === letter,
    letter,
    { timeout: 3000 },
  );
  const seen = JSON.parse(
    (await page.locator("body").getAttribute("data-event"))!,
  );
  assert.deepEqual(seen, {
    trusted: true,
    before: false,
    after: expected,
    key: letter,
  });
  if (expected)
    assert(
      await page
        .locator("#search")
        .evaluate((input) => document.activeElement === input),
    );
}

test("unpacked MV3 extension", { timeout: 60000 }, async (t) => {
  const path = resolve("dist");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + path, "--load-extension=" + path],
  });
  t.after(() => context.close());
  const errors: string[] = [];
  context.on("page", (page) =>
    page.on("pageerror", (err) => errors.push(err.message)),
  );
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 8000 }));
  const registrations = () =>
    worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts())
        .map((s) => s.id)
        .sort(),
    );
  for (
    let attempt = 0;
    attempt < 50 && (await registrations()).length < 3;
    attempt++
  )
    await delay(100);
  const scripts = ["site-shortcuts", "windowed", "windowed-bridge"];
  assert.deepEqual(await registrations(), scripts);
  const inspect = (id: number) =>
    worker.evaluate(async (id) => {
      // Read both in one snapshot. The popup can close between tabs.get and windows.get.
      const windows = await chrome.windows.getAll({ populate: true });
      const win = windows.find((win) => win.tabs?.some((tab) => tab.id === id));
      const tab = win?.tabs?.find((tab) => tab.id === id);
      if (!win || !tab) return null;
      const { type, top, left, width, height } = win;
      return {
        type,
        top,
        left,
        width,
        height,
        windowId: tab.windowId,
        index: tab.index,
        active: tab.active,
        pinned: tab.pinned,
      };
    }, id);
  async function waitForWindow(id: number, type: string) {
    for (let i = 0; i < 80; i++) {
      const state = await inspect(id);
      if (state?.type === type && state.active) return state;
      await delay(50);
    }
    throw new Error(
      "Expected " + type + " window, got " + JSON.stringify(await inspect(id)),
    );
  }
  // Intercept all HTTP traffic so the test runs offline and exercises real origins.
  await context.route(/^https?:/, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: route.request().url().endsWith("/embed")
        ? '<iframe src="https://player.test/" allowfullscreen></iframe>'
        : fixture,
    }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.goto("https://suite.test/");
  const tabId = await worker.evaluate(
    async () =>
      (await chrome.tabs.query({ active: true, currentWindow: true }))[0]!.id!,
  );
  await t.test(
    "moves the live tab to a toolbar-free window at the original bounds and back",
    async () => {
      await worker.evaluate(async (id) => {
        const { windowId } = await chrome.tabs.get(id);
        await chrome.windows.update(windowId, {
          left: 60,
          top: 45,
          width: 660,
          height: 480,
        });
      }, tabId);
      const before = await waitForWindow(tabId, "normal");
      await page.evaluate(() => (document.body.dataset.live = "still here"));
      await page.click("button");
      const popup = await waitForWindow(tabId, "popup");
      assert.notEqual(popup.windowId, before.windowId);
      for (const field of ["left", "top", "width", "height"] as const)
        assert.equal(popup[field], before[field]);
      await page.keyboard.press("Escape");
      assert.deepEqual(await waitForWindow(tabId, "normal"), before);
      assert.equal(
        await page.locator("body").getAttribute("data-live"),
        "still here",
      );
    },
  );

  await t.test(
    "site receives the trusted shortcut first, other shortcuts remain untouched",
    async () => {
      await press(page, "Control+k", true);
      await press(page, "Meta+k", true);
      await press(page, "Control+Shift+k", false);
      await press(page, "k", false);
    },
  );
  await t.test(
    "document handlers can stop bubbling without triggering browser search",
    async () => {
      await page.goto("https://suite.test/stop");
      await press(page, "Control+k", true);
      await press(page, "Meta+k", true);
    },
  );
  await t.test("Shift-click uses native fullscreen", async () => {
    await page.goto("https://suite.test/");
    await page.click("button", { modifiers: ["Shift"] });
    await page.waitForFunction(() =>
      document.querySelector("#player:fullscreen"),
    );
    assert.equal(await page.locator("[data-scs-player]").count(), 0);
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
  });
  await t.test(
    "player tracks the viewport and restores on escape or player exit",
    async () => {
      await page.goto("https://suite.test/");
      const player = page.locator("#player");
      const original = await player.boundingBox();
      await page.click("button");
      await waitForWindow(tabId, "popup");
      for (const size of [
        { width: 1050, height: 660 },
        { width: 720, height: 580 },
      ]) {
        await page.setViewportSize(size);
        assert.deepEqual(await player.boundingBox(), { x: 0, y: 0, ...size });
        assert.equal(
          await page.evaluate(() => document.fullscreenElement?.id),
          "player",
        );
      }
      await page.keyboard.press("Escape");
      await waitForWindow(tabId, "normal");
      assert.deepEqual(await player.boundingBox(), original);
      await page.click("button");
      await page.click("button");
      assert.equal(await page.evaluate(() => document.fullscreenElement), null);
      await page.click("button");
      await player.evaluate((el) => el.remove());
      await page.waitForFunction(() => !document.fullscreenElement);
      assert.equal(await page.locator("[data-scs-ancestor]").count(), 0);
    },
  );
  await t.test(
    "moving the player between containers restores the old layout and tracks the new one",
    async () => {
      await page.goto("https://suite.test/");
      await page.click("button");
      await page.evaluate(() => {
        const container = document.createElement("section");
        document.body.append(container);
        container.append(document.querySelector("#player")!);
      });
      assert.deepEqual(await page.locator("#player").boundingBox(), {
        x: 0,
        y: 0,
        ...page.viewportSize(),
      });
      assert.equal(
        await page.locator("section:first-of-type[data-scs-ancestor]").count(),
        0,
      );
      await page
        .locator("section:last-of-type")
        .evaluate((node) => node.remove());
      await page.waitForFunction(() => !document.fullscreenElement);
      assert.equal(await page.locator("[data-scs-ancestor]").count(), 0);
    },
  );
  await t.test(
    "fullscreen leaves site attributes and stylesheets intact",
    async () => {
      await page.goto("https://suite.test/");
      await page.evaluate(() => {
        document
          .querySelector("#player")!
          .setAttribute("data-scs-player", "site");
        document.body.setAttribute("data-scs-ancestor", "site");
      });
      await page.click("button");
      await page.evaluate(() =>
        document.adoptedStyleSheets.push(new CSSStyleSheet()),
      );
      await page.keyboard.press("Escape");
      assert.equal(
        await page.locator("#player").getAttribute("data-scs-player"),
        "site",
      );
      assert.equal(
        await page.locator("body").getAttribute("data-scs-ancestor"),
        "site",
      );
      assert.equal(
        await page.evaluate(() => document.adoptedStyleSheets.length),
        1,
      );
    },
  );
  await t.test(
    "cross-origin player expands and restores its frame",
    async () => {
      await page.goto("https://suite.test/embed");
      const frame = page.frame({ url: "https://player.test/" })!;
      await press(frame, "Control+k", true);
      await frame.click("button");
      await waitForWindow(tabId, "popup");
      await page.waitForFunction(
        () => document.fullscreenElement?.tagName === "IFRAME",
      );
      assert.deepEqual(await page.locator("iframe").boundingBox(), {
        x: 0,
        y: 0,
        ...page.viewportSize(),
      });
      await frame.click("button");
      await page.waitForFunction(() => !document.fullscreenElement);
      await waitForWindow(tabId, "normal");
    },
  );
  await t.test(
    "a background frame cannot expand after a click on the outer page",
    async () => {
      await page.goto("https://suite.test/embed");
      const frame = page.frame({ url: "https://player.test/" })!;
      await page.mouse.click(500, 300);
      await page.evaluate(() => {
        window.addEventListener("message", (event) => {
          if (event.data === "done") document.body.dataset.done = "yes";
        });
      });
      await frame.evaluate(() => {
        parent.postMessage(
          { channel: "sebastian-suite/windowed/v1", action: "enter" },
          "*",
        );
        parent.postMessage("done", "*");
      });
      await page.waitForFunction(() => document.body.dataset.done);
      assert.equal(
        await page.evaluate(() => document.fullscreenElement === null),
        true,
      );
    },
  );
  await t.test("popup persists module choices independently", async () => {
    const popup = await context.newPage();
    popup.setDefaultTimeout(4000);
    await popup.goto(new URL("popup.html", worker.url()).href);
    const control = popup.getByRole("switch", { name: "Website shortcuts" });
    assert.equal(await control.isChecked(), true);
    await control.click();
    await popup.getByText(/Saved/).waitFor();
    assert.deepEqual(await registrations(), ["windowed", "windowed-bridge"]);
    await popup.reload();
    assert.equal(await control.isChecked(), false);
    await page.goto("https://suite.test/");
    await press(page, "Control+k", false);
    await control.click();
    await popup.getByText(/Saved/).waitFor();
    assert.deepEqual(await registrations(), scripts);
    const fullscreen = popup.getByRole("switch", {
      name: "In-window fullscreen",
    });
    await popup.reload();
    await fullscreen.click();
    await popup.getByText(/Saved/).waitFor();
    assert.deepEqual(await registrations(), ["site-shortcuts"]);
    await popup.reload();
    await fullscreen.click();
    await popup.getByText(/Saved/).waitFor();
    assert.deepEqual(await registrations(), scripts);
    await popup.close();
  });
  await t.test(
    "Escape restores a resized single-tab window and its pin",
    async () => {
      await page.goto("https://suite.test/");
      await worker.evaluate(async (id) => {
        await chrome.windows.create({
          tabId: id,
          type: "normal",
          width: 780,
          height: 580,
          focused: true,
        });
        await chrome.tabs.update(id, { pinned: true });
      }, tabId);
      await page.click("button");
      const popup = await waitForWindow(tabId, "popup");
      const size = { left: 50, top: 50, width: 650, height: 450 };
      await worker.evaluate(
        async ({ id, size }) => chrome.windows.update(id, size),
        { id: popup.windowId, size },
      );
      await page.keyboard.press("Escape");
      const result = await waitForWindow(tabId, "normal");
      assert.equal(result.pinned, true);
      for (const field of ["left", "top", "width", "height"] as const)
        assert.equal(result[field], size[field]);
    },
  );
  await t.test(
    "navigating away from a player restores Chrome's navigation",
    async () => {
      await page.click("button");
      await waitForWindow(tabId, "popup");
      await page.goto("https://suite.test/other");
      await waitForWindow(tabId, "normal");
    },
  );
  assert.deepEqual(errors, []);
});
