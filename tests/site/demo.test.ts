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
    const preview = page.locator(".desktop");
    const desktop = preview.locator('img[src="desktop.webp"]');
    const video = preview.locator("#fullscreen-preview");
    await preview.evaluate((button) =>
      button.scrollIntoView({ block: "center" }),
    );
    const frame = await desktop.boundingBox();
    assert.ok(frame);
    assert.deepEqual(
      await preview
        .locator("img")
        .evaluateAll((images: HTMLImageElement[]) =>
          images.map((img) => [img.naturalWidth, img.naturalHeight]),
        ),
      [
        [2400, 900],
        [1280, 720],
      ],
    );

    async function checkPreview(expanded: boolean) {
      assert.equal(
        await preview.getAttribute("aria-pressed"),
        String(expanded),
      );
      assert.deepEqual(await desktop.boundingBox(), frame);
      assert.equal(await video.isVisible(), expanded);
      if (!expanded) return;

      const player = await video.boundingBox();
      assert.ok(player && frame);
      const scale = frame.width / 2400;
      assert.ok(Math.abs(player.x - frame.x - 560 * scale) < 0.1);
      assert.ok(Math.abs(player.y - frame.y - 90 * scale) < 0.1);
      assert.ok(Math.abs(player.width - 1280 * scale) < 0.1);
      assert.ok(Math.abs(player.height - 720 * scale) < 0.1);
    }

    await checkPreview(false);
    await page
      .getByRole("button", { name: "Try in-window fullscreen" })
      .click();
    await checkPreview(true);
    await page.keyboard.press("Escape");
    await checkPreview(false);
    await page.getByText("Try fullscreen", { exact: true }).click();
    await checkPreview(true);
    await preview.click();
    await checkPreview(false);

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
