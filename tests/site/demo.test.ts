import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { fileURLToPath } from "node:url";

async function checkModuleLinks(page: Page) {
  for (const [section, folder] of [
    ["fullscreen", "windowed"],
    ["shortcuts", "site-shortcuts"],
  ] as const) {
    const link = page
      .locator("#" + section)
      .getByRole("link", { name: /on GitHub/ });
    assert.equal(
      await link.getAttribute("href"),
      "https://github.com/sebmandal/sebastians-chrome-suite/tree/main/src/modules/" +
        folder,
    );
  }
}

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
      await page.evaluate(() => document.body.getBoundingClientRect().width),
    );
    await checkModuleLinks(page);
    const preview = page.locator("#fullscreen .desktop");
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
        [2560, 900],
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
      const scale = frame.height / 900;
      assert.ok(
        Math.abs(player.x - frame.x - (frame.width - player.width) / 2) < 0.1,
      );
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

for (const width of [375, 1280]) {
  test(`Bliss page at ${width}px`, async (t) => {
    const browser = await chromium.launch({
      args: ["--enable-unsafe-swiftshader"],
      ignoreDefaultArgs: ["--hide-scrollbars"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("https://suite.test/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({
        path: fileURLToPath(new URL("../../site" + path, import.meta.url)),
      });
    });
    await page.goto("https://suite.test/bliss/index.html");
    await page.evaluate(() => document.fonts.ready);
    await checkModuleLinks(page);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.locator("#world.ready").waitFor();
    assert.equal(
      await page.locator("#motion").getAttribute("aria-label"),
      "Play animation",
    );
    await page.locator("#fullscreen").evaluate((node) => node.scrollIntoView());
    const preview = page.locator("#expand");
    await preview.click();
    assert.ok(await page.locator("#fullscreen-preview").isVisible());
    await page.keyboard.press("Escape");
    assert.ok(await page.locator("#fullscreen-preview").isHidden());

    await page.locator("#shortcuts").evaluate((node) => node.scrollIntoView());
    const keys = page.locator("#try-search");
    const position = await keys.boundingBox();
    await page.keyboard.press("Control+k");
    await page.getByRole("searchbox").waitFor();
    assert.deepEqual(await keys.boundingBox(), position);
    await page.keyboard.press("Escape");
    await keys.click();
    await page.locator("#search [data-install]").click();
    const link = page.getByRole("link", { name: /Download ZIP/ });
    assert.equal(
      await link.getAttribute("href"),
      "../sebastians-chrome-suite.zip",
    );
    await page.keyboard.press("Escape");
    assert.deepEqual(errors, []);
  });
}
