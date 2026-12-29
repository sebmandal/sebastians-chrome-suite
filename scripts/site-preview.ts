import { fileURLToPath } from "node:url";
import type { Page } from "playwright";

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// Serve only the exported files, under the same subdirectory as GitHub Pages.
export async function openWebsite(page: Page, still = false) {
  const root = "https://suite.test" + basePath + "/";
  const output = new URL("../site/out/", import.meta.url);
  await page.route("https://suite.test/**", (route) => {
    const request = route.request();
    if (still && request.resourceType() === "script") {
      return route.fulfill({ body: "", contentType: "application/javascript" });
    }
    const url = new URL(request.url());
    if (!url.href.startsWith(root)) return route.fulfill({ status: 404 });
    const file = url.pathname.slice(basePath.length + 1) || "index.html";
    const path = new URL(file, output);
    if (!path.href.startsWith(output.href))
      return route.fulfill({ status: 404 });
    return route.fulfill({ path: fileURLToPath(path) });
  });
  await page.goto(root);
  await page.evaluate(() => document.fonts.ready);
}
