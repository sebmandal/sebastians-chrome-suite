import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

for (const width of [375, 1280]) {
  test(`site demos and installation at ${width}px`, async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => errors.push(request.url()));
    await page.goto(new URL("../../site/index.html", import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    const preview = page.locator(".window");
    const scene = page.locator(".scene");
    await preview.scrollIntoViewIfNeeded();
    const frame = await preview.boundingBox();
    await page
      .getByRole("button", { name: "Try in-window fullscreen" })
      .click();
    assert.deepEqual(await scene.boundingBox(), frame);
    await page.keyboard.press("Escape");
    assert.deepEqual(await preview.boundingBox(), frame);
    assert.notDeepEqual(await scene.boundingBox(), frame);

    await page.getByRole("button", { name: "Play sunset preview" }).click();
    await page.waitForFunction(
      () =>
        Number(
          document.querySelector<HTMLInputElement>("input[type=range]")?.value,
        ) > 0,
    );
    await page.getByRole("button", { name: "Pause sunset preview" }).click();
    await page.keyboard.press("Control+k");
    const search = page.getByRole("searchbox");
    await search.fill("shortcuts");
    await search.press("Enter");
    assert.ok(page.url().endsWith("#shortcuts"));
    await page.getByRole("button", { name: /Try the shortcut/ }).click();
    await search.fill("installation");
    await search.press("Enter");
    const dialog = page.getByRole("dialog");
    assert.equal(
      await dialog
        .getByRole("link", { name: /Download ZIP/ })
        .getAttribute("href"),
      "sebastians-chrome-suite.zip",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Get the extension" }).click();
    await dialog.locator("summary").click();
    assert.ok(await dialog.locator(".command").isVisible());
    await dialog.getByRole("button", { name: "Close" }).click();
    assert.deepEqual(errors, []);
  });
}
