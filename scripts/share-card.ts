import { chromium } from "playwright";

// Reuse the site's headline, artwork and fonts in link previews.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  await page.goto(new URL("../site/index.html", import.meta.url).href);
  await page.addStyleTag({
    content: `
    nav, .intro button, .hint, .stories, footer, .controls, .intro p {display:none}
    header {height:auto; justify-content:center; margin-top:48px}
    .brand {font-size:28px; letter-spacing:-1px}
    .brand img {width:44px;height:44px}
    .intro {padding-top:30px}
    h1 {font-size:81px}
    figure {margin-top:45px;width:850px;--bar:40px}
    .window {aspect-ratio:2.55}
  `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "site/share.png" });
} finally {
  await browser.close();
}
