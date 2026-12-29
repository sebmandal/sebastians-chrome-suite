import { chromium } from "playwright";
import { openWebsite } from "./site-preview.ts";

// Use the same still landscape shown when WebGL isn't available.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  await openWebsite(page, true);
  await page.addStyleTag({
    content: `
    nav, .welcome button, .down, main section, footer, #motion {display:none!important}
    header {justify-content:center; height:138px}
    .brand {font-size:28px; letter-spacing:-1px}
    .brand img {width:44px;height:44px}
    .welcome {padding:0 0 65px}
    h1 {font-size:110px}
    `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "site/public/share.png" });
} finally {
  await browser.close();
}
