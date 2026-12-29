import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { basePath, openWebsite } from "../../scripts/site-preview.ts";

async function layout(page: Page) {
  return page.evaluate(() => {
    const bounds = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect().toJSON();
    return {
      scrollY,
      viewport: document.documentElement.clientWidth,
      landscape: bounds("#world"),
      preview: bounds("#expand"),
      control: bounds("#try-search kbd:first-child"),
      key: bounds("#try-search kbd:last-child"),
    };
  });
}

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
  test(`Homepage at ${width}px`, async (t) => {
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
    await openWebsite(page);
    await checkModuleLinks(page);
    const viewport = () =>
      page.evaluate(() => [
        innerWidth,
        document.documentElement.clientWidth,
        document.documentElement.scrollWidth,
        document.querySelector("#world")?.getBoundingClientRect().right,
      ]);
    assert.deepEqual(await viewport(), [width, width, width, width]);
    await page.locator("#world[data-ready=true] canvas").waitFor();
    assert.equal(
      await page.locator("#motion").getAttribute("aria-label"),
      "Play animation",
    );
    await page.locator("#fullscreen").evaluate((node) => node.scrollIntoView());
    const preview = page.locator("#expand");
    const frame = await preview.boundingBox();
    assert.ok(frame && Math.abs(frame.height - (frame.width * 9) / 16) < 0.1);
    const desktop = page.getByAltText("YouTube open in Chrome");
    assert.ok(await desktop.isVisible());
    await preview.click();
    await desktop.waitFor({ state: "hidden" });
    assert.deepEqual(
      await page.locator("#fullscreen-preview").boundingBox(),
      frame,
    );
    assert.ok(await page.locator("#fullscreen-preview").isVisible());
    const dialog = page.getByRole("dialog");
    const input = page.getByRole("combobox");
    const close = async () => {
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    };
    const expanded = await layout(page);
    await page.keyboard.press("Control+k");
    await input.waitFor();
    assert.deepEqual(await layout(page), expanded);
    await close();
    assert.ok(await page.locator("#fullscreen-preview").isVisible());
    assert.deepEqual(await layout(page), expanded);
    await page.keyboard.press("Escape");
    await page.locator("#fullscreen-preview").waitFor({ state: "hidden" });
    assert.ok(await desktop.isVisible());
    await page.getByText("Try fullscreen", { exact: true }).click();
    await page.locator("#fullscreen-preview").waitFor();
    await page.keyboard.press("Escape");

    const keys = page.locator("#try-search");
    await page.locator("#shortcuts").evaluate((node) => node.scrollIntoView());
    await keys.focus();
    const before = await layout(page);
    for (const chord of ["Control+k", "Meta+k"]) {
      await page.keyboard.press(chord);
      await input.waitFor();
      assert.ok(
        await input.evaluate((node) => node === document.activeElement),
      );
      await input.fill("missing");
      await page.getByText("No matches on this page.").waitFor();
      await page.mouse.wheel(0, -500);
      assert.deepEqual(await viewport(), [width, width, width, width]);
      assert.deepEqual(await layout(page), before);
      await close();
      await page.waitForSelector("#try-search:focus");
      assert.deepEqual(await layout(page), before);
    }
    await keys.click();
    await input.fill("fullscreen");
    await page.keyboard.press("Enter");
    await dialog.waitFor({ state: "detached" });
    await page.waitForURL("**/#fullscreen");
    await page.waitForFunction(
      () =>
        Math.abs(
          document.querySelector("#fullscreen")!.getBoundingClientRect().top,
        ) < 1,
    );
    await page.keyboard.press("Control+k");
    await input.waitFor();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/#shortcuts");
    await dialog.waitFor({ state: "detached" });

    await keys.click();
    await page.getByRole("option", { name: /Installation guide/ }).click();
    const link = dialog.getByRole("link", { name: /Download ZIP/ });
    assert.equal(
      await link.getAttribute("href"),
      basePath + "/sebastians-chrome-suite.zip",
    );
    await close();
    await page.getByRole("button", { name: "Get the extension" }).click();
    await dialog.locator("summary").click();
    assert.ok(await dialog.getByText(/install.ps1/).isVisible());
    await dialog.getByRole("button", { name: "Close" }).click();
    await dialog.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
  });
}

test("The palette works with smooth scrolling and no WebGL", async (t) => {
  const browser = await chromium.launch({
    args: ["--disable-webgl"],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.setDefaultTimeout(8000);
  await openWebsite(page);
  await page.waitForSelector("html.lenis");
  await page.mouse.wheel(0, 540);
  await page.waitForFunction(() => window.scrollY === 540);
  const before = await layout(page);
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").waitFor();
  await page.mouse.wheel(0, 400);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForSelector("html.lenis");
  assert.deepEqual(await layout(page), before);
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.scrollY === 740);
  assert.equal(
    await page.locator("#world").getAttribute("data-ready"),
    "false",
  );
});
